/**
 * 제목 띠가 책 줄을 따라간다(2026-12-08 5차 편집자 요청: "빨간 선에 있는 책의 제목이 그 선 가운데 잡히게 해서 책을 당겨서
 * 옮기면 제목도 함께 따라 움직이게"). 순수 계산(px).
 *
 * - stops: 책마다 멈출 자리 = 그 책의 가운데가 빨간 선에 오는 스크롤(`fields3d/motion.ts`의 `scrollStops`. 첫 책은 0)
 * - centers: 띠의 줄(`.ftitles__track`) 안에서 그 책 제목의 가운데
 * - focus: 띠의 왼쪽 끝(= 첫 책의 왼쪽 끝)에서 빨간 선까지
 *
 * 멈출 자리 i(첫 책 다음부터)에서는 제목 i의 가운데가 빨간 선에 오게 띠를 민다. 스크롤 0에서는 밀지 않는다(첫 제목이 띠의
 * 시작: 첫 책의 가운데는 빨간 선보다 왼쪽에 있다). 그 사이는 곧게 잇는다: 끄는 만큼 제목이 함께 움직인다.
 * 처음보다 앞(끝의 저항)·끝보다 뒤에서는 끝의 값에 머문다.
 */
export function bandShift(pos: number, stops: readonly number[], centers: readonly number[], focus: number) {
  const n = Math.min(stops.length, centers.length)
  if (n < 2) return 0
  const shiftAt = (i: number) => (i === 0 ? 0 : centers[i] - focus)
  if (pos <= stops[0]) return shiftAt(0)
  for (let i = 1; i < n; i++) {
    // 지나갔거나, 이 자리와 같은 멈출 자리가 뒤에 또 있으면(뒤의 책을 쓴다) 넘어간다
    if (pos > stops[i] || (i + 1 < n && stops[i + 1] <= pos)) continue
    const span = stops[i] - stops[i - 1]
    if (span <= 0) return shiftAt(i)
    const t = (pos - stops[i - 1]) / span
    return shiftAt(i - 1) + (shiftAt(i) - shiftAt(i - 1)) * t
  }
  // 끝보다 뒤: 같은 멈출 자리가 겹쳐 있으면 뒤의 책
  return shiftAt(n - 1)
}

/** 멈출 자리가 지금 자리에서 가장 가까운 책(같으면 앞의 책): 빨간 선에 가장 가까운 책이다 */
export function nearestStop(pos: number, stops: readonly number[]) {
  let best = 0
  stops.forEach((stop, i) => {
    if (Math.abs(stop - pos) < Math.abs(stops[best] - pos)) best = i
  })
  return best
}
