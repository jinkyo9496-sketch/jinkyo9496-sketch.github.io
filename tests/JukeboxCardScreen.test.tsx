import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { bookHash } from '../src/app/bookHash'
import { books } from '../src/data/books'
import { lectureVideoFor } from '../src/data/lectureVideos'
import { myeongColorFor } from '../src/data/myeongColors'
import { quotes } from '../src/data/quotes'
import { JUKEBOX, JUKEBOX_HOLD, jukeboxLayoutFor, jukeboxStayMs, jukeboxTypeMs, quoteChars } from '../src/intro/jukebox'
import { PEEK_RATIO } from '../src/intro/peek'
import type { JukeboxStage } from '../src/intro/useJukebox'
import type { SceneFactory, SceneJukebox, ShelfSceneHandle } from '../src/shelf3d/sceneTypes'

/**
 * 웰컴의 주크박스(슬라이스 5·6·7)와 App: 책이 뽑혀 있는 동안의 글과 영상, 멈춤(Q13), 누르면 책 페이지, 넣지 않는 환경
 */

vi.mock('../src/intro/myeongMask', async (original) => ({
  ...(await original<typeof import('../src/intro/myeongMask')>()),
  makeMyeongMask: vi.fn(() => null),
}))
import { makeMyeongMask } from '../src/intro/myeongMask'

// 주크박스의 흐름만 본다: 편집자가 고르는 실제 문장 목록(일부 권은 문장이 없다, 2026-12-09)에 기대지 않도록
// 모든 권에 길이가 서로 다른 시험 문장을 둔다
vi.mock('../src/data/quotes', async () => {
  const { books } = await import('../src/data/books')
  return { quotes: books.map((b) => ({ no: b.no, text: `${b.no}권의 시험 문장이다.`.repeat(1 + (b.no % 3)), page: '1' })) }
})

const STAGE: JukeboxStage = {
  width: 1440,
  height: 900,
  peekShift: 240,
  bookHeight: 590,
  lockup: { left: 444, top: 280, width: 552, height: 259 },
}
const layoutOf = (stage: JukeboxStage) =>
  jukeboxLayoutFor({
    width: stage.width,
    height: stage.height,
    peek: stage.bookHeight * PEEK_RATIO,
    coverAspect: books[0].coverAspect,
    lockupWidth: stage.lockup.width,
    lockupHeight: stage.lockup.height,
  })
const LAYOUT = layoutOf(STAGE)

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
const intro = () => document.querySelector<HTMLElement>('.intro')!
const card = () => document.querySelector<HTMLElement>('.juke')
const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const px = (el: HTMLElement, prop: string) => parseFloat(el.style.getPropertyValue(prop))

/** 무작위: 처음에는 20권(20~40권의 첫 권), 그 뒤로는 늘 가장 적은 권수(4권)로 오른쪽 */
const random = () => {
  const values = [0, 0.9]
  let i = 0
  return () => values[i++ % values.length]
}

const setup = async (props: Partial<Parameters<typeof App>[0]> = {}) => {
  const { scene, create } = fakeScene()
  await import('../src/shelf3d/Shelf3D')
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  const all = { renderer: 'webgl', createScene: create, jukeboxStage: STAGE, random: random(), quoteRandom: () => 0, ...props } as const
  const view = render(<App {...all} />)
  for (let i = 0; i < 200 && create.mock.calls.length === 0; i++) {
    await act(async () => {
      await new Promise((resolve) => setImmediate(resolve))
    })
  }
  expect(create).toHaveBeenCalledTimes(1)
  const last = () => scene.setJukebox.mock.calls.at(-1)![0] as SceneJukebox | null
  return { scene, last, rerender: (next: Partial<Parameters<typeof App>[0]>) => view.rerender(<App {...all} {...next} />) }
}

/** 그 책에 머무는 시간: 주입한 무작위(0)로 고른 그 책의 첫 문장이 다 타이핑된 뒤부터 holdMs(2026-12-07 편집자 조정) */
const stayOf = (index: number) => jukeboxStayMs(quoteChars(quotes.find((item) => item.no === books[index].no)!.text))
const indexOf = (book: { no: number }) => books.findIndex((b) => b.no === book.no)

