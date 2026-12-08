import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { books } from '../src/data/books'
import { computeShelfLayout } from '../src/shelf/layout'
import { sideToggleCenter, sideToggleCover } from '../src/chrome/sideToggle'

/**
 * 서가 왼쪽의 `분류로 보기`(2026-12-08 편집자 요청): 책의 세로 가운데 높이, 왼쪽 여백에 놓인다.
 * 같은 날 다시 요청: 책과 글자가 겹치면 바로 사라지지 말고 글자가 책에 덮여 점점 사라지다가, 완전히 덮였을 때
 * 왼쪽 아래의 `분류로 보기`가 생긴다. 그래서 판정은 '글자가 얼마나 덮였나(cover)'와 '조금이라도 보이나(fits)'다.
 */
const W = 1440
const H = 594 // 1440×900에서 서가의 책 높이
const opts = { bookHeight: H, gap: 44, currentGap: 52 }
const at = (index: number) => computeShelfLayout(books, index, opts)
// 글자(1440에서 표제 띠 크기 3.6vw ≈ 52px, 여섯 자쯤)의 왼쪽·오른쪽 끝(화면 왼쪽에서)
const LABEL = { labelLeft: 20, labelRight: 20 + 250 }
const cover = (index: number, label = LABEL) => sideToggleCover({ slots: at(index), viewportWidth: W, ...label })

describe('sideToggleCover: 글자가 책에 얼마나 덮였나', () => {
  it('1권에서는 왼쪽이 비어 있어 하나도 덮이지 않는다', () => {
    expect(cover(0)).toEqual({ fits: true, cover: 0 })
  })

  it('권이 넘어가면 덮이는 폭이 늘다가, 완전히 덮이면 보이지 않는다(fits false). 뒤로 갈수록 계속 그렇다', () => {
    const all = books.map((_, i) => cover(i))
    const last = all.map((c) => c.fits).lastIndexOf(true)
    expect(last).toBeGreaterThanOrEqual(0)
    expect(last).toBeLessThan(10)
    expect(all.slice(0, last + 1).every((c) => c.fits)).toBe(true)
    expect(all.slice(last + 1).some((c) => c.fits)).toBe(false)
    // 덮인 폭은 권이 넘어갈수록 줄지 않는다
    for (let i = 1; i <= last; i++) expect(all[i].cover).toBeGreaterThanOrEqual(all[i - 1].cover)
  })

  it('경계: 맨 왼쪽 책의 왼쪽 끝이 글자의 왼쪽 끝까지 오면 다 덮인 것이다. 1px이라도 남으면 보인다', () => {
    const slots = at(0)
    const leftEdge = W / 2 + slots[0].x - slots[0].faceWidth / 2
    const width = 250
    const partly = sideToggleCover({ slots, viewportWidth: W, labelLeft: leftEdge - 1, labelRight: leftEdge - 1 + width })
    expect(partly).toEqual({ fits: true, cover: width - 1 })
    const gone = sideToggleCover({ slots, viewportWidth: W, labelLeft: leftEdge, labelRight: leftEdge + width })
    expect(gone.fits).toBe(false)
    const half = sideToggleCover({ slots, viewportWidth: W, labelLeft: leftEdge - 100, labelRight: leftEdge + 150 })
    expect(half).toEqual({ fits: true, cover: 150 })
  })

  it('책이 없거나 화면 폭·글자 폭을 모르면 보이지 않는다(왼쪽 아래의 버튼이 남는다)', () => {
    expect(sideToggleCover({ slots: [], viewportWidth: W, ...LABEL }).fits).toBe(false)
    expect(sideToggleCover({ slots: at(0), viewportWidth: 0, ...LABEL }).fits).toBe(false)
    expect(sideToggleCover({ slots: at(0), viewportWidth: W, labelLeft: 0, labelRight: 0 }).fits).toBe(false)
  })
})

describe('sideToggleCenter: 글자의 가운데 자리(2026-12-08 편집자 "파란 선 한 가운데")', () => {
  it('1권일 때의 빈 왼쪽 여백(화면 여백 ~ 1권의 왼쪽 끝) 한가운데다. 권을 넘겨도 움직이지 않는다', () => {
    const first = at(0)
    const leftEdge = W / 2 + first[0].x - first[0].faceWidth / 2
    const center = sideToggleCenter({ firstSlots: first, viewportWidth: W, pagePad: 20, labelWidth: 250 })
    expect(center).toBeCloseTo((20 + leftEdge) / 2, 5)
  })

  it('여백이 글자보다 좁으면 글의 왼쪽 끝이 화면 여백에 닿는 자리에서 멈춘다(화면 밖으로 나가지 않는다)', () => {
    const center = sideToggleCenter({ firstSlots: at(0), viewportWidth: W, pagePad: 20, labelWidth: 4000 })
    expect(center).toBe(20 + 2000)
  })

  it('책이나 화면 폭을 모르면 글의 왼쪽 끝을 화면 여백에 둔다', () => {
    expect(sideToggleCenter({ firstSlots: [], viewportWidth: W, pagePad: 20, labelWidth: 200 })).toBe(120)
    expect(sideToggleCenter({ firstSlots: at(0), viewportWidth: 0, pagePad: 20, labelWidth: 200 })).toBe(120)
  })
})

