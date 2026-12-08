import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { bookColors } from '../src/data/bookColors'
import { PAPER, contrastRatio, INK } from '../src/data/colorMath'
import { books } from '../src/data/books'
import * as tintModule from '../src/data/shelfTint'
import { fieldsTintOn, SHELF_TINT, SHELF_TINT_ON, shelfTintFor, shelfTintOn, shelfTintStrength } from '../src/data/shelfTint'

beforeEach(() => {
  vi.spyOn(console, 'info').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
})

/**
 * 서가의 바탕색(2026-12-03 편집자 요청): 가운데 책이 앞표지를 보이고 있을 때, 그 책의 대표색(책 페이지의 바탕색)을
 * 종이색에 옅게 섞은 색이 서가에 깔린다. 책 페이지의 색은 그대로라, 책을 누르면 같은 색이 옅은 데서 진하게 차오른다.
 */
describe('shelfTintFor: 서가에 까는 옅은 대표색', () => {
  it('is the paper colour at 0 and the book page colour at 1', () => {
    expect(shelfTintFor(1, 0)).toBe(PAPER)
    expect(shelfTintFor(1, 1)).toBe(bookColors[1].background)
  })

  it('sits between the two, channel by channel', () => {
    // 1권 #ffd1cd 와 종이 #fcfcfb 의 절반
    expect(shelfTintFor(1, 0.5)).toBe('#fee7e4')
  })

  it('is null for a book without a colour', () => {
    expect(shelfTintFor(9999, 0.5)).toBeNull()
  })

  it('keeps ink readable on every book', () => {
    for (const book of books) expect(contrastRatio(INK, shelfTintFor(book.no)!)).toBeGreaterThanOrEqual(4.5)
  })

  it('is always paler than the book page, so opening a book still deepens the colour', () => {
    expect(SHELF_TINT).toBeGreaterThan(0)
    expect(SHELF_TINT).toBeLessThan(1)
  })
})

describe('shelfTintOn: 언제 까는가', () => {
  const on = { screen: 'shelf', closed: false, pageShown: false } as const
  it('is on at the shelf while the middle book shows its cover', () => {
    expect(shelfTintOn(on)).toBe(true)
  })
  it('is off on the other screens', () => {
    for (const screen of ['intro', 'feature', 'authors', 'fields', 'about'] as const) expect(shelfTintOn({ ...on, screen })).toBe(false)
  })
  it('is off while the books pass by as spines (held arrow key, the welcome row)', () => {
    expect(shelfTintOn({ ...on, closed: true })).toBe(false)
  })
  it('is off while the book page is shown: the page has its own colour', () => {
    expect(shelfTintOn({ ...on, pageShown: true })).toBe(false)
  })
})

// 2026-12-04 편집자: "(`?tint=50`) 이 버전을 개발 서버에 반영해주세요. 앞으로 이게 기본값입니다" → 켰다.
// 2026-12-07 편집자: "tint=50 외에 다른 진하기 비율은 필요 없습니다" → 농도는 50% 하나다: 후보 목록도, 주소로 바꿔 보는 것도 없앴다
describe('shelfTintStrength: 농도는 50% 하나', () => {
  it('is switched on at 50%', () => {
    expect(SHELF_TINT_ON).toBe(true)
    expect(SHELF_TINT).toBe(0.5)
    expect(shelfTintStrength()).toBe(0.5)
  })
  it('offers no other strength and does not read the address', () => {
    expect('SHELF_TINT_CHOICES' in tintModule).toBe(false)
    expect('tintFromQuery' in tintModule).toBe(false)
  })
})

describe('분류 보기의 바탕색(2026-12-08 7차 편집자 "상단 제목에 검은색이 칠해진 가장 메인 책의 배경색으로 화면 색이 바뀌게")', () => {
  it('분류 보기이고, 책 페이지가 보이지 않고, 보기가 바뀌는 중이 아닐 때만 깐다', () => {
    expect(fieldsTintOn({ screen: 'fields', pageShown: false, shifting: false })).toBe(true)
    expect(fieldsTintOn({ screen: 'fields', pageShown: true, shifting: false })).toBe(false)
    expect(fieldsTintOn({ screen: 'fields', pageShown: false, shifting: true })).toBe(false)
    expect(fieldsTintOn({ screen: 'shelf', pageShown: false, shifting: false })).toBe(false)
    expect(fieldsTintOn({ screen: 'authors', pageShown: false, shifting: false })).toBe(false)
  })
})

describe('App: 서가의 바탕색', () => {
  const bg = () => document.querySelector<HTMLElement>('.app')!.style.getPropertyValue('--page-bg')
  const marked = () => document.querySelector<HTMLElement>('.app')!.hasAttribute('data-tint')

  it('lays the pale colour of the middle book under the shelf', () => {
    render(<App renderer="css" initial={{ screen: 'shelf', index: 4 }} tint={0.5} />)
    expect(bg()).toBe(shelfTintFor(5, 0.5))
    expect(marked()).toBe(true)
  })

  it('leaves the welcome screen and the fields screen in paper', () => {
    const { unmount } = render(<App renderer="css" tint={0.5} />)
    expect(bg()).toBe('')
    expect(marked()).toBe(false)
    unmount()
    render(<App renderer="css" initial={{ screen: 'fields', index: 4 }} tint={0.5} />)
    expect(bg()).toBe('')
  })

  it('lays the 50% colour by default: the switch is on', () => {
    render(<App renderer="css" initial={{ screen: 'shelf', index: 4 }} />)
    expect(bg()).toBe(shelfTintFor(5, 0.5))
    expect(marked()).toBe(true)
  })

  it('lays nothing when the strength is 0', () => {
    render(<App renderer="css" initial={{ screen: 'shelf', index: 4 }} tint={0} />)
    expect(bg()).toBe('')
    expect(marked()).toBe(false)
  })
})
