import { fireEvent, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { books } from '../src/data/books'
import { bookColors } from '../src/data/bookColors'
import { contrastRatio, hexToRgb, LEAF_PAPER, rgbToHex, sheetAccent } from '../src/data/colorMath'
import { BookPage, STORE_DIM } from '../src/page/BookPage'
import { wheelBelongsToSheet } from '../src/page/sheetScroll'

/**
 * 책 페이지의 글 칸 '내지 한 장'(2026-11-27): 책 옆에 놓인 종이 한 장. 종이 안에서만 글이 스크롤되고,
 * 왼쪽 좁은 칸에 이름표(방주)가 놓인다(읽은 만큼 길어지던 왼쪽 가장자리의 선은 같은 날 없앴다).
 */
const css = readFileSync('src/page/bookPage.css', 'utf8')
const tokens = readFileSync('src/index.css', 'utf8')
const rule = (selector: string) => {
  const at = css.indexOf(selector + ' {')
  expect(at, selector).toBeGreaterThan(-1)
  return css.slice(at, css.indexOf('}', at))
}

const blurbs = { 11: { subtitle: '열한 번째 부제', summary: '열한 번째 책의 소개 글.' } }
const notes = { 11: ['첫 줄입니다.', '둘째 줄입니다.'] }
const affiliations = { 11: '철학과' }
const tocs = {
  11: [
    { label: '들어가는 글', title: '여는 말의 제목' },
    { label: '1부', title: '첫째 부의 제목', items: ['첫 장', '둘째 장'] },
    { label: '나가는 글', title: '' },
  ],
}
const intros = { 11: { tagline: '한 줄로 소개하는 문장', text: ['첫 문단입니다.', '둘째 문단입니다.'] } }
const page = (index: number) => (
  <BookPage books={books} currentIndex={index} blurbs={blurbs} notes={notes} affiliations={affiliations} tocs={tocs} intros={intros} onGo={vi.fn()} />
)
const setup = (index = 10) => render(page(index))
const sheet = () => document.querySelector<HTMLElement>('.bookpage__sheet')!
const scroller = () => document.querySelector<HTMLElement>('.bookpage__column')!
const text = () => document.querySelector<HTMLElement>('.bookpage__text:not(.bookpage__ghost)')!

describe('BookPage: 내지 한 장', () => {
  it('puts the text on a sheet with a scrolling box inside it, and draws no line for how far it was read (2026-11-27)', () => {
    setup()
    expect(sheet()).toContainElement(scroller())
    expect(scroller()).toContainElement(text())
    // 읽은 만큼 길어지던 왼쪽 선은 없앴다(편집자 요청)
    expect(sheet().querySelector('.bookpage__spine')).toBeNull()
    expect(sheet().children).toHaveLength(1)
    expect(css).not.toContain('bookpage__spine')
    expect(css).not.toContain('--read')
  })

  it('puts the author right under the subtitle, not in a row of its own (2026-11-27)', () => {
    setup()
    const meta = text().querySelector<HTMLElement>('.bookpage__meta')!
    expect(meta.previousElementSibling).toHaveClass('bookpage__subtitle')
    expect(meta.closest('.bookpage__row')).toBeNull()
    expect(within(meta).getByText(`${books[10].author} 지음`)).toBeInTheDocument()
    expect(within(meta).getByText('철학과')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '저자' })).toBeNull()
  })

  it('lays the parts out as rows with a label at the side: 책 소개, 편집자의 한 마디, 목차, 저자 소개, 자세히 보기', () => {
    setup()
    const rows = [...text().querySelectorAll<HTMLElement>('.bookpage__row')]
    expect(rows.map((row) => row.querySelector('.bookpage__side')!.textContent)).toEqual(['책 소개', '편집자의 한 마디', '목차', '저자 소개', '자세히 보기'])
    for (const row of rows) {
      expect(row.firstElementChild).toHaveClass('bookpage__side')
      expect(row.firstElementChild!.tagName).toBe('H2')
      expect(row.children).toHaveLength(2)
    }
    expect(within(rows[0]).getByText('열한 번째 책의 소개 글.')).toBeInTheDocument()
    expect(within(rows[1]).getByText('첫 줄입니다. 둘째 줄입니다.')).toBeInTheDocument()
    expect(within(rows[4]).getAllByRole('link')).toHaveLength(3)
  })

  it("breaks the label '편집자의 한 마디' into two lines, still read as one name", () => {
    setup()
    const label = screen.getByRole('heading', { level: 2, name: '편집자의 한 마디' })
    expect([...label.querySelectorAll('.bookpage__side-line')].map((el) => el.textContent)).toEqual(['편집자의', '한 마디'])
    expect(rule('.bookpage__side-line')).toContain('display: block')
  })

  it('lists the contents: each part with its label and title, and its chapters under it', () => {
    setup()
    const toc = text().querySelector<HTMLElement>('.bookpage__toc')!
    const entries = [...toc.children] as HTMLElement[]
    expect(entries).toHaveLength(3)
    expect(entries.map((li) => li.querySelector('.bookpage__toc-label')!.textContent)).toEqual(['들어가는 글', '1부', '나가는 글'])
    expect(entries[0].querySelector('.bookpage__toc-title')).toHaveTextContent('여는 말의 제목')
    expect([...entries[1].querySelectorAll('.bookpage__toc-items > li')].map((li) => li.textContent)).toEqual(['첫 장', '둘째 장'])
    // 제목이 없는 항목은 이름만, 장이 없는 항목은 목록 없이
    expect(entries[2].querySelector('.bookpage__toc-title')).toBeNull()
    expect(entries[0].querySelector('.bookpage__toc-items')).toBeNull()
  })

  it('sets the parts of the contents in plain weight, and the chapters under them in a softer ink (2026-11-27)', () => {
    expect(rule('.bookpage__toc-head')).toContain('font-weight: 400')
    expect(rule('.bookpage__toc-head')).not.toContain('700')
    // 장 제목만의 규칙(목록 초기화 규칙과 따로 있다)
    expect(css).toMatch(/\n\n\.bookpage__toc-items \{[^}]*color: var\(--ink-soft\)/)
    expect(tokens).toMatch(/--ink-soft:\s*#4c4c4c/)
    expect(contrastRatio('#4c4c4c', LEAF_PAPER)).toBeGreaterThanOrEqual(4.5)
  })

  it("introduces the author: the name in bold with the one-line introduction beside it in plain weight, then the paragraphs", () => {
    setup()
    const intro = text().querySelector<HTMLElement>('.bookpage__intro')!
    const head = intro.firstElementChild as HTMLElement
    expect(head).toHaveClass('bookpage__intro-head')
    expect([...head.children].map((el) => [el.className, el.textContent])).toEqual([
      ['bookpage__intro-name', books[10].author],
      ['bookpage__tagline', '한 줄로 소개하는 문장'],
    ])
    expect([...intro.querySelectorAll('.bookpage__intro-text')].map((p) => p.textContent)).toEqual(['첫 문단입니다.', '둘째 문단입니다.'])
    expect(rule('.bookpage__intro-name')).toContain('font-weight: 700')
    expect(rule('.bookpage__tagline')).toContain('font-weight: 400')
    // 한 줄 소개는 이름(16px)보다 1px 작다
    expect(rule('.bookpage__intro-head')).toContain('font-size: 16px')
    expect(rule('.bookpage__tagline')).toContain('font-size: 15px')
  })

  it('shows the name alone when a book has no one-line introduction', () => {
    render(<BookPage books={books} currentIndex={10} intros={{ 11: { tagline: '', text: ['문단.'] } }} onGo={vi.fn()} />)
    const head = text().querySelector<HTMLElement>('.bookpage__intro-head')!
    expect(head.children).toHaveLength(1)
    expect(head.firstElementChild).toHaveTextContent(books[10].author)
  })

  it('leaves out the rows that have nothing to say (no made-up text)', () => {
    setup(11)
    const labels = [...text().querySelectorAll('.bookpage__side')].map((el) => el.textContent)
    expect(labels).toEqual(['자세히 보기'])
    expect(text().querySelector('.bookpage__toc')).toBeNull()
    expect(text().querySelector('.bookpage__intro')).toBeNull()
  })

  it("paints the labels in the book's own colour, darkened until it reads on the sheet", () => {
    setup()
    expect(text().style.getPropertyValue('--accent')).toBe(sheetAccent(bookColors[11].cover))
    expect(rule('.bookpage__side')).toContain('color: var(--accent, var(--ink))')
    for (const book of books) {
      const accent = sheetAccent(bookColors[book.no].cover)
      expect(contrastRatio(accent, LEAF_PAPER), `${book.no}권`).toBeGreaterThanOrEqual(4.5)
    }
    // 이미 읽히는 색은 그대로 둔다
    expect(sheetAccent('#111111')).toBe('#111111')
    expect(tokens).toMatch(new RegExp(`--leaf-paper:\\s*${LEAF_PAPER}`))
  })

  it('goes back to the top of the sheet when the book changes', () => {
    const view = setup()
    scroller().scrollTop = 400
    fireEvent.scroll(scroller())
    view.rerender(page(11))
    expect(scroller().scrollTop).toBe(0)
  })
})

