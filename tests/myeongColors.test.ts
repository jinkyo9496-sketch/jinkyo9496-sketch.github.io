import { describe, expect, it } from 'vitest'
import { books } from '../src/data/books'
import { contrastRatio } from '../src/data/colorMath'
import { MYEONG_MIN_CONTRAST, myeongColorFor, myeongColors } from '../src/data/myeongColors'
import { shelfTintFor } from '../src/data/shelfTint'

describe("myeongColors: 권별로 로고의 '명'에 칠하는 색", () => {
  it('모든 책에 색이 있고 남는 번호가 없다', () => {
    const nos = Object.keys(myeongColors).map(Number).sort((a, b) => a - b)
    expect(nos).toEqual(books.map((b) => b.no))
  })

  it('색은 #rrggbb(소문자) 표기다', () => {
    for (const color of Object.values(myeongColors)) expect(color).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('각 색은 그 권의 바탕(대표색 50%) 위에서 밝기 대비 2.4:1 이상이다', () => {
    expect(MYEONG_MIN_CONTRAST).toBe(2.4)
    const low = books
      .map((b) => ({ no: b.no, ratio: contrastRatio(myeongColors[b.no], shelfTintFor(b.no, 0.5)!) }))
      .filter((x) => x.ratio < MYEONG_MIN_CONTRAST)
      .map((x) => `${x.no}권 ${x.ratio.toFixed(3)}`)
    expect(low).toEqual([])
  })

  it('myeongColorFor: 그 권의 색을 돌려주고, 표에 없는 권이면 null', () => {
    expect(myeongColorFor(1)).toBe(myeongColors[1])
    expect(myeongColorFor(2)).toBe('#111111')
    expect(myeongColorFor(0)).toBeNull()
    expect(myeongColorFor(books.length + 1)).toBeNull()
  })
})
