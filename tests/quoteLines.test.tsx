import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { books } from '../src/data/books'
import { quotes, type Quote } from '../src/data/quotes'
import { jukeboxLayoutFor } from '../src/intro/jukebox'
import { jukeboxQuoteFor } from '../src/intro/jukeboxText'
import { Intro } from '../src/intro/Intro'
import type { JukeboxView } from '../src/intro/useJukebox'

/** 편집자가 정한 줄바꿈(2026-12-09: 문장 수집 문서에 ` / `로 넣었다) */
describe('quotes: 편집자의 줄바꿈', () => {
  it('모든 문장이 줄 목록을 갖고, 이으면(빈칸) 문장 그대로다', () => {
    for (const q of quotes) {
      const lines = q.lines ?? []
      expect(lines.length, `${q.no}권 ${q.text}`).toBeGreaterThan(0)
      expect(lines.join(' ')).toBe(q.text)
      for (const line of lines) expect(line).toBe(line.trim())
    }
  })
})

describe('jukeboxQuoteFor: 줄바꿈을 살린다', () => {
  const list: Quote[] = [{ no: 7, text: '첫 줄 둘째 줄', lines: ['첫 줄', '둘째 줄'], page: '1' }]
  it('줄과 줄 사이에 줄바꿈 문자를 넣어 돌려준다', () => {
    expect(jukeboxQuoteFor(7, 0, list)).toBe('첫 줄\n둘째 줄')
  })
})

const LAYOUT = jukeboxLayoutFor({ width: 1440, height: 900, peek: 70.8, coverAspect: books[0].coverAspect, lockupWidth: 552, lockupHeight: 259 })!
const view = (quote: string): JukeboxView =>
  ({
    on: true,
    phase: 'hold',
    picked: { no: books[0].no, index: 0 },
    tinted: books[0].no,
    away: true,
    shift: null,
    layout: LAYOUT,
    quote,
    paused: false,
  }) as JukeboxView
const q = (s: string) => document.querySelector<HTMLElement>(s)

afterEach(() => vi.restoreAllMocks())

describe('주크박스 카드: 줄바꿈과 글자 크기', () => {
  it('보이는 글은 줄바꿈 그대로, 읽기 도구에는 빈칸으로 이은 한 문장', () => {
    render(<Intro onOpenShelf={() => {}} jukebox={view('첫 줄\n둘째 줄')} />)
    expect(q('.juke__quote-text')!.textContent).toBe('첫 줄\n둘째 줄')
    expect(q('.juke__quote .sr-only')!.textContent).toBe('첫 줄 둘째 줄')
  })

  it('보이는 문장의 폭으로는 글자를 줄이지 않는다(2026-12-09 편집자: 크기는 모든 문장의 가장 긴 줄로 정한다. 문장마다 줄이지 않는다)', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(0)
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
      if (!this.classList.contains('juke__quote-text')) return 0
      return (parseFloat(this.style.fontSize) / LAYOUT.quoteSize) * LAYOUT.quote.width * 1.2
    })
    render(<Intro onOpenShelf={() => {}} jukebox={view('첫 줄\n둘째 줄')} />)
    const size = parseFloat(q('.juke__quote-text')!.style.fontSize)
    expect(size).toBeCloseTo(LAYOUT.quoteSize, 5)
  })

  it('화면이 좁아 모든 문장 가운데 가장 긴 줄이 상자 폭을 넘으면, 모든 문장을 같은 크기로 줄인다(2026-12-09 편집자 "1440x900이면 글자 크기를 좀 줄여주세요")', () => {
    // 재는 글(.juke__measure)의 폭 = 글자 수 × 글자 크기(한 글자 = 1em으로 친다)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(0)
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
      if (!this.classList.contains('juke__measure')) return 0
      return [...(this.textContent ?? '')].length * parseFloat(this.style.fontSize)
    })
    const widest = Math.max(...quotes.flatMap((x) => (x.lines ?? [x.text]).map((l) => [...l].length)))
    const expected = Math.min(LAYOUT.quoteSize, Math.floor((LAYOUT.quote.width / widest) * 10) / 10)
    expect(expected).toBeLessThan(LAYOUT.quoteSize)
    // 짧은 문장이 와도 같은 크기다(그 문장의 길이가 아니라 모든 문장의 가장 긴 줄로 정한다)
    render(<Intro onOpenShelf={() => {}} jukebox={view('짧은 줄')} />)
    expect(parseFloat(q('.juke__quote-text')!.style.fontSize)).toBeCloseTo(expected, 3)
  })

  it('넓은 화면에서 가장 긴 줄이 들어가면 기본 크기 그대로다', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(0)
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('juke__measure') ? 1 : 0
    })
    render(<Intro onOpenShelf={() => {}} jukebox={view('짧은 줄')} />)
    expect(parseFloat(q('.juke__quote-text')!.style.fontSize)).toBeCloseTo(LAYOUT.quoteSize, 3)
  })

  it('CSS: 줄은 편집자가 나눈 대로만 바뀐다(저절로 줄바꿈하지 않는다)', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/intro/intro.css'), 'utf8').replace(/\r/g, '')
    const rule = css.match(/\n\.juke__quote-text \{([^}]*)\}/)![1]
    expect(rule).toMatch(/white-space:\s*pre;/)
  })

  it('글자 크기는 화면 폭의 2%·높이의 4.2% 가운데 작은 쪽(2026-12-09 편집자 요청으로 두 번 조금씩 줄였다)', () => {
    const l = jukeboxLayoutFor({ width: 1910, height: 900, peek: 60, coverAspect: books[0].coverAspect, lockupWidth: 552, lockupHeight: 259 })!
    expect(l.quoteSize).toBeCloseTo(Math.min(1910 * 0.02, 900 * 0.042))
  })
})
