import { describe, expect, it } from 'vitest'
import { authorIntros } from '../src/data/authorIntros'
import { blurbs } from '../src/data/blurbs'
import { books } from '../src/data/books'
import { tocs } from '../src/data/tocs'

/**
 * 책 페이지 글 칸의 '목차'와 '저자 소개'(2026-11-27, 편집자 요청).
 * 목차는 들어가는 글부터 나가는 글까지: '이 책을 읽기 전에'(학문의 분류, 주요 키워드), 'Q/A 묻고 답하기', 주석, 참고문헌은 뺀다.
 * 저자 소개는 앞날개의 글을 그대로 쓰지 않고 독자가 듣고 싶은 내용으로 갈무리한 글이고, 맨 위는 앞날개의 저자 한 줄 소개다.
 * 저자 소개 칸이 생겼으니 책 소개는 저자의 이름·소속으로 책을 소개하지 않는다.
 */
describe('tocs: 권별 목차', () => {
  it('has the contents of every book, and only of known books', () => {
    for (const book of books) expect(tocs[book.no]?.length ?? 0, `${book.no}권`).toBeGreaterThanOrEqual(3)
    const known = new Set(books.map((b) => b.no))
    for (const no of Object.keys(tocs)) expect(known.has(Number(no)), `${no}권`).toBe(true)
  })

  it('leaves out the front and back matter and the Q/A pages', () => {
    const left = /이 책을 읽기 전에|학문의 분류|주요 키워드|묻고 답하기|Q\s*\/\s*A/
    const back = /^(주석|주|참고문헌|참고 문헌|찾아보기|그림 출처)$/
    for (const book of books) {
      for (const entry of tocs[book.no] ?? []) {
        for (const line of [entry.label, entry.title, ...(entry.items ?? [])]) expect(line, `${book.no}권`).not.toMatch(left)
        expect(entry.label, `${book.no}권`).not.toMatch(back)
        expect(entry.title, `${book.no}권`).not.toMatch(back)
      }
    }
  })

  it("joins a part's second line with ' - ', not with an underscore (2026-11-27)", () => {
    for (const book of books) {
      for (const entry of tocs[book.no] ?? []) expect(entry.title, `${book.no}권 ${entry.label}`).not.toContain('_')
    }
    expect(tocs[3][1].title).toBe('삶에 수학이 들어오는 순간 - 사색으로 푸는 수학')
  })

  it('writes every line as one trimmed line, with a label on every entry', () => {
    for (const book of books) {
      for (const entry of tocs[book.no] ?? []) {
        expect(entry.label.length, `${book.no}권`).toBeGreaterThan(0)
        for (const line of [entry.label, entry.title, ...(entry.items ?? [])]) {
          expect(line, `${book.no}권`).toBe(line.trim())
          expect(line, `${book.no}권`).not.toMatch(/\n|\t| {2}/)
        }
        if (entry.items) expect(entry.items.length, `${book.no}권 ${entry.label}`).toBeGreaterThan(0)
      }
    }
  })
})

describe('authorIntros: 권별 저자 소개', () => {
  it('has an introduction for every book: one or two paragraphs, not a long list', () => {
    for (const book of books) {
      const intro = authorIntros[book.no]
      expect(intro, `${book.no}권`).toBeDefined()
      expect(intro.text.length, `${book.no}권`).toBeGreaterThanOrEqual(1)
      expect(intro.text.length, `${book.no}권`).toBeLessThanOrEqual(2)
      const length = intro.text.join('').length
      expect(length, `${book.no}권`).toBeGreaterThanOrEqual(80)
      expect(length, `${book.no}권`).toBeLessThanOrEqual(340)
    }
  })

  it('keeps the one-line introduction to one line', () => {
    for (const book of books) {
      const { tagline } = authorIntros[book.no]
      expect(tagline, `${book.no}권`).toBe(tagline.trim())
      expect(tagline, `${book.no}권`).not.toMatch(/\n| {2}/)
      expect(tagline.length, `${book.no}권`).toBeLessThanOrEqual(60)
    }
  })

  it("does not introduce the author by the post ('서울대학교 ○○과 교수') or by name, and does not boast", () => {
    for (const book of books) {
      const text = authorIntros[book.no].text.join(' ')
      expect(text, `${book.no}권`).not.toMatch(/서울대(학교)?[^.。]{0,24}교수/)
      // 책 제목(『…』) 안에 든 이름은 제목이라 둔다(9권의 공저 제목)
      expect(text.replace(/『[^』]*』/g, ''), `${book.no}권`).not.toContain(book.author)
      expect(text, `${book.no}권`).not.toMatch(/국내 1호|세계적 권위|최고의|석학/)
      // 평서문으로 쓴다(존댓말 없음)
      expect(text, `${book.no}권`).not.toMatch(/습니다|입니다|해요|!/)
    }
  })
})

describe('blurbs: 책 소개는 저자의 이름·직함으로 소개하지 않는다', () => {
  it('has no author name and no 교수 in the summary of any book', () => {
    for (const book of books) {
      const summary = blurbs[book.no]?.summary ?? ''
      expect(summary, `${book.no}권`).not.toContain(book.author)
      expect(summary, `${book.no}권`).not.toMatch(/교수/)
    }
  })
})
