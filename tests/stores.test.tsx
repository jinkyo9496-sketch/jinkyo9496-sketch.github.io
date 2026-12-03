import { render, screen, within } from '@testing-library/react'
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { bookColors } from '../src/data/bookColors'
import { contrastRatio, hexToRgb, INK, PAPER, rgbToHex } from '../src/data/colorMath'
import { aladinUrl, books } from '../src/data/books'
import { kyoboUrl, storeIds, storeLinks, yes24Url } from '../src/data/stores'
import { BookPage, MORE_LABEL, STORE_DIM } from '../src/page/BookPage'
import { STORE_LOGOS } from '../src/page/storeLogos'

describe('storeIds: 서점의 상품 번호', () => {
  it('has a line for volumes 1~47, and only for known books', () => {
    for (const book of books.filter((b) => b.no <= 47)) expect(storeIds[book.no], `${book.no}권`).toBeDefined()
    const known = new Set(books.map((b) => b.no))
    for (const no of Object.keys(storeIds)) expect(known.has(Number(no)), `${no}권`).toBe(true)
  })

  it('writes each number in the shape that store uses, with none used twice', () => {
    const all = Object.values(storeIds)
    for (const ids of all) {
      expect(ids.isbn).toMatch(/^97[89]\d{10}$/)
      expect(ids.kyobo).toMatch(/^S\d{12}$/)
      expect(ids.yes24).toMatch(/^\d{7,10}$/)
    }
    for (const key of ['isbn', 'kyobo', 'yes24'] as const) expect(new Set(all.map((ids) => ids[key])).size).toBe(all.length)
  })
})

describe('서점의 그 책 페이지', () => {
  const first = books[0]
  it("goes to the book's own page at each store", () => {
    expect(kyoboUrl(first)).toBe('https://product.kyobobook.co.kr/detail/S000000710528')
    expect(yes24Url(first)).toBe('https://www.yes24.com/product/goods/69063367')
    expect(storeLinks(first).map((s) => [s.key, s.name, s.href])).toEqual([
      ['kyobo', '교보문고', kyoboUrl(first)],
      ['yes24', '예스24', yes24Url(first)],
      ['aladin', '알라딘', aladinUrl(first)],
    ])
  })

  it('falls back to a search for a book that is not in the stores yet', () => {
    const fresh = { no: 99, title: '새 책', aladinItemId: '' }
    const word = encodeURIComponent('서가명강 새 책')
    expect(kyoboUrl(fresh)).toBe(`https://search.kyobobook.co.kr/search?keyword=${word}`)
    expect(yes24Url(fresh)).toBe(`https://www.yes24.com/product/search?domain=ALL&query=${word}`)
  })
})