/** 첫 책이 다 올라와 머무는 데까지 흘린다. 그 책을 돌려준다 */
const toHold = (last: () => SceneJukebox | null) => {
  pass(JUKEBOX.startAt + 20)
  const book = books[last()!.index]
  pass(last()!.spinMs)
  pass(JUKEBOX.liftMs)
  expect(intro().dataset.jukebox).toBe('hold')
  return book
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.mocked(makeMyeongMask).mockReset()
  vi.mocked(makeMyeongMask).mockReturnValue(null)
  window.history.replaceState(null, '', window.location.pathname)
})

describe('웰컴의 주크박스: 뽑힌 책의 글', () => {
  it('줄이 도는 동안에는 없고, 책이 올라오면 그 책의 글이 놓인다', async () => {
    const { last } = await setup()
    pass(JUKEBOX.startAt + 20)
    expect(card()).toBeNull()
    const book = books[last()!.index]
    pass(last()!.spinMs)
    expect(intro().dataset.jukebox).toBe('lift')
    expect(card()).not.toBeNull()
    expect(card()!.querySelector('.juke__title')).toHaveTextContent(book.title)
    // 문장은 주입한 무작위(0)로 고른 그 책의 첫 문장
    expect(card()!.querySelector('.juke__quote-text')!.textContent).toBe(quotes.find((item) => item.no === book.no)!.text)
    // 처음 뽑는 책은 20~40권 가운데다(2026-12-07 편집자 조정. 주입한 무작위 0 = 20권)
    expect(book.no).toBe(JUKEBOX.firstFrom)
    // 올라오는 동안에는 문장이 아직 타이핑되지 않는다
    expect(card()!.querySelector('.juke__typed')!.textContent).toBe('')
    expect(screen.getByRole('button', { name: `${book.no}권 ${book.title} 자세히 보기` })).toBeInTheDocument()
  })

  it('책이 놓이면 문장이 한 글자씩 타이핑되고, 다 나온 뒤 holdMs를 더 머문다: 문장이 길수록 그 책에 오래 머문다', async () => {
    const { last } = await setup()
    const book = toHold(last)
    const text = quotes.find((item) => item.no === book.no)!.text
    const typed = () => card()!.querySelector('.juke__typed')!.textContent
    expect(typed()).toBe([...text][0])
    pass(JUKEBOX.typeCharMs * 4)
    expect(typed()).toBe([...text].slice(0, 5).join(''))
    pass(jukeboxTypeMs(quoteChars(text)) - JUKEBOX.typeCharMs * 4)
    expect(typed()).toBe(text)
    // 타이핑이 끝난 때부터 holdMs를 잰다
    pass(JUKEBOX.holdMs - 50)
    expect(intro().dataset.jukebox).toBe('hold')
    pass(100)
    expect(intro().dataset.jukebox).toBe('drop')
    expect(stayOf(indexOf(book))).toBe(quoteChars(text) * JUKEBOX.typeCharMs + JUKEBOX.holdMs)
  })

  it('웰컴으로 돌아와 다시 시작할 때도 첫 책은 20~40권 가운데다', async () => {
    const { last } = await setup({ random: () => 0.999 })
    pass(JUKEBOX.startAt + 20)
    expect(books[last()!.index].no).toBe(JUKEBOX.firstTo)
    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowDown' })
    })
    pass(2000)
    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowUp' })
    })
    pass(JUKEBOX.startAt + 20)
    expect(books[last()!.index].no).toBe(JUKEBOX.firstTo)
  })

  it('머문 뒤 책이 내려가기 시작하면 걷히고, 다음 책이 도는 동안에는 없다', async () => {
    const { last } = await setup()
    const book = toHold(last)
    pass(stayOf(indexOf(book)))
    expect(intro().dataset.jukebox).toBe('drop')
    expect(card()).toHaveAttribute('data-out')
    pass(JUKEBOX.dropMs)
    expect(intro().dataset.jukebox).toBe('spin')
    expect(card()).toBeNull()
  })

  it('창 크기가 바뀌면 글과 영상의 자리가 새 배치를 따른다', async () => {
    const { last, rerender } = await setup()
    toHold(last)
    expect(px(card()!.querySelector<HTMLElement>('.juke__cover')!, 'left')).toBeCloseTo(LAYOUT.cover.left, 0)
    const smaller = { ...STAGE, width: 1200, height: 760 }
    rerender({ jukeboxStage: smaller })
    const next = layoutOf(smaller)
    expect(px(card()!.querySelector<HTMLElement>('.juke__cover')!, 'left')).toBeCloseTo(next.cover.left, 0)
    expect(px(card()!.querySelector<HTMLElement>('.juke__quote')!, 'width')).toBeCloseTo(next.quote.width, 0)
  })
})

