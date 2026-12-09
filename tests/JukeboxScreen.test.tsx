import { act, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { books } from '../src/data/books'
import { myeongColorFor } from '../src/data/myeongColors'
import { quotes } from '../src/data/quotes'
import { shelfTintFor } from '../src/data/shelfTint'
import { JUKEBOX, JUKEBOX_LOCKUP_SCALE, JUKEBOX_MOTION, jukeboxLayoutFor, jukeboxStayMs, quoteChars, spinMs } from '../src/intro/jukebox'
import { PEEK_RATIO } from '../src/intro/peek'
import type { JukeboxStage } from '../src/intro/useJukebox'
import type { SceneFactory, SceneJukebox, ShelfSceneHandle } from '../src/shelf3d/sceneTypes'

// 주크박스의 흐름만 본다: 편집자가 고르는 실제 문장 목록(일부 권은 문장이 없다, 2026-12-09)에 기대지 않도록
// 모든 권에 길이가 서로 다른 시험 문장을 둔다
vi.mock('../src/data/quotes', async () => {
  const { books } = await import('../src/data/books')
  return { quotes: books.map((b) => ({ no: b.no, text: `${b.no}권의 시험 문장이다.`.repeat(1 + (b.no % 3)), page: '1' })) }
})

/**
 * 웰컴의 주크박스(슬라이스 3·4)와 App: 단계가 시간에 따라 넘어가고, 3D 서가(가짜 장면)에 넘기는 값과 화면의 상태
 * (로고 묶음·바탕색·'명'의 색·넓힌 캔버스)가 따라간다. 3D의 그림은 여기서 볼 수 없다: 넘기는 값까지를 본다
 */

const STAGE: JukeboxStage = {
  width: 1440,
  height: 900,
  peekShift: 240,
  bookHeight: 590,
  lockup: { left: 444, top: 280, width: 552, height: 259 },
}

const LAYOUT = jukeboxLayoutFor({
  width: STAGE.width,
  height: STAGE.height,
  peek: STAGE.bookHeight * PEEK_RATIO,
  coverAspect: books[0].coverAspect,
  lockupWidth: STAGE.lockup.width,
  lockupHeight: STAGE.lockup.height,
})

const fakeScene = () => {
  const scene = {
    setStage: vi.fn(),
    setState: vi.fn(),
    setPointer: vi.fn(),
    setPage: vi.fn(),
    setPagePointer: vi.fn(),
    setJukebox: vi.fn(),
    setActive: vi.fn(),
    restore: vi.fn(),
    dispose: vi.fn(),
  } satisfies ShelfSceneHandle
  return { scene, create: vi.fn<SceneFactory>(() => scene) }
}

const app = () => document.querySelector<HTMLElement>('.app')!
const screens = () => document.querySelector<HTMLElement>('.screens')!
const lockup = () => document.querySelector<HTMLElement>('.intro__lockup')!
const intro = () => document.querySelector<HTMLElement>('.intro')!
const pageBg = () => app().style.getPropertyValue('--page-bg')
const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms))

/** 무작위: 처음에는 20권(20~40권의 첫 권), 그 뒤로는 늘 가장 적은 권수(4권)로 오른쪽 */
const random = () => {
  const values = [0, 0.9]
  let i = 0
  return () => values[i++ % values.length]
}

const setup = async (props: Partial<Parameters<typeof App>[0]> = {}) => {
  const { scene, create } = fakeScene()
  // 시작 지연의 타이머부터 가짜 시계로 잰다. 3D 서가(동적 import)가 올 때까지는 가짜로 바꾸지 않은 setImmediate로 기다린다
  await import('../src/shelf3d/Shelf3D')
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  render(<App renderer="webgl" createScene={create} jukeboxStage={STAGE} random={random()} quoteRandom={() => 0} {...props} />)
  for (let i = 0; i < 200 && create.mock.calls.length === 0; i++) {
    await act(async () => {
      await new Promise((resolve) => setImmediate(resolve))
    })
  }
  expect(create).toHaveBeenCalledTimes(1)
  const last = () => scene.setJukebox.mock.calls.at(-1)![0] as SceneJukebox | null
  return { scene, last }
}

