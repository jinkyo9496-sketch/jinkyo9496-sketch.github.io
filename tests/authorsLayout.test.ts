import { describe, expect, it } from 'vitest'
import { ABOUT, AUTHORS, authorsLayoutFor, authorsStyle, flowStep, glideStep, stepTarget, wrap } from '../src/authors/layout'
import { bookHeightFor, shelfLiftFor } from '../src/shelf/metrics'

const ASPECT = 0.6812
// 1440×900: 헤더 56 + 띠 91.2 = 서가 칸의 위 147.2, 칸 높이 900 − 147.2 − 48
const WIDE = { rowTop: 147.2, rowHeight: 704.8, viewportWidth: 1440, viewportHeight: 900, coverAspect: ASPECT, headerHeight: 56 }
const bookBox = (input: typeof WIDE) => {
  const height = bookHeightFor(input)
  const top = input.rowTop + input.rowHeight / 2 - shelfLiftFor(input.rowHeight, height) - height / 2
  return { height, bottom: top + height }
}

describe('authorsLayoutFor: 서가 아래 저자 화면의 자리(2026-12-04)', () => {
  it('책의 아래쪽 5분의 1이 헤더 바로 아래에 남도록 화면을 올린다(화면의 절반을 조금 넘게)', () => {
    const layout = authorsLayoutFor(WIDE)!
    const book = bookBox(WIDE)
    // 처음에는 1/3이었다: 편집자 "책이 조금 덜 보여도 될 것 같습니다"(2026-12-04)
    expect(AUTHORS.keep).toBeCloseTo(0.2)
    // 올린 뒤 책의 아랫선은 헤더 아래 책 높이의 1/5 자리에 있다
    expect(book.bottom - layout.shift).toBeCloseTo(WIDE.headerHeight + book.height * AUTHORS.keep)
    expect(layout.shift / WIDE.viewportHeight).toBeGreaterThan(0.5)
    expect(layout.shift / WIDE.viewportHeight).toBeLessThan(0.75)
  })

  it('저자 칸(문구 + 사진)은 책 아래에 숨을 두고 시작해 화면 맨 아래까지다', () => {
    const layout = authorsLayoutFor(WIDE)!
    const book = bookBox(WIDE)
    // 저자 칸의 위는 저자 자리(서가 화면 바로 아래 칸)에서 잰 값이라 음수다: 서가 화면 안으로 올라와 있다
    const topInShelf = layout.top + WIDE.viewportHeight
    expect(topInShelf).toBeCloseTo(book.bottom + book.height * AUTHORS.gap)
    expect(AUTHORS.gap).toBeGreaterThanOrEqual(0.08)
    // 화면을 올린 뒤의 위 + 높이 = 화면의 아래 끝
    expect(topInShelf - layout.shift + layout.height).toBeCloseTo(WIDE.viewportHeight)
  })

  it('낮은 창에서도 저자 칸은 최소 높이를 지킨다', () => {
    const low = { ...WIDE, rowHeight: 300, viewportHeight: 496 }
    expect(authorsLayoutFor(low)!.height).toBeGreaterThanOrEqual(AUTHORS.minHeight)
  })

  it('서가 칸을 재지 못하면 null이고, CSS에는 아무것도 넘기지 않는다', () => {
    expect(authorsLayoutFor({ ...WIDE, rowHeight: 0 })).toBeNull()
    expect(authorsStyle(null)).toEqual({})
    expect(authorsStyle({ shift: 441.26, top: -212.04, height: 520, lift: 160.04, squeeze: 12.04 })).toEqual({
      '--authors-shift': '441.3px',
      '--authors-top': '-212px',
      '--authors-h': '520px',
      '--about-lift': '160px',
      '--about-squeeze': '12px',
    })
  })
})

