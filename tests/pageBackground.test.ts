import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { bookColors, coverColorFor } from '../src/data/bookColors'
import { books } from '../src/data/books'
import { contrastRatio, oklabDistance } from '../src/data/colorMath'
import { previews } from '../src/data/previews'

interface Proposal {
  cover: string
  endpaper: string | null
  recommended: 'tint' | 'deep'
  tint: { background: string; text: 'ink' | 'paper' }
  deep: { background: string; text: 'ink' | 'paper' }
}
const proposal: Record<string, Proposal> = JSON.parse(readFileSync('docs/배경색-제안.json', 'utf8'))

/**
 * 표지가 원래 밝은 세 권(2026-12-02): 처음에는 깊은 톤(어두운 바탕)이었는데 편집자가 "튄다"고 해 밝은 대안으로 바꿨다.
 * 후보는 `scripts/bgPaletteDark.py`가 만든 `docs/배경색-제안-어두운권.json`에 있고, 편집자가 고른 것은 아래다
 * (21권 = 같은 색상을 표지보다 더 밝게, 28·32권 = 색상을 50° 옆으로 옮긴 옅은 톤).
 */
type PaleKey = 'paler' | 'side'
const paleChoice: Record<number, PaleKey> = { 21: 'paler', 28: 'side', 32: 'side' }
const paleProposal: Record<string, Partial<Record<PaleKey, { background: string; text: 'ink' | 'paper' }>>> = JSON.parse(
  readFileSync('docs/배경색-제안-어두운권.json', 'utf8'),
)

/** 펼친 책의 본문 종이(shelf3d/reader.ts의 PAPER) */
const PAGE_WHITE = '#fbfaf6'

describe('oklabDistance: 두 색이 눈에 얼마나 다른가', () => {
  it('is zero for the same colour and about one between black and white', () => {
    expect(oklabDistance('#336699', '#336699')).toBe(0)
    expect(oklabDistance('#000000', '#ffffff')).toBeCloseTo(1, 2)
  })
  it('is the same whichever way round, and small for colours that look alike', () => {
    expect(oklabDistance('#f26660', '#ff685d')).toBeCloseTo(oklabDistance('#ff685d', '#f26660'), 10)
    expect(oklabDistance('#f26660', '#ff685d')).toBeLessThan(0.05)
    expect(oklabDistance('#f26660', '#ffd1cd')).toBeGreaterThan(0.2)
  })
})

describe('책 페이지의 배경색(2026-11-27): 표지색·면지색과 같지 않되 어울리는 색', () => {
  it('keeps the colour of the cover beside the background, for every book', () => {
    for (const book of books) {
      expect(bookColors[book.no].cover, `${book.no}권`).toMatch(/^#[0-9a-f]{6}$/)
      expect(coverColorFor(book.no)).toBe(bookColors[book.no].cover)
    }
    expect(coverColorFor(999)).toBeNull()
  })

  it('stands apart from the cover, the endpaper and the white paper of the open book', () => {
    for (const book of books) {
      const { background, cover } = bookColors[book.no]
      const endpaper = previews[book.no]?.endpaper
      expect(oklabDistance(background, cover), `${book.no}권 표지`).toBeGreaterThanOrEqual(0.1)
      if (endpaper) expect(oklabDistance(background, endpaper), `${book.no}권 면지`).toBeGreaterThanOrEqual(0.1)
      expect(oklabDistance(background, PAGE_WHITE), `${book.no}권 종이`).toBeGreaterThanOrEqual(0.06)
    }
  })

  it('is the recommended pale tone of the proposal, and for the three pale covers the pale alternative the editor chose', () => {
    for (const book of books) {
      const p = proposal[book.no]
      expect(bookColors[book.no].cover, `${book.no}권`).toBe(p.cover)
      const picked = paleChoice[book.no] ? paleProposal[book.no][paleChoice[book.no]]! : p[p.recommended]
      expect(bookColors[book.no].background, `${book.no}권`).toBe(picked.background)
      expect(bookColors[book.no].text, `${book.no}권`).toBe(picked.text)
    }
    // 첫 제안에서 깊은 톤을 권했던 권이 바로 이 세 권이다
    expect(books.filter((b) => proposal[b.no].recommended === 'deep').map((b) => b.no)).toEqual(Object.keys(paleChoice).map(Number))
    expect(bookColors[21].background).toBe('#ffe0ec')
    expect(bookColors[28].background).toBe('#eaf2cc')
    expect(bookColors[32].background).toBe('#ddeddb')
  })

  it('has no dark page any more: every book is a pale ground with ink on it (2026-12-02)', () => {
    for (const book of books) {
      expect(bookColors[book.no].text, `${book.no}권`).toBe('ink')
      expect(contrastRatio('#111111', bookColors[book.no].background), `${book.no}권`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('keeps the three new grounds apart from one another', () => {
    const three = [21, 28, 32].map((no) => bookColors[no].background)
    // 0.02쯤이 겨우 구별되는 차이다. 28권(연두)과 32권(풀색)이 가장 가깝다(0.031)
    for (let i = 0; i < 3; i += 1) for (let k = i + 1; k < 3; k += 1) expect(oklabDistance(three[i], three[k])).toBeGreaterThanOrEqual(0.03)
  })

  it('draws the endpaper of a book without a spot colour in the colour of its cover, not of the page', () => {
    const scene = readFileSync('src/shelf3d/scene.ts', 'utf8')
    expect(scene).toContain('endpaper: preview?.endpaper ?? coverColorFor(no) ?? colors.blank')
  })

  it('draws the volume dial in the colour of the text, so it shows on a pale page', () => {
    const css = readFileSync('src/page/bookPage.css', 'utf8')
    const at = css.indexOf('.bookpage__dial {')
    const rule = css.slice(at, css.indexOf('}', at))
    expect(rule).toContain('--dial-line: var(--ink)')
    expect(rule).toContain('--dial-pointer: var(--ink)')
  })
})
