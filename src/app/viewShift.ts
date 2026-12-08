import { useEffect, useState } from 'react'
import type { Screen } from './screen'

/**
 * 서가 화면의 보기 둘(서가로 보기 ↔ 분류로 보기. 2026-12-08 편집자 요청)을 버튼으로 바꿀 때의 전환.
 * 편집자가 고른 것은 "꽂히고 서랍에서 나오기"다:
 * - `leave`(서가 → 분류): 가운데 책이 책등으로 꽂히고(`tuckMs`) 서가의 줄이 오른쪽으로 빠져나간다(`outMs`).
 *   줄이 다 빠질 무렵 왼쪽에 다이얼이 들어서고(`inMs`), 그것이 끝나면 단계가 닫히며 그 학문의 책이 다이얼 쪽 서랍에서
 *   나와 앞표지로 펼쳐진다(`fields3d`의 등장). 단계의 길이(`viewShiftMs('leave')`)는 다이얼의 등장이 끝날 때까지다.
 * - `enter`(분류 → 서가. 2026-12-08 편집자 요청으로 다시 잡았다): 펼쳐진 책이 학문을 바꿀 때처럼 왼쪽으로 모여 서랍으로
 *   들어가고 다이얼도 왼쪽으로 밀려난다(`gatherMs`). 그 무렵(`backAtMs`)부터 서가의 줄이 책등인 채 오른쪽에서 들어오고(`backMs`),
 *   단계가 닫히면 가운데 책이 앞표지로 펼쳐진다. 서가의 책이 아래에서 올라오는 등장은 돌지 않는다.
 * 책 페이지를 열고 닫는 것(책이 날아간다)과 다른 화면에서 전체 메뉴로 오가는 것은 이 전환을 거치지 않는다.
 * 여기에는 박자와 단계의 순수 계산, 그리고 단계를 시간에 따라 넘기는 훅을 둔다(테스트 `tests/viewSwitch.test.ts`).
 */
export const VIEW_SHIFT = {
  /** 가운데 책이 꽂히는 것을 보인 뒤 줄이 빠지기 시작한다(꽂히는 시간 `LINEUP.tuckMs` 520ms의 대부분) */
  tuckMs: 380,
  /** 서가의 줄이 오른쪽으로 빠져나가는 시간(2026-12-08 편집자 "너무 빨라요. 좀 더 천천히": 520 → 880) */
  outMs: 880,
  /** 다이얼·제목 띠·버튼이 들어서는 시간(줄이 다 빠지기 `overlapMs` 전부터) */
  inMs: 360,
  /** 줄이 다 빠지기 이만큼 전에 다이얼이 들어서기 시작한다 */
  overlapMs: 160,
  /** 등장이 끝난 뒤 단계를 닫기까지의 여유: 등장이 도중에 끊기지 않게(두 프레임 넘게) */
  restMs: 40,
  /** 돌아갈 때 제목 띠와 `서가로 보기`가 걷히는 시간 */
  fadeMs: 220,
  /**
   * 돌아갈 때 펼쳐진 책이 왼쪽으로 모여 서랍으로 들어가는 시간: 학문을 바꿀 때와 같다(`fields3d/motion.ts`의 `FIELDS_TIMING.exitMs`.
   * 테스트가 둘을 견준다). 다이얼도 이 시간에 왼쪽으로 밀려나며 옅어진다
   */
  gatherMs: 450,
  /** 돌아갈 때 서가의 줄이 오른쪽에서 들어오기 시작하는 때: 책이 다 모이기 조금 전 */
  backAtMs: 300,
  /** 서가의 줄이 오른쪽에서 들어오는 시간: 빠질 때와 같다 */
  backMs: 880,
} as const

export type ViewShift = 'leave' | 'enter' | null

interface Seen {
  screen: Screen
  /** 책 페이지가 열려 있는가 */
  book: boolean
}

/** 화면이 바뀐 뒤의 전환 단계(없으면 null) */
export function shiftAfter(prev: Seen, next: Seen): ViewShift {
  if (prev.book || next.book) return null
  if (prev.screen === 'shelf' && next.screen === 'fields') return 'leave'
  if (prev.screen === 'fields' && next.screen === 'shelf') return 'enter'
  return null
}

/** 그 단계가 도는 시간(ms) */
export const viewShiftMs = (shift: ViewShift) =>
  shift === 'leave'
    ? VIEW_SHIFT.tuckMs + VIEW_SHIFT.outMs - VIEW_SHIFT.overlapMs + VIEW_SHIFT.inMs + VIEW_SHIFT.restMs
    : shift === 'enter'
      ? VIEW_SHIFT.backAtMs + VIEW_SHIFT.backMs + VIEW_SHIFT.restMs
      : 0

/** CSS에 넘기는 박자(`index.css`·`fields.css`가 쓴다) */
export const VIEW_SHIFT_STYLE = {
  '--shift-tuck': `${VIEW_SHIFT.tuckMs}ms`,
  '--shift-out': `${VIEW_SHIFT.outMs}ms`,
  '--shift-in': `${VIEW_SHIFT.inMs}ms`,
  '--shift-overlap': `${VIEW_SHIFT.overlapMs}ms`,
  '--shift-fade': `${VIEW_SHIFT.fadeMs}ms`,
  '--shift-gather': `${VIEW_SHIFT.gatherMs}ms`,
  '--shift-back': `${VIEW_SHIFT.backMs}ms`,
  '--shift-back-at': `${VIEW_SHIFT.backAtMs}ms`,
} as const

/**
 * 그 단계를 시간에 따라 넘긴다(App이 쓴다). 화면이 바뀐 바로 그 그리기에서 단계도 바뀐다(`useLineup`과 같은 방식):
 * 한 프레임이라도 전환 없는 모습이 끼지 않는다. 도는 동안 다른 곳으로 가면 거둔다
 */
export function useViewShift(screen: Screen, book: boolean): ViewShift {
  const [seen, setSeen] = useState<Seen & { shift: ViewShift }>({ screen, book, shift: null })
  let now = seen
  if (seen.screen !== screen || seen.book !== book) {
    now = { screen, book, shift: shiftAfter(seen, { screen, book }) }
    setSeen(now)
  }
  const shift = now.shift
  useEffect(() => {
    if (!shift) return
    const id = setTimeout(() => setSeen((s) => (s.shift === shift ? { ...s, shift: null } : s)), viewShiftMs(shift))
    return () => clearTimeout(id)
  }, [shift])
  return shift
}