describe("BookPage: '자세히 보기'", () => {
  const notes = { 11: ['첫 줄입니다.', '둘째 줄입니다.'] }
  const setup = (index: number) => render(<BookPage books={books} currentIndex={index} notes={notes} onGo={vi.fn()} />)
  const section = (index: number) => {
    const region = screen.getByRole('region', { name: books[index].title })
    return region.querySelector<HTMLElement>('.bookpage__text:not(.bookpage__ghost) .bookpage__more')!
  }

  it("comes under the editor's note as its own part, with a heading", () => {
    setup(10)
    const more = section(10)
    expect(within(more).getByRole('heading', { level: 2, name: MORE_LABEL })).toBeInTheDocument()
    expect(MORE_LABEL).toBe('자세히 보기')
    const note = document.querySelector('.bookpage__note')!
    expect(note.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(more.parentElement!.lastElementChild).toBe(more)
  })

  it('links to the three stores in order, each to the page of this book, in a new tab', () => {
    setup(10)
    const links = within(section(10)).getAllByRole('link')
    expect(links.map((a) => a.getAttribute('aria-label'))).toEqual(['교보문고, 새 창', '예스24, 새 창', '알라딘, 새 창'])
    expect(links.map((a) => a.getAttribute('href'))).toEqual(storeLinks(books[10]).map((s) => s.href))
    for (const a of links) {
      expect(a).toHaveAttribute('target', '_blank')
      expect(a).toHaveAttribute('rel', 'noopener noreferrer')
      expect(a).toHaveClass('bookpage__store')
      expect(a).toHaveAttribute('data-store')
    }
  })

  it('shows each store as its logo, painted in the colour of the text (the name stays for reading tools)', () => {
    setup(10)
    for (const a of within(section(10)).getAllByRole('link')) {
      const key = a.getAttribute('data-store') as keyof typeof STORE_LOGOS
      const logo = STORE_LOGOS[key]!
      const mark = a.querySelector<HTMLElement>('.bookpage__store-mark')!
      expect(mark).toHaveAttribute('aria-hidden', 'true')
      expect(mark.style.getPropertyValue('--mark')).toBe(`url("${logo.src}")`)
      expect(Number(mark.style.getPropertyValue('--mark-aspect'))).toBe(logo.aspect)
      expect(mark.style.getPropertyValue('--mark-h')).toBe(`${logo.height}px`)
      expect(a.textContent).toBe('')
    }
  })

  it('has a logo file for each of the three stores', () => {
    expect(Object.keys(STORE_LOGOS).sort()).toEqual(['aladin', 'kyobo', 'yes24'])
    for (const logo of Object.values(STORE_LOGOS)) {
      expect(existsSync(`public${logo.src}`), logo.src).toBe(true)
      expect(logo.aspect).toBeGreaterThan(0.3)
      expect(logo.height).toBeGreaterThanOrEqual(16)
    }
  })

  it('keeps each logo to its simple mark, about the size of the icon on a browser tab (2026-11-27)', () => {
    // 교보문고는 글자 없는 그림, 예스24는 점 둘이 찍힌 y, 알라딘은 램프: 낱말 로고보다 훨씬 좁다
    for (const [key, logo] of Object.entries(STORE_LOGOS)) {
      expect(logo.height, key).toBeLessThanOrEqual(20)
      expect(logo.height * logo.aspect, key).toBeLessThanOrEqual(36)
    }
    expect(STORE_LOGOS.kyobo!.aspect).toBeLessThan(1.5)
    expect(STORE_LOGOS.yes24!.aspect).toBeLessThan(1)
    expect(STORE_DIM).toBe(0.5)
    // 심볼이 좁아도 누르는 자리는 24px × 44px 아래로 내려가지 않는다
    const css = readFileSync('src/page/bookPage.css', 'utf8')
    const at = css.indexOf('.bookpage__store {')
    const rule = css.slice(at, css.indexOf('}', at))
    expect(rule).toContain('min-width: 24px')
    expect(rule).toContain('min-height: 44px')
  })

  it('falls back to the name in letters for a store without a logo', () => {
    render(<BookPage books={books} currentIndex={10} logos={{}} onGo={vi.fn()} />)
    const links = within(section(10)).getAllByRole('link')
    expect(links.map((a) => a.textContent)).toEqual(['교보문고', '예스24', '알라딘'])
  })

  it('is there for a book without a note too', () => {
    setup(11)
    expect(document.querySelector('.bookpage__note')).toBeNull()
    expect(within(section(11)).getAllByRole('link')).toHaveLength(3)
  })

  it('is dim until the pointer or the focus comes, then the full colour of the page', () => {
    const css = readFileSync('src/page/bookPage.css', 'utf8')
    const rule = (selector: string) => {
      const at = css.indexOf(selector + ' {')
      expect(at, selector).toBeGreaterThan(-1)
      return css.slice(at, css.indexOf('}', at))
    }
    expect(rule('.bookpage__store')).toContain(`color: color-mix(in srgb, var(--ink) ${STORE_DIM * 100}%, var(--paper))`)
    expect(rule('.bookpage__store')).toContain('transition: color 160ms linear')
    expect(rule('  .bookpage__store:hover')).toContain('color: var(--ink)')
    expect(rule('.bookpage__store:focus-visible')).toContain('color: var(--ink)')
    expect(rule('.bookpage__store:focus-visible')).toContain('outline: 2px solid var(--ink)')
  })

  it('keeps the dim colour readable as a mark (3:1) on the colour of every book', () => {
    const mix = (a: string, b: string, t: number) => {
      const [x, y] = [hexToRgb(a), hexToRgb(b)]
      return rgbToHex(x.map((v, i) => Math.round(v * t + y[i] * (1 - t))))
    }
    for (const book of books) {
      const { background, text } = bookColors[book.no]
      const dim = mix(text === 'ink' ? INK : PAPER, background, STORE_DIM)
      expect(contrastRatio(dim, background), `${book.no}권`).toBeGreaterThanOrEqual(3)
    }
  })
})
