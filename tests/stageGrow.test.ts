import { describe, expect, it } from 'vitest'
import { stageOnlyGrewUp } from '../src/shelf3d/jukeboxMotion'
import type { Stage } from '../src/shelf3d/sceneTypes'

/**
 * 주크박스가 캔버스를 위로 넓히고 거둘 때(슬라이스 3·4 검수에서 나온 것): 장면은 캔버스의 위쪽만 늘고 준 `setStage`에서
 * 움직이던 것(도는 줄·올라오는 책·서가로 내려가며 펼쳐지는 책)을 멈춰 세우지 않는다. 그 판정의 순수 계산
 */
const BASE: Stage = { width: 1440, height: 900, bookHeight: 504, gap: 42.8, currentGap: 60, centreY: 470, rowBottom: 840, lineupLeft: -700, pixelRatio: 2 }
const raisedBy = (up: number, more: Partial<Stage> = {}): Stage => ({ ...BASE, height: BASE.height + up, centreY: BASE.centreY + up, rowBottom: BASE.rowBottom! + up, ...more })

describe('stageOnlyGrewUp: 캔버스의 위쪽만 늘거나 줄었는가', () => {
  it('처음 놓일 때는 아니다', () => {
    expect(stageOnlyGrewUp(null, BASE)).toBe(false)
  })

  it('위로 넓혔다: 높이·책의 세로 자리·잘리는 선이 같은 양만큼 늘었다', () => {
    expect(stageOnlyGrewUp(BASE, raisedBy(652))).toBe(true)
  })

  it('거뒀다: 같은 양만큼 줄었다', () => {
    expect(stageOnlyGrewUp(raisedBy(652), BASE)).toBe(true)
  })

  it('넓힌 뒤 다시 재며 생긴 1px 미만의 반올림 오차로는 움직임을 끊지 않는다(첫 회전이 건너뛰던 원인)', () => {
    // 검수의 측정: 장면 높이 1551.7 → 1552, 책의 자리는 그대로
    expect(stageOnlyGrewUp(raisedBy(651.7), raisedBy(651.7, { height: BASE.height + 652 }))).toBe(true)
    // 거둘 때: 900.3 → 900
    expect(stageOnlyGrewUp({ ...BASE, height: 900.3 }, BASE)).toBe(true)
    expect(stageOnlyGrewUp(BASE, { ...BASE, centreY: BASE.centreY + 0.3 })).toBe(true)
  })

  it('치수가 그대로면(다시 불렸을 뿐이다) 움직임을 끊지 않는다', () => {
    expect(stageOnlyGrewUp(raisedBy(652), raisedBy(652))).toBe(true)
  })

  it('책의 세로 자리가 높이와 다르게 움직였으면 아니다(창 높이가 바뀌었다)', () => {
    expect(stageOnlyGrewUp(BASE, { ...BASE, height: 1000, centreY: BASE.centreY + 50, rowBottom: BASE.rowBottom! + 100 })).toBe(false)
    expect(stageOnlyGrewUp(BASE, { ...BASE, height: 1000 })).toBe(false)
    expect(stageOnlyGrewUp(BASE, raisedBy(100, { rowBottom: BASE.rowBottom! + 40 }))).toBe(false)
  })

  it.each([
    ['폭', { width: 1280 }],
    ['책 높이', { bookHeight: 480 }],
    ['간격', { gap: 40 }],
    ['가운데 책의 간격', { currentGap: 50 }],
    ['줄의 시작 자리', { lineupLeft: -600 }],
    ['그리는 배율', { pixelRatio: 1 }],
  ] as const)('%s이(가) 바뀌었으면 아니다: 책을 새 자리에 다시 놓는다', (_name, change) => {
    expect(stageOnlyGrewUp(BASE, raisedBy(652, change))).toBe(false)
    expect(stageOnlyGrewUp(BASE, { ...BASE, ...change })).toBe(false)
  })

  it('잘리는 선이 없는 장면(rowBottom 없음)에서도 판정한다', () => {
    const bare = { ...BASE, rowBottom: undefined }
    expect(stageOnlyGrewUp(bare, { ...bare, height: bare.height + 300, centreY: bare.centreY + 300 })).toBe(true)
  })
})