describe('웰컴의 주크박스: 멈춤(Q13)', () => {
  it('포인터가 앞표지 위에 있는 동안에는 머무는 시간이 끝나도 내려가지 않고, 벗어나면 짧은 여유 뒤에 이어진다', async () => {
    const { last } = await setup()
    const book = toHold(last)
    const cover = screen.getByRole('button', { name: `${book.no}권 ${book.title} 자세히 보기` })
    fireEvent.pointerEnter(cover)
    pass(JUKEBOX.holdMs * 4)
    expect(intro().dataset.jukebox).toBe('hold')
    expect(last()).toMatchObject({ lifted: true })
    fireEvent.pointerLeave(cover)
    pass(JUKEBOX_HOLD.resumeMs - 50)
    expect(intro().dataset.jukebox).toBe('hold')
    pass(100)
    expect(intro().dataset.jukebox).toBe('drop')
    expect(last()).toMatchObject({ lifted: false })
  })

  it('잠깐 스친 포인터는 머무는 시간을 줄이지 않는다', async () => {
    const { last } = await setup()
    const book = toHold(last)
    const cover = screen.getByRole('button', { name: `${book.no}권 ${book.title} 자세히 보기` })
    pass(500)
    fireEvent.pointerEnter(cover)
    pass(100)
    fireEvent.pointerLeave(cover)
    pass(stayOf(indexOf(book)) - 600 - 50)
    expect(intro().dataset.jukebox).toBe('hold')
    pass(100)
    expect(intro().dataset.jukebox).toBe('drop')
  })

  it('영상을 트는 동안에는 다음 책으로 넘어가지 않고, 영상 닫기를 누르면 이어진다', async () => {
    const { last } = await setup()
    const book = toHold(last)
    expect(lectureVideoFor(book.no)).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: `${book.author} 강의 영상 재생` }))
    expect(document.querySelector('.juke iframe')).not.toBeNull()
    pass(JUKEBOX.holdMs * 5)
    expect(intro().dataset.jukebox).toBe('hold')
    expect(document.querySelector('.juke iframe')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '영상 닫기' }))
    expect(document.querySelector('.juke iframe')).toBeNull()
    pass(JUKEBOX_HOLD.resumeMs + 50)
    expect(intro().dataset.jukebox).toBe('drop')
  })

  it('영상을 트는 중에 웰컴을 떠나면 영상과 글을 없앤다. 다시 오면 처음부터 돈다', async () => {
    const { last } = await setup()
    const book = toHold(last)
    fireEvent.click(screen.getByRole('button', { name: `${book.author} 강의 영상 재생` }))
    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowDown' })
    })
    expect(screens().dataset.screen).toBe('feature')
    expect(document.querySelector('.juke')).toBeNull()
    expect(document.querySelector('.intro iframe')).toBeNull()
    pass(2000)
    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowUp' })
    })
    pass(JUKEBOX.startAt + 20)
    pass(last()!.spinMs)
    pass(JUKEBOX.liftMs)
    // 잡고 있던 것이 남지 않았다: 머무는 시간 뒤에 내려간다
    pass(stayOf(indexOf(book)))
    expect(intro().dataset.jukebox).toBe('drop')
  })
})