describe('글자 모양(chrome.css)', () => {
  const css = readFileSync(join(__dirname, '../src/chrome/chrome.css'), 'utf8')
  const rule = (selector: string) => {
    const start = css.indexOf(`${selector} {`)
    expect(start).toBeGreaterThan(-1)
    return css.slice(start, css.indexOf('}', start))
  }

  it('왼쪽 아래의 보기 버튼(분류로 보기·서가로 보기)은 16px로 키웠다(전 13px. 2026-12-08 "잘 안 보여서")', () => {
    expect(rule('.viewtoggle')).toMatch(/font-size:\s*16px/)
  })

  it('서가(.stage .shelf)는 1열에 못 박혀 있다: 왼쪽 판이 1열을 먼저 잡아도 서가가 밀려나지 않는다(책 누르기 먹통, 2026-12-08)', () => {
    const index = readFileSync(join(__dirname, '../src/index.css'), 'utf8')
    // 서가의 자리를 정하는 규칙(grid-row: 2)에 열도 있다
    expect(index).toMatch(/\n\.stage \.shelf \{[^}]*grid-row:\s*2;[^}]*grid-column:\s*1;/)
  })

  it('서가 왼쪽의 분류로 보기는 책의 세로 가운데(칸 가운데에서 --side-lift만큼 위)에 놓인다', () => {
    const side = rule('.stage__side-toggle')
    expect(side).toMatch(/top:\s*calc\(50% - var\(--side-lift, 0px\)\)/)
    expect(side).not.toMatch(/#[0-9a-f]{3,6}\b/i)
  })

  it('글자 크기·굵기·자간은 서가 위 표제 띠와 같다(2026-12-08 편집자 "위 도서 표제들과 비슷한 정도로")', () => {
    const band = readFileSync(join(__dirname, '../src/band/titleBand.css'), 'utf8')
    const start = band.indexOf('.band {')
    const bandRule = band.slice(start, band.indexOf('}', start))
    expect(bandRule).toMatch(/font-size:\s*var\(--band-size\)/)
    expect(bandRule).toMatch(/font-weight:\s*700/)
    expect(bandRule).toMatch(/letter-spacing:\s*-0\.03em/)
    const side = rule('.stage__side-toggle')
    expect(side).toMatch(/font-size:\s*var\(--band-size\)/)
    expect(side).toMatch(/font-weight:\s*700/)
    expect(side).toMatch(/letter-spacing:\s*-0\.03em/)
  })

  it('글자의 가운데가 --side-center(ShelfSideToggle이 잰다)에 온다: 가로도 세로도 가운데 맞춤, 바깥 여백 없음', () => {
    const side = rule('.stage__side-toggle')
    expect(side).toMatch(/left:\s*var\(--side-center\)/)
    expect(side).toMatch(/translate:\s*-50% -50%/)
    expect(side).toMatch(/margin:\s*0;/)
    // 안쪽 여백은 양쪽이 같아(.viewtoggle 0 8px) 버튼의 가운데 = 글의 가운데
    expect(rule('.viewtoggle')).toMatch(/padding:\s*0 8px/)
  })

  it('글자는 책 밑에 깔린다: 왼쪽 판이 서가 캔버스(z-index 1)보다 아래(0)이고, 누름은 덮이지 않은 부분만 받는다', () => {
    expect(rule('.stage__side')).toMatch(/z-index:\s*0/)
    expect(rule('.stage__side-toggle')).toMatch(/pointer-events:\s*none/)
    const hit = rule('.stage__side-toggle::after')
    expect(hit).toMatch(/pointer-events:\s*auto/)
    expect(hit).toMatch(/right:\s*var\(--side-cover, 0px\)/)
    expect(rule('.stage__side-toggle[data-off]::after')).toMatch(/pointer-events:\s*none/)
    // 평면 표지(CSS 서가)는 캔버스가 없다: 덮인 부분을 잘라 책 뒤로 들어간 것처럼 보인다
    expect(rule('.stage__side[data-flat] .stage__side-toggle')).toMatch(/clip-path:\s*inset\(0 var\(--side-cover, 0px\) 0 0\)/)
  })

  it('다 덮여 꺼질 때는 책이 다 지나간 뒤(--dur-shelf)에 꺼지고, 왼쪽 아래의 것도 그때 나온다', () => {
    expect(rule('.stage__side-toggle[data-covered]')).toMatch(/var\(--dur-shelf\)/)
    expect(rule('.bar__view:not([data-off])')).toMatch(/opacity 200ms linear var\(--dur-shelf\)/)
  })

  it('보이지 않는 쪽은 옅어지며 사라진다(자리는 지킨다)', () => {
    expect(rule('.viewtoggle[data-off]')).toMatch(/opacity:\s*0/)
    expect(rule('.viewtoggle[data-off]')).toMatch(/visibility:\s*hidden/)
  })
})
