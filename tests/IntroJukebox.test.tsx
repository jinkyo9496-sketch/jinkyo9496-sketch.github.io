import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Intro } from '../src/intro/Intro'
import type { JukeboxView } from '../src/intro/useJukebox'

/** 웰컴의 주크박스(슬라이스 4): 로고 묶음의 자리와 로고의 '명' 덮개 */

vi.mock('../src/intro/myeongMask', async (original) => ({
  ...(await original<typeof import('../src/intro/myeongMask')>()),
  makeMyeongMask: vi.fn(),
}))
import { makeMyeongMask } from '../src/intro/myeongMask'

const MASK = { mask: 'data:image/png;base64,MASK', base: 'data:image/png;base64,BASE', sky: 'rgb(90 170 220)' }

const VIEW: JukeboxView = {
  on: true,
  phase: 'hold',
  picked: { no: 15, index: 14 },
  tinted: 15,
  away: true,
  shift: { x: -400.8, y: -239.5, scale: 0.62 },
  layout: null,
}

afterEach(() => vi.mocked(makeMyeongMask).mockReset())

const lockup = (c: HTMLElement) => c.querySelector<HTMLElement>('.intro__lockup')!
const cover = (c: HTMLElement) => c.querySelector<HTMLElement>('.intro__myeong')!
const logo = (c: HTMLElement) => c.querySelector<HTMLImageElement>('.intro__logo img')!

describe('Intro: 주크박스의 로고 묶음', () => {
  it('주크박스가 없으면 지금의 웰컴 그대로다: 묶음은 가운데, 단계 표시 없음', () => {
    const { container } = render(<Intro onOpenShelf={() => {}} />)
    expect(lockup(container)).not.toHaveAttribute('data-away')
    expect(lockup(container).style.getPropertyValue('--lockup-x')).toBe('')
    expect(container.querySelector('.intro')).not.toHaveAttribute('data-jukebox')
  })

  it('빠져 있으면 옮길 양과 줄이는 비율을 CSS에 넘긴다', () => {
    const { container } = render(<Intro onOpenShelf={() => {}} jukebox={VIEW} />)
    expect(lockup(container)).toHaveAttribute('data-away')
    expect(lockup(container).style.getPropertyValue('--lockup-x')).toBe('-400.8px')
    expect(lockup(container).style.getPropertyValue('--lockup-y')).toBe('-239.5px')
    expect(lockup(container).style.getPropertyValue('--lockup-scale')).toBe('0.62')
  })

  it('가운데로 돌아오면(다시 웰컴에 왔다) 표시를 거둔다', () => {
    const { container } = render(<Intro onOpenShelf={() => {}} jukebox={{ ...VIEW, away: false, phase: 'idle', picked: null, tinted: null }} />)
    expect(lockup(container)).not.toHaveAttribute('data-away')
  })

  it('단계와 뽑힌 책을 적어 둔다(글·영상이 읽는다)', () => {
    const { container } = render(<Intro onOpenShelf={() => {}} jukebox={VIEW} />)
    const intro = container.querySelector<HTMLElement>('.intro')!
    expect(intro.dataset.jukebox).toBe('hold')
    expect(intro.dataset.book).toBe('15')
  })
})

describe("Intro: 로고의 '명' 덮개", () => {
  it('마스크가 준비되기 전에는 덮개를 보이지 않고 원래 로고를 그대로 둔다', () => {
    const { container } = render(<Intro onOpenShelf={() => {}} jukebox={VIEW} />)
    expect(cover(container)).toHaveAttribute('aria-hidden', 'true')
    expect(cover(container)).not.toHaveAttribute('data-ready')
    expect(logo(container)).toHaveAttribute('src', '/logo-ink.png')
  })

  it("그림이 오면 마스크를 한 번 만들어 건다: 밑그림에서는 '명'을 지우고, 책이 뽑히기 전에는 원래 하늘색으로 칠한다", () => {
    vi.mocked(makeMyeongMask).mockReturnValue(MASK)
    const { container } = render(<Intro onOpenShelf={() => {}} />)
    fireEvent.load(logo(container))
    expect(cover(container)).toHaveAttribute('data-ready')
    expect(cover(container).style.getPropertyValue('--myeong-mask')).toBe(`url("${MASK.mask}")`)
    expect(cover(container).style.getPropertyValue('--myeong-sky')).toBe(MASK.sky)
    expect(cover(container).style.getPropertyValue('--myeong-color')).toBe('')
    expect(logo(container)).toHaveAttribute('src', MASK.base)
    // 밑그림으로 바뀐 그림이 다시 도착해도 마스크를 또 만들지 않는다
    fireEvent.load(logo(container))
    expect(makeMyeongMask).toHaveBeenCalledTimes(1)
  })

  it('책이 올라오면 그 권의 색으로 칠한다', () => {
    vi.mocked(makeMyeongMask).mockReturnValue(MASK)
    const { container, rerender } = render(<Intro onOpenShelf={() => {}} jukebox={VIEW} />)
    fireEvent.load(logo(container))
    expect(cover(container).style.getPropertyValue('--myeong-color')).not.toBe('')
    rerender(<Intro onOpenShelf={() => {}} jukebox={{ ...VIEW, tinted: null }} />)
    expect(cover(container).style.getPropertyValue('--myeong-color')).toBe('')
  })

  it('마스크를 만들 수 없으면(캔버스 없음) 덮개 없이 원래 로고 그대로다', () => {
    vi.mocked(makeMyeongMask).mockReturnValue(null)
    const { container } = render(<Intro onOpenShelf={() => {}} jukebox={VIEW} />)
    fireEvent.load(logo(container))
    expect(cover(container)).not.toHaveAttribute('data-ready')
    expect(logo(container)).toHaveAttribute('src', '/logo-ink.png')
  })

  it("준비되는 순간에는 색 전환이 돌지 않는다('명'이 비었다가 스며들지 않는다): 하늘색이 칠해진 뒤에야 전환을 건다", () => {
    vi.mocked(makeMyeongMask).mockReturnValue(MASK)
    const { container } = render(<Intro onOpenShelf={() => {}} />)
    expect(cover(container)).not.toHaveAttribute('data-armed')
    // 준비된 그리기: 하늘색이 들어가는 그때에는 전환이 걸려 있지 않아야 한다
    const armedAtReady: boolean[] = []
    const seen = new MutationObserver(() => {})
    const el = cover(container)
    const setAttribute = el.setAttribute.bind(el)
    vi.spyOn(el, 'setAttribute').mockImplementation((name: string, value: string) => {
      if (name === 'data-ready') armedAtReady.push(el.hasAttribute('data-armed'))
      setAttribute(name, value)
    })
    fireEvent.load(logo(container))
    seen.disconnect()
    expect(armedAtReady).toEqual([false])
    expect(cover(container)).toHaveAttribute('data-ready')
    expect(cover(container)).toHaveAttribute('data-armed')
  })
})

describe("로고의 '명' 덮개의 색 전환 (intro.css)", () => {
  const css = readFileSync(resolve(process.cwd(), 'src/intro/intro.css'), 'utf8').replace(/\r/g, '')
  const rule = (selector: string) => css.slice(css.indexOf(`\n${selector} {`)).split('}')[0]

  it('평소에는 전환이 없고, 준비된 뒤(data-armed)에만 800ms의 전환이 걸린다: 권별 색으로 바뀔 때는 그대로 스며든다', () => {
    expect(rule('.intro__myeong')).not.toContain('transition')
    expect(rule('.intro__myeong[data-armed]')).toContain('transition: background-color var(--myeong-ms, 800ms) var(--ease-shelf);')
  })
})