/** 그 책에 머무는 시간: 주입한 무작위(0)로 고른 그 책의 첫 문장이 다 타이핑된 뒤부터 holdMs(2026-12-07 편집자 조정) */
const stayOf = (index: number) => jukeboxStayMs(quoteChars(quotes.find((item) => item.no === books[index].no)!.text))

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('웰컴의 주크박스: 줄 돌리기', () => {
  it('등장이 끝나기 전에는 돌지 않는다: 줄은 제자리, 로고 묶음은 가운데', async () => {
    const { last } = await setup()
    pass(JUKEBOX.startAt - 400)
    expect(last()).toBeNull()
    expect(lockup()).not.toHaveAttribute('data-away')
    expect(screens()).not.toHaveAttribute('data-raise')
    expect(intro().dataset.jukebox).toBe('idle')
  })

  it('시작 지연이 지나면 고른 책을 뽑는 자리로 줄을 밀라고 서가에 알리고, 로고 묶음이 왼쪽 위로 빠진다', async () => {
    const { last } = await setup()
    pass(JUKEBOX.startAt + 20)
    const juke = last()!
    expect(juke).not.toBeNull()
    expect(juke.slotX).toBeCloseTo(LAYOUT.slotX, 5)
    // 처음 뽑는 책은 20~40권 가운데(무작위 0 = 20권). 도는 시간은 뽑는 자리에 있던 책에서 떨어진 권수만큼(20권의 시간을 넘지 않는다)
    expect(books[juke.index].no).toBe(JUKEBOX.firstFrom)
    expect(juke.spinMs).toBeGreaterThanOrEqual(spinMs(0))
    expect(juke.spinMs).toBeLessThanOrEqual(spinMs(JUKEBOX.spinMax))
    expect((juke.spinMs - JUKEBOX.spinBaseMs) % JUKEBOX.spinPerBookMs).toBe(0)
    // 올라오고 돌아가는 두 단계의 시간
    expect(juke).toMatchObject({ liftMs: JUKEBOX.liftMs, pullMs: JUKEBOX.pullMs, dropMs: JUKEBOX.dropMs, sinkMs: JUKEBOX.sinkMs })
    expect(juke.lifted).toBe(false)
    expect(juke.cover).toEqual(LAYOUT.cover)
    expect(intro().dataset.jukebox).toBe('spin')
    expect(intro().dataset.book).toBe(String(books[juke.index].no))
    // 로고 묶음: 배치의 자리에서 왼쪽 위(바깥 여백·맨 윗선)로, 62%로
    expect(lockup()).toHaveAttribute('data-away')
    expect(parseFloat(lockup().style.getPropertyValue('--lockup-x'))).toBeCloseTo(LAYOUT.away.x - STAGE.lockup.left, 1)
    expect(parseFloat(lockup().style.getPropertyValue('--lockup-y'))).toBeCloseTo(LAYOUT.away.y - STAGE.lockup.top, 1)
    expect(lockup().style.getPropertyValue('--lockup-scale')).toBe(String(JUKEBOX_LOCKUP_SCALE))
    // 책이 올라올 자리까지 캔버스와 자르는 범위를 넓힌다: 웰컴에서 서가 화면의 위는 화면 높이 − 당긴 양만큼 아래에 있다
    expect(screens()).toHaveAttribute('data-raise')
    expect(app().style.getPropertyValue('--jukebox-raise')).toBe(`${STAGE.height - STAGE.peekShift}px`)
    // 아직 책이 올라오지 않았다: 바탕은 종이색
    expect(pageBg()).toBe('')
  })

  it('줄이 멈추면 그 책을 뽑고 바탕과 로고의 명이 그 책의 색이 된다. 머문 뒤 돌려보내고 다음 책으로 돈다', async () => {
    const { last } = await setup()
    pass(JUKEBOX.startAt + 20)
    const first = last()!.index
    const no = books[first].no
    pass(last()!.spinMs)
    expect(last()).toMatchObject({ index: first, lifted: true })
    expect(intro().dataset.jukebox).toBe('lift')
    expect(pageBg()).toBe(shelfTintFor(no, 0.5))
    expect(app()).toHaveAttribute('data-jukebox')
    expect(document.querySelector<HTMLElement>('.intro__myeong')!.style.getPropertyValue('--myeong-color')).toBe(myeongColorFor(no))
    pass(JUKEBOX.liftMs)
    expect(intro().dataset.jukebox).toBe('hold')
    // 문장이 타이핑되는 동안과 그 뒤 holdMs 동안 머문다: holdMs만 지나서는 아직 내려가지 않는다
    pass(JUKEBOX.holdMs)
    expect(intro().dataset.jukebox).toBe('hold')
    expect(last()).toMatchObject({ index: first, lifted: true })
    pass(stayOf(first) - JUKEBOX.holdMs)
    expect(last()).toMatchObject({ index: first, lifted: false })
    expect(intro().dataset.jukebox).toBe('drop')
    pass(JUKEBOX.dropMs)
    // 다음 책: 4권 떨어진 곳. 색은 다음 책이 올라올 때까지 남는다
    expect(Math.abs(last()!.index - first)).toBe(JUKEBOX.spinMin)
    expect(last()!.lifted).toBe(false)
    expect(pageBg()).toBe(shelfTintFor(no, 0.5))
  })
})