describe('웰컴의 주크박스: 앞표지를 누르면', () => {
  it('그 책의 책 페이지로 간다: 서가를 거치지 않고 그 자리에서 날아간다(2026-12-07 3차. 세부는 WelcomeBookPage.test.tsx)', async () => {
    const { last } = await setup()
    const book = toHold(last)
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: `${book.no}권 ${book.title} 자세히 보기` }))
    })
    // 상태는 바로 책 페이지지만 화면은 아직 웰컴이다: 뽑힌 책이 줄로 돌아가지 않고 그 자리에서 날아간다
    expect(window.location.hash).toBe(bookHash(book.no))
    expect(screens().dataset.screen).toBe('intro')
    expect(last()).not.toBeNull()
    // 닿으면 책 페이지의 틀(서가 자리)이고 주크박스는 꺼진다
    pass(6000)
    expect(window.location.hash).toBe(bookHash(book.no))
    expect(screens().dataset.screen).toBe('shelf')
    expect(last()).toBeNull()
    expect(card()).toBeNull()
  })
})

describe('웰컴의 주크박스: 넣지 않는 환경에는 글도 영상도 없다', () => {
  const plain = () => {
    expect(card()).toBeNull()
    expect(document.querySelector('.intro iframe')).toBeNull()
    expect(document.querySelector('.intro__lockup')).not.toHaveAttribute('data-away')
    expect(intro()).not.toHaveAttribute('data-jukebox')
    expect(document.querySelector('.intro__enter')).not.toBeNull()
  }

  it('움직임 줄이기를 켠 환경', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      addEventListener() {},
      removeEventListener() {},
    }))
    await setup()
    pass(JUKEBOX.startAt + 8000)
    plain()
  })

  it('폭 900px 미만', async () => {
    await setup({ jukeboxStage: { ...STAGE, width: 880 } })
    pass(JUKEBOX.startAt + 8000)
    plain()
  })

  it('WebGL이 없는 환경(CSS 서가)', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    render(<App renderer="css" jukeboxStage={STAGE} random={random()} />)
    pass(JUKEBOX.startAt + 8000)
    plain()
  })
})

describe("웰컴의 주크박스: 떠날 때 로고의 '명' 색", () => {
  const MASK = { mask: 'data:image/png;base64,MASK', base: 'data:image/png;base64,BASE', sky: 'rgb(90 170 220)' }
  const headerCover = () => document.querySelector<HTMLElement>('.header .logo__myeong')

  it('마스크가 없으면 헤더의 로고는 그대로다', async () => {
    await setup()
    expect(headerCover()).toBeNull()
  })

  it("헤더의 로고에도 '명' 덮개를 두고, 책이 올라와 있는 동안 그 권의 색을 넘긴다. 떠나면 거둔다(날아가며 원래 색으로 돌아간다)", async () => {
    vi.mocked(makeMyeongMask).mockReturnValue(MASK)
    const { last } = await setup()
    fireEvent.load(document.querySelector('.intro__logo img')!)
    const cover = headerCover()!
    expect(cover).toHaveAttribute('aria-hidden', 'true')
    expect(cover.style.getPropertyValue('--myeong-mask')).toBe(`url("${MASK.mask}")`)
    expect(cover.style.getPropertyValue('--myeong-sky')).toBe(MASK.sky)
    expect(app().style.getPropertyValue('--myeong-tint')).toBe('')
    const book = toHold(last)
    expect(app().style.getPropertyValue('--myeong-tint')).toBe(myeongColorFor(book.no))
    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowDown' })
    })
    expect(app().style.getPropertyValue('--myeong-tint')).toBe('')
  })
})

