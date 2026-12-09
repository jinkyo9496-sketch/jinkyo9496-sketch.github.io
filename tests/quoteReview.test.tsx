import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Quote } from '../src/data/quotes'
import { QuoteReview } from '../src/dev/QuoteReview'
import {
  REVIEW_STORAGE_KEY,
  exportDropped,
  isQuoteReview,
  keptPerBook,
  parseDropped,
  pruneDropped,
  quoteKey,
  serializeDropped,
  stepReview,
  toggleDropped,
} from '../src/dev/reviewState'

const list: Quote[] = [
  { no: 1, text: '첫째 문장.', page: '10' },
  { no: 1, text: '둘째 문장.', page: '20' },
  { no: 2, text: '셋째 문장.', page: '30' },
]

function memoryStorage(initial?: string) {
  const data = new Map<string, string>(initial ? [[REVIEW_STORAGE_KEY, initial]] : [])
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data }
}

/** 문장 거르기(개발 서버 `?quotes=review`, 2026-12-09 편집자 요청) */
describe('quoteReview: 순수 계산', () => {
  it('keys a quote by volume and text, so deleting other lines keeps it', () => {
    expect(quoteKey(list[1])).toBe('1|둘째 문장.')
  })

  it('reads and writes the dropped set, tolerating broken storage', () => {
    const set = toggleDropped(new Set(), 'a')
    expect(parseDropped(serializeDropped(set))).toEqual(new Set(['a']))
    expect(parseDropped(null)).toEqual(new Set())
    expect(parseDropped('{깨짐')).toEqual(new Set())
    expect(parseDropped('[1, "b"]')).toEqual(new Set(['b']))
    expect(toggleDropped(set, 'a')).toEqual(new Set())
  })

  it('forgets keys of quotes no longer in the list', () => {
    expect(pruneDropped(new Set([quoteKey(list[0]), '9|없는 문장']), list)).toEqual(new Set([quoteKey(list[0])]))
  })

  it('steps around both ends', () => {
    expect(stepReview(2, 1, 3)).toBe(0)
    expect(stepReview(0, -1, 3)).toBe(2)
    expect(stepReview(0, 1, 0)).toBe(0)
  })

  it('counts what each volume keeps and names volumes left empty in the export', () => {
    const dropped = new Set([quoteKey(list[2]), quoteKey(list[0])])
    expect(keptPerBook(list, dropped)).toEqual(new Map([[1, 1], [2, 0]]))
    const text = exportDropped(list, dropped)
    expect(text.split('\n')).toEqual(['뺄 문장 2개 / 전체 3개', '1권 (10쪽) 첫째 문장.', '2권 (30쪽) 셋째 문장.', '', '문장이 하나도 남지 않는 권: 2권'])
  })

  it('opens only on the dev server with ?quotes=review', () => {
    expect(isQuoteReview('?quotes=review', true)).toBe(true)
    expect(isQuoteReview('?quotes=review', false)).toBe(false)
    expect(isQuoteReview('', true)).toBe(false)
  })
})

describe('QuoteReview: 화면', () => {
  it('shows one quote with its book and page, and steps with the arrow keys', () => {
    render(<QuoteReview list={list} storage={memoryStorage()} />)
    expect(screen.getByText('첫째 문장.')).toBeInTheDocument()
    expect(screen.getByText('10쪽')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(screen.getByText('둘째 문장.')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(screen.getByText('셋째 문장.')).toBeInTheDocument()
  })

  it('drops and restores with X or the button, and saves to storage', () => {
    const storage = memoryStorage()
    render(<QuoteReview list={list} storage={storage} />)
    fireEvent.keyDown(window, { key: 'x' })
    expect(screen.getByText('뺌')).toBeInTheDocument()
    expect(parseDropped(storage.data.get(REVIEW_STORAGE_KEY) ?? null)).toEqual(new Set([quoteKey(list[0])]))
    fireEvent.click(screen.getByRole('button', { name: '되살리기' }))
    expect(screen.queryByText('뺌')).toBeNull()
    expect(parseDropped(storage.data.get(REVIEW_STORAGE_KEY) ?? null)).toEqual(new Set())
  })

  it('remembers earlier choices and can list only the dropped ones', () => {
    render(<QuoteReview list={list} storage={memoryStorage(JSON.stringify([quoteKey(list[1])]))} />)
    fireEvent.click(screen.getByRole('button', { name: '뺀 것만 보기' }))
    expect(screen.getByText('둘째 문장.')).toBeInTheDocument()
    expect(screen.getByText(/1 \/ 1/)).toBeInTheDocument()
  })

  it('turns on the Tab marker that draws the focus ring of the [ ] buttons', () => {
    render(<QuoteReview list={list} storage={memoryStorage()} />)
    expect(document.documentElement.hasAttribute('data-tabbed')).toBe(false)
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.documentElement.hasAttribute('data-tabbed')).toBe(true)
  })

  it('shows the export text', () => {
    render(<QuoteReview list={list} storage={memoryStorage(JSON.stringify([quoteKey(list[2])]))} />)
    fireEvent.click(screen.getByRole('button', { name: '목록 보기' }))
    expect((screen.getByRole('textbox', { name: '뺄 문장 목록' }) as HTMLTextAreaElement).value).toContain('2권 (30쪽) 셋째 문장.')
  })
})

/** 본문에서 쪽을 찾지 못한 문장(page '', 2026-12-09 3차 42권) */
describe('quoteReview: 쪽이 없는 문장', () => {
  const noPage: Quote[] = [{ no: 42, text: '쪽 없는 문장.', page: '' }]

  it('내보낼 글에 "쪽 확인 못 함"으로 적는다("()쪽"이 되지 않는다)', () => {
    const text = exportDropped(noPage, new Set([quoteKey(noPage[0])]))
    expect(text.split(String.fromCharCode(10))[1]).toBe('42권 (쪽 확인 못 함) 쪽 없는 문장.')
  })

  it('화면에도 "쪽 확인 못 함"으로 보인다', () => {
    render(<QuoteReview list={noPage} storage={memoryStorage()} />)
    expect(screen.getByText('쪽 확인 못 함')).toBeInTheDocument()
    expect(screen.queryByText(/^쪽$/)).toBeNull()
  })
})