describe('사이트 소개(2026-12-08): 저자 화면에서 한 번 더 내리면 올리는 양', () => {
  it("'듣는 서가명강'(저자 칸의 위)이 헤더 바로 아래(ABOUT.pad 띄워)까지 올라간다", () => {
    const layout = authorsLayoutFor(WIDE)!
    const book = bookBox(WIDE)
    // 저자 화면에서 저자 칸의 위(화면 기준) = 헤더 + 남은 책 + 틈
    const copyTop = WIDE.headerHeight + book.height * (AUTHORS.keep + AUTHORS.gap)
    expect(copyTop - layout.lift).toBeCloseTo(WIDE.headerHeight + ABOUT.pad)
  })

  it('낮은 창·좁은 창에서도 제목은 헤더 아래 pad 자리다: 소개 칸이 모자라면 올리지 않고 사진 줄을 줄인다(squeeze)', () => {
    for (const input of [WIDE, { ...WIDE, rowHeight: 420, viewportHeight: 640, viewportWidth: 1366 }, { ...WIDE, rowTop: 120, rowHeight: 470, viewportWidth: 375, viewportHeight: 667 }]) {
      const layout = authorsLayoutFor(input)!
      const book = bookBox(input)
      const copyTop = input.headerHeight + book.height * (AUTHORS.keep + AUTHORS.gap)
      expect(copyTop - layout.lift).toBeCloseTo(input.headerHeight + ABOUT.pad)
      // 화면 아래의 소개 칸 = 올린 양 + 사진 줄에서 덜어 낸 양. 늘 소개 칸의 최소 높이 이상이다
      const need = input.viewportWidth <= ABOUT.narrowWidth ? ABOUT.minHeightNarrow : ABOUT.minHeight
      expect(layout.lift + layout.squeeze).toBeGreaterThanOrEqual(need - 0.01)
      expect(layout.squeeze).toBeGreaterThanOrEqual(0)
    }
    // 넉넉한 창에서는 덜어 내지 않는다
    expect(authorsLayoutFor(WIDE)!.squeeze).toBe(0)
  })
})

describe('flowStep: 천천히 왼쪽으로 흐른다', () => {
  it('사진 한 장의 간격을 secondsPerPhoto에 지나간다', () => {
    const pitch = 980
    let at = 0
    for (let i = 0; i < 60; i++) at = flowStep(at, 1000 / 60, pitch, pitch * 4)
    expect(at).toBeCloseTo(pitch / AUTHORS.secondsPerPhoto)
    expect(AUTHORS.secondsPerPhoto).toBeGreaterThanOrEqual(12)
  })

  it('한 바퀴(네 장)를 돌면 처음으로 이어진다', () => {
    const pitch = 9800
    const ms = (20 / pitch) * AUTHORS.secondsPerPhoto * 1000
    expect(ms).toBeLessThan(100)
    expect(flowStep(pitch * 4 - 10, ms, pitch, pitch * 4)).toBeCloseTo(10)
  })

  it('잴 수 없거나(0) 오래 멈췄던 프레임에서는 튀지 않는다', () => {
    expect(flowStep(30, 16, 0, 0)).toBe(0)
    expect(flowStep(0, 60_000, 980, 3920)).toBeCloseTo((980 / AUTHORS.secondsPerPhoto) * 0.1)
  })
})

describe('넘기기: 좌우 버튼(2026-12-04)', () => {
  const pitch = 600

  it('stepTarget: 그 방향으로 가장 가까운 사진의 시작으로, 시작에 있으면 한 장 더', () => {
    expect(stepTarget(250, pitch, 1)).toBe(600)
    expect(stepTarget(250, pitch, -1)).toBe(0)
    expect(stepTarget(600, pitch, 1)).toBe(1200)
    expect(stepTarget(600, pitch, -1)).toBe(0)
    // 첫 사진에서 뒤로: 한 바퀴 앞(마지막 사진)으로 돌아간다
    expect(stepTarget(0, pitch, -1)).toBe(-600)
    expect(stepTarget(120, 0, 1)).toBe(120)
  })

  it('glideStep: 남은 거리가 줄며 다가가고, 닿으면 멈춘다', () => {
    let at = 0
    const seen = [at]
    for (let i = 0; i < 60; i++) seen.push((at = glideStep(at, 600, 1000 / 60)))
    expect(seen.every((v, i) => i === 0 || v >= seen[i - 1])).toBe(true)
    // 0.6초쯤이면 거의 닿는다
    expect(seen[36]).toBeGreaterThan(590)
    let end = 0
    for (let i = 0; i < 200; i++) end = glideStep(end, 600, 1000 / 60)
    expect(end).toBe(600)
    expect(wrap(-600, 2400)).toBe(1800)
    expect(wrap(2400, 2400)).toBe(0)
  })

  it('포인터를 올린 사진은 살짝만 커진다(밀어내기는 authors.css가 이 배율로 계산한다)', () => {
    expect(AUTHORS.hoverScale).toBeGreaterThan(1.02)
    expect(AUTHORS.hoverScale).toBeLessThanOrEqual(1.1)
  })
})
