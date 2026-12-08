import { describe, expect, it } from 'vitest'
import { bandShift } from '../src/fields/bandFollow'

/**
 * 제목 띠가 책 줄을 따라간다(2026-12-08 5차 편집자 요청): 빨간 선에 있는 책의 제목이 그 선의 가운데에 오고,
 * 책을 끌면 제목도 함께 움직인다. 멈출 자리(stops)마다 그 책의 제목 가운데(centers)가 빨간 선(focus)에 오고, 그 사이는 잇는다.
 * 처음(스크롤 0)은 첫 제목이 띠의 왼쪽 끝에서 시작한다(밀지 않는다).
 */
describe('bandShift: 제목 띠를 왼쪽으로 미는 양(px)', () => {
  const stops = [0, 200, 400, 600]
  const centers = [150, 500, 900, 1200]
  const focus = 300

  it('스크롤 0이면 밀지 않는다(첫 제목이 띠의 시작)', () => {
    expect(bandShift(0, stops, centers, focus)).toBe(0)
  })

  it('멈출 자리에서는 그 책의 제목 가운데가 빨간 선에 온다', () => {
    expect(bandShift(200, stops, centers, focus)).toBe(500 - 300)
    expect(bandShift(400, stops, centers, focus)).toBe(900 - 300)
    expect(bandShift(600, stops, centers, focus)).toBe(1200 - 300)
  })

  it('그 사이에서는 끈 만큼 이어서 움직인다', () => {
    expect(bandShift(100, stops, centers, focus)).toBeCloseTo((0 + 200) / 2, 9)
    expect(bandShift(500, stops, centers, focus)).toBeCloseTo((600 + 900) / 2, 9)
  })

  it('처음보다 앞(끝의 저항으로 넘어간 곳)이나 끝보다 뒤에서는 끝의 값에 머문다', () => {
    expect(bandShift(-40, stops, centers, focus)).toBe(0)
    expect(bandShift(700, stops, centers, focus)).toBe(900)
  })

  it('멈출 자리가 겹치면(같은 값) 뒤의 책을 쓴다. 책이 한 권이거나 모르면 0', () => {
    expect(bandShift(200, [0, 200, 200], [150, 500, 800], focus)).toBe(500)
    expect(bandShift(50, [0], [150], focus)).toBe(0)
    expect(bandShift(50, [], [], focus)).toBe(0)
  })
})