describe('웰컴의 주크박스: 조작부(일시정지 · 다음. 2026-12-08 편집자 요청)', () => {
  const nextButton = () => screen.getByRole('button', { name: '다음 책' })
  const pauseButton = () => screen.getByRole('button', { name: /^(일시정지|다시 재생)$/ })
  const click = (el: HTMLElement) =>
    act(() => {
      fireEvent.click(el)
    })
  /** 내려가기 시작한 책이 줄로 돌아가고, 줄이 돌고, 다음 책이 올라와 머무는 데까지. 그 책을 돌려준다 */
  const toNextHold = (last: () => SceneJukebox | null) => {
    expect(intro().dataset.jukebox).toBe('drop')
    pass(JUKEBOX.dropMs)
    expect(intro().dataset.jukebox).toBe('spin')
    const book = books[last()!.index]
    pass(last()!.spinMs)
    pass(JUKEBOX.liftMs)
    expect(intro().dataset.jukebox).toBe('hold')
    return book
  }
  const quoteOf = (book: { no: number }) => quotes.find((item) => item.no === book.no)!.text

  it('조작부는 문장이 다 타이핑된 뒤에 나타난다(2026-12-08 3차 편집자 요청): 타이핑되는 동안에는 보이지도 눌리지도 않는다', async () => {
    const { last } = await setup()
    const first = toHold(last)
    const row = document.querySelector('.juke__controls')!
    const typeMs = stayOf(indexOf(first)) - JUKEBOX.holdMs
    pass(typeMs - JUKEBOX.typeCharMs * 2)
    expect(row).not.toHaveAttribute('data-on')
    expect(row).toHaveAttribute('inert')
    pass(JUKEBOX.typeCharMs * 3)
    expect(row).toHaveAttribute('data-on')
    expect(row).not.toHaveAttribute('inert')
    // 다 찍힌 뒤에도 머무는 시간(3.6초)이 남아 있다: 누를 틈이 있다
    expect(intro().dataset.jukebox).toBe('hold')
  })

  it('다음: 머무는 시간을 기다리지 않고 지금 책을 바로 내려보내고, 평소의 무작위 고르기로 다음 책이 올라온다', async () => {
    const { last } = await setup()
    const first = toHold(last)
    pass(200)
    click(nextButton())
    expect(intro().dataset.jukebox).toBe('drop')
    expect(last()).toMatchObject({ index: indexOf(first), lifted: false })
    expect(card()).toHaveAttribute('data-out')
    const second = toNextHold(last)
    // 주입한 무작위: 가장 적은 권수(4권)로 오른쪽
    expect(indexOf(second)).toBe(indexOf(first) + JUKEBOX.spinMin)
    expect(card()!.querySelector('.juke__title')).toHaveTextContent(second.title)
    // 넘어간 책은 평소처럼 머문 뒤 저절로 내려간다
    pass(stayOf(indexOf(second)) + 50)
    expect(intro().dataset.jukebox).toBe('drop')
  })

  it('포인터를 버튼 위에 둔 채로 눌러도 바로 넘어간다(멈춤에 막히지 않는다). 올려 두기만 하면 넘어가지 않는다', async () => {
    const { last } = await setup()
    toHold(last)
    fireEvent.pointerEnter(document.querySelector('.juke__controls')!)
    pass(JUKEBOX.holdMs * 4)
    expect(intro().dataset.jukebox).toBe('hold')
    click(nextButton())
    expect(intro().dataset.jukebox).toBe('drop')
    toNextHold(last)
  })

  it('일시정지: 누르면 그 책에서 계속 머물고(타이핑은 멈추지 않는다) 버튼이 "다시 재생"(▶)이 된다. 그것을 누르면 풀리고 짧은 여유 뒤에 이어진다', async () => {
    const { last } = await setup()
    const first = toHold(last)
    click(pauseButton())
    expect(pauseButton()).toHaveAccessibleName('다시 재생')
    expect(pauseButton()).toHaveAttribute('data-paused')
    pass(stayOf(indexOf(first)) * 3)
    expect(intro().dataset.jukebox).toBe('hold')
    expect(last()).toMatchObject({ index: indexOf(first), lifted: true })
    expect(card()!.querySelector('.juke__typed')!.textContent).toBe(quoteOf(first))
    click(pauseButton())
    expect(pauseButton()).toHaveAccessibleName('일시정지')
    expect(pauseButton()).not.toHaveAttribute('data-paused')
    pass(JUKEBOX_HOLD.resumeMs - 50)
    expect(intro().dataset.jukebox).toBe('hold')
    pass(100)
    expect(intro().dataset.jukebox).toBe('drop')
    // 그 뒤로는 평소대로 저절로 돈다
    const second = toNextHold(last)
    pass(stayOf(indexOf(second)) + 50)
    expect(intro().dataset.jukebox).toBe('drop')
  })

  it('일시정지: 머문 지 얼마 안 돼 눌렀다 풀면 남은 머무는 시간을 그대로 기다린다', async () => {
    const { last } = await setup()
    const first = toHold(last)
    pass(300)
    click(pauseButton())
    pass(200)
    click(pauseButton())
    pass(stayOf(indexOf(first)) - 500 - 50)
    expect(intro().dataset.jukebox).toBe('hold')
    pass(100)
    expect(intro().dataset.jukebox).toBe('drop')
  })

  it('일시정지 중에 `다음`을 누르면 다음 책으로 넘어가고 일시정지는 유지된다(손으로 넘겨 본다)', async () => {
    const { last } = await setup()
    toHold(last)
    click(pauseButton())
    click(nextButton())
    const second = toNextHold(last)
    expect(pauseButton()).toHaveAccessibleName('다시 재생')
    pass(stayOf(indexOf(second)) * 3)
    expect(intro().dataset.jukebox).toBe('hold')
    click(nextButton())
    const third = toNextHold(last)
    expect(indexOf(third)).toBe(indexOf(second) + JUKEBOX.spinMin)
    expect(pauseButton()).toHaveAccessibleName('다시 재생')
  })

  it('연타해도 한 권만 넘어간다. 올라오는 중·내려가는 중의 누름은 듣지 않는다', async () => {
    const { scene, last } = await setup()
    pass(JUKEBOX.startAt + 20)
    pass(last()!.spinMs)
    // 올라오는 중: 버튼은 있지만 듣지 않는다
    expect(intro().dataset.jukebox).toBe('lift')
    const lifting = books[last()!.index]
    click(nextButton())
    expect(intro().dataset.jukebox).toBe('lift')
    pass(JUKEBOX.liftMs)
    expect(intro().dataset.jukebox).toBe('hold')
    const calls = scene.setJukebox.mock.calls.length
    const button = nextButton()
    click(button)
    click(button)
    click(button)
    expect(intro().dataset.jukebox).toBe('drop')
    expect(scene.setJukebox.mock.calls).toHaveLength(calls + 1)
    const second = toNextHold(last)
    expect(indexOf(second)).toBe(indexOf(lifting) + JUKEBOX.spinMin)
  })

  it('웰컴을 떠나면 일시정지가 풀린다: 다시 오면 처음부터 평소대로 돈다', async () => {
    const { last } = await setup()
    toHold(last)
    click(pauseButton())
    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowDown' })
    })
    expect(screens().dataset.screen).toBe('feature')
    pass(2000)
    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowUp' })
    })
    pass(JUKEBOX.startAt + 20)
    const again = books[last()!.index]
    pass(last()!.spinMs)
    pass(JUKEBOX.liftMs)
    expect(pauseButton()).toHaveAccessibleName('일시정지')
    pass(stayOf(indexOf(again)) + 50)
    expect(intro().dataset.jukebox).toBe('drop')
  })

  it('책 페이지에 다녀오면 일시정지가 풀린다(단순한 쪽): 돌아온 책에서 평소대로 이어진다', async () => {
    const { last } = await setup()
    const first = toHold(last)
    click(pauseButton())
    click(screen.getByRole('button', { name: `${first.no}권 ${first.title} 자세히 보기` }))
    expect(window.location.hash).toBe(bookHash(first.no))
    // 단계마다 다음 타이머가 새로 걸린다: 나눠서 흘린다
    for (let i = 0; i < 10; i++) pass(500)
    act(() => {
      fireEvent.keyDown(window, { key: 'Escape' })
    })
    for (let i = 0; i < 6; i++) pass(500)
    expect(intro().dataset.jukebox).toBe('hold')
    expect(Number(intro().dataset.book)).toBe(first.no)
    expect(pauseButton()).toHaveAccessibleName('일시정지')
  })
})
