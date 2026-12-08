import type { BookSlot } from '../shelf/layout'

/**
 * 서가 왼쪽의 `분류로 보기`(2026-12-08 편집자 요청): 책의 세로 가운데 높이, 화면 왼쪽 여백에 큰 글자로 놓인다.
 * 권이 넘어가 1권 쪽의 책이 왼쪽에 쌓이면 글자가 책 밑에 깔려 점점 덮이고, 완전히 덮이면 왼쪽 아래의 `분류로 보기`가
 * 대신 나온다(같은 날 편집자 "바로 사라지지 말고, 글자가 책에 덮혀 점점 사라지다가 완전히 보이지 않게 되었을 때").
 * 언제 바뀌는지는 권수로 정하지 않고 글자의 자리와 책의 자리로 잰다(글자 크기·화면 폭이 바뀌어도 맞는다).
 */
interface CoverInput {
  /** 지금 권의 서가 배치(뷰포트 가운데가 0. `computeShelfLayout`) */
  slots: readonly BookSlot[]
  viewportWidth: number
  /** 글의 왼쪽 끝(화면 왼쪽에서 px) */
  labelLeft: number
  /** 글자 버튼의 오른쪽 끝(화면 왼쪽에서 px) */
  labelRight: number
}

export interface SideCover {
  /** 글자가 조금이라도 보이는가: 맨 왼쪽 책(1권)의 왼쪽 끝이 글의 왼쪽 끝보다 오른쪽에 있다 */
  fits: boolean
  /** 글자 오른쪽에서 책에 덮인 폭(px). 누름은 덮이지 않은 부분만 받는다 */
  cover: number
}

export function sideToggleCover({ slots, viewportWidth, labelLeft, labelRight }: CoverInput): SideCover {
  const width = labelRight - labelLeft
  if (slots.length === 0 || viewportWidth <= 0 || width <= 0) return { fits: false, cover: 0 }
  const first = slots[0]
  const leftEdge = viewportWidth / 2 + first.x - first.faceWidth / 2
  if (leftEdge <= labelLeft) return { fits: false, cover: width }
  return { fits: true, cover: Math.max(0, labelRight - leftEdge) }
}

interface CenterInput {
  /** 1권일 때의 서가 배치(글자의 자리는 권을 넘겨도 움직이지 않는다) */
  firstSlots: readonly BookSlot[]
  viewportWidth: number
  /** 화면 왼쪽 여백(--page-pad, px) */
  pagePad: number
  /** 글의 폭(px. 버튼의 안쪽 여백은 빼고) */
  labelWidth: number
}

/**
 * 글자의 가운데 자리(화면 왼쪽에서 px. 2026-12-08 편집자 "이 '분류로 보기'가 파란 선 한 가운데 있으면"):
 * 1권일 때 비어 있는 왼쪽 여백(화면 여백 ~ 1권의 왼쪽 끝)의 한가운데. 여백이 글자보다 좁으면 글의 왼쪽 끝이 화면 여백에 닿는
 * 자리에서 멈춘다(그보다 왼쪽으로 나가지 않는다).
 */
export function sideToggleCenter({ firstSlots, viewportWidth, pagePad, labelWidth }: CenterInput): number {
  const leftmost = pagePad + labelWidth / 2
  if (firstSlots.length === 0 || viewportWidth <= 0) return leftmost
  const first = firstSlots[0]
  const leftEdge = viewportWidth / 2 + first.x - first.faceWidth / 2
  return Math.max(leftmost, (pagePad + leftEdge) / 2)
}