describe('sheetScroll', () => {
  it('wheelBelongsToSheet: only inside the scrolling box, and only when the text is longer than the box', () => {
    setup()
    const title = document.getElementById('bookpage-title')!
    expect(wheelBelongsToSheet(title)).toBe(false)
    Object.defineProperty(scroller(), 'scrollHeight', { configurable: true, value: 1600 })
    Object.defineProperty(scroller(), 'clientHeight', { configurable: true, value: 800 })
    expect(wheelBelongsToSheet(title)).toBe(true)
    expect(wheelBelongsToSheet(scroller())).toBe(true)
    expect(wheelBelongsToSheet(document.querySelector('.bookpage__dial'))).toBe(false)
    expect(wheelBelongsToSheet(document.body)).toBe(false)
    expect(wheelBelongsToSheet(null)).toBe(false)
  })
})

describe('내지 한 장의 모양 (tokens only)', () => {
  it('is a sheet of the paper of the open book, with the ink of the shelf, on every book', () => {
    expect(tokens).toMatch(/--leaf-paper:\s*#fbfaf6/)
    const sheetRule = rule('.bookpage__sheet')
    expect(sheetRule).toContain('--paper: var(--leaf-paper)')
    expect(sheetRule).toContain('--ink: var(--shelf-ink)')
    expect(sheetRule).toContain('background: var(--paper)')
    expect(sheetRule).toContain('color: var(--ink)')
    expect(sheetRule).toContain('pointer-events: auto')
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    // 모서리는 살짝만 다듬는다(2026-12-04, 편집자 요청의 예외: 토큰 --corner). 그 밖의 둥근 모서리는 없다
    // 위 두 모서리만이다: 종이의 아래는 화면 밖으로 이어진다
    expect(sheetRule).toContain('border-radius: var(--corner) var(--corner) 0 0')
    expect(css.replace('border-radius: var(--corner) var(--corner) 0 0', '')).not.toMatch(/border-radius|gradient|italic/)
  })

  it('sits a little clear of where the title band ends (60%: --book-right), and no wider than 600px (2026-11-27)', () => {
    const sheetRule = rule('.bookpage__sheet')
    expect(sheetRule).toContain('top: 28px')
    expect(sheetRule).toContain('bottom: 0')
    // 제목 띠는 화면 폭의 60%에서 잘린다(index.css의 --book-right): 종이는 거기서 32px 띄운다(띠에 바로 붙지 않게)
    expect(sheetRule).toContain('left: calc(var(--book-right, 60%) + 32px)')
    // 오른쪽은 화면 끝에서 28px 안쪽을 넘지 않고, 넓은 화면에서는 600px에서 멈춘다(오른쪽이 비워진다)
    expect(sheetRule).toContain('width: min(600px, calc(40% - 60px))')
    expect(sheetRule).not.toMatch(/\bright:/)
    expect(tokens).toMatch(/--book-right:\s*60%/)
  })

  it('scrolls only inside the sheet, without passing the scroll on', () => {
    const box = rule('.bookpage__column')
    expect(box).toContain('overflow: hidden auto')
    expect(box).toContain('overscroll-behavior: contain')
    expect(box).toContain('scrollbar-width: none')
  })

  it('sets the label in a narrow column beside the text, with a line above each row', () => {
    const row = rule('.bookpage__row')
    expect(row).toContain('grid-template-columns: 96px minmax(0, 1fr)')
    expect(row).toContain('border-top: 1px solid var(--ink)')
  })

  it('keeps the dim store marks readable (3:1) on the sheet', () => {
    const paper = tokens.match(/--leaf-paper:\s*(#[0-9a-f]{6})/)![1]
    const ink = tokens.match(/--shelf-ink:\s*(#[0-9a-f]{6})/)![1]
    const [a, b] = [hexToRgb(ink), hexToRgb(paper)]
    const dim = rgbToHex(a.map((v, i) => Math.round(v * STORE_DIM + b[i] * (1 - STORE_DIM))))
    expect(contrastRatio(dim, paper)).toBeGreaterThanOrEqual(3)
    expect(contrastRatio(ink, paper)).toBeGreaterThanOrEqual(7)
  })
})
