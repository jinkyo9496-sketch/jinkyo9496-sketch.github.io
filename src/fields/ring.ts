/**
 * 세로 다이얼(평면)의 순수 계산. 2026-12-08 편집자 요청으로 다이얼은 고리가 아니다: 철학에서 시작해 과학에서 끝난다
 * (그 전의 고리 계산 `ringAway`·`ringTurn`·`dialSlot`은 없앴다). 단위 테스트 `tests/fieldsEnds.test.ts`.
 */

/** 가리키는 학문에서 떨어진 칸 수(고리로 이어 세지 않는다: 철학에서 과학은 열 칸) */
export function dialAway(index: number, current: number) {
  return Math.abs(index - current)
}