describe('웰컴의 주크박스: 웰컴을 떠나면', () => {
  it('바로 멈춘다: 서가에는 주크박스가 없다고 알리고 바탕색을 거둔다. 로고 묶음은 빠진 자리에 남는다', async () => {
    const { last } = await setup()
    // 단계마다 따로 흘린다(다음 단계의 타이머는 그리기가 끝난 뒤에 걸린다)
    pass(JUKEBOX.startAt + 20)
    pass(last()!.spinMs)
    pass(JUKEBOX.liftMs + 100)
    expect(last()!.lifted).toBe(true)
    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowDown' })
    })
    expect(screens().dataset.screen).toBe('feature')
    expect(last()).toBeNull()
    expect(app()).not.toHaveAttribute('data-jukebox')
    expect(pageBg()).not.toBe(shelfTintFor(books[0].no, 0.5))
    expect(document.querySelector<HTMLElement>('.intro__myeong')!.style.getPropertyValue('--myeong-color')).toBe('')
    expect(lockup()).toHaveAttribute('data-away')
    // 책이 줄로 돌아갈 때까지는 넓힌 캔버스를 둔다
    expect(screens()).toHaveAttribute('data-raise')
    pass(JUKEBOX_MOTION.settleMs + 20)
    expect(screens()).not.toHaveAttribute('data-raise')
    expect(app().style.getPropertyValue('--jukebox-raise')).toBe('')
  })

  it('다시 오면 로고 묶음이 가운데에서 시작하고 시작 지연 뒤 처음부터 돈다', async () => {
    const { last } = await setup()
    pass(JUKEBOX.startAt + 20)
    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowDown' })
    })
    pass(2000)
    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowUp' })
    })
    expect(screens().dataset.screen).toBe('intro')
    expect(lockup()).not.toHaveAttribute('data-away')
    expect(last()).toBeNull()
    pass(JUKEBOX.startAt - 100)
    expect(last()).toBeNull()
    pass(200)
    expect(last()).not.toBeNull()
  })
})

describe('웰컴의 주크박스: 넣지 않는 환경', () => {
  it('움직임 줄이기를 켠 환경에서는 돌지 않는다', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      addEventListener() {},
      removeEventListener() {},
    }))
    const { last } = await setup()
    pass(JUKEBOX.startAt + 5000)
    expect(last()).toBeNull()
    expect(lockup()).not.toHaveAttribute('data-away')
    expect(intro()).not.toHaveAttribute('data-jukebox')
  })

  it('폭이 900px보다 좁으면 돌지 않는다', async () => {
    const { last } = await setup({ jukeboxStage: { ...STAGE, width: 880 } })
    pass(JUKEBOX.startAt + 5000)
    expect(last()).toBeNull()
    expect(lockup()).not.toHaveAttribute('data-away')
  })

  it('CSS 서가에서는 돌지 않는다', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    render(<App renderer="css" jukeboxStage={STAGE} random={random()} />)
    pass(JUKEBOX.startAt + 5000)
    expect(lockup()).not.toHaveAttribute('data-away')
    expect(screens()).not.toHaveAttribute('data-raise')
  })

  it('치수를 잴 수 없으면(jsdom) 돌지 않는다: 지금의 웰컴 그대로', async () => {
    const { last } = await setup({ jukeboxStage: undefined })
    pass(JUKEBOX.startAt + 5000)
    expect(last()).toBeNull()
    expect(lockup()).not.toHaveAttribute('data-away')
  })
})

describe('웰컴의 주크박스: 탭이 가려지면', () => {
  it('가려져 있는 동안에는 넘어가지 않고, 돌아오면 이어진다', async () => {
    const { last } = await setup()
    pass(JUKEBOX.startAt + 20)
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    pass(20000)
    expect(last()!.lifted).toBe(false)
    expect(intro().dataset.jukebox).toBe('spin')
    hidden.mockReturnValue(false)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    pass(last()!.spinMs + 20)
    expect(last()!.lifted).toBe(true)
  })
})
