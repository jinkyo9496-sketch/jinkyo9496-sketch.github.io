import { describe, expect, it } from 'vitest'
import { MYEONG_BLUE_MIN, splitMyeong } from '../src/intro/myeongMask'
import { movedLogoBox } from '../src/intro/logoFlight'

/** 로고 그림에서 '명'의 획만 뽑기(예시 `prototype/intro-jukebox.html`의 `myeongMask()`): 파랑 − 빨강 > 18인 픽셀 */

/** 픽셀 넷: 먹색 획 / 하늘색 '명'(불투명) / '명'의 흐린 가장자리(반투명) / 빈 곳 */
const INK = [17, 17, 17, 255]
const SKY = [40, 150, 230, 255]
const EDGE = [60, 140, 200, 90]
const NONE = [0, 0, 0, 0]
const pixels = new Uint8ClampedArray([...INK, ...SKY, ...EDGE, ...NONE])
const at = (data: Uint8ClampedArray, i: number) => Array.from(data.slice(i * 4, i * 4 + 4))

describe('splitMyeong: 로고 그림을 밑그림과 명의 마스크로 나눈다', () => {
  const { mask, base, sky } = splitMyeong(pixels)

  it('기준은 예시와 같다: 파랑이 빨강보다 18 넘게 센 픽셀이 명이다', () => {
    expect(MYEONG_BLUE_MIN).toBe(18)
    const edge = splitMyeong(new Uint8ClampedArray([100, 100, 118, 255, 100, 100, 119, 255]))
    expect(edge.mask[3]).toBe(0)
    expect(edge.mask[7]).toBe(255)
  })

  it('마스크에는 명의 획만 남는다: 흐린 가장자리까지 원래의 불투명도로(둘레에 하늘색 테가 비치지 않게)', () => {
    expect(at(mask, 0)[3]).toBe(0)
    expect(at(mask, 1)).toEqual([0, 0, 0, 255])
    expect(at(mask, 2)).toEqual([0, 0, 0, 90])
    expect(at(mask, 3)[3]).toBe(0)
  })

  it('밑그림에서는 마스크가 덮는 바로 그 픽셀을 지운다(먹색 획은 그대로)', () => {
    expect(at(base, 0)).toEqual(INK)
    expect(at(base, 1)[3]).toBe(0)
    expect(at(base, 2)[3]).toBe(0)
    for (let i = 0; i < 4; i++) expect(at(base, i)[3] === 0 || at(mask, i)[3] === 0).toBe(true)
  })

  it('명의 원래 색(하늘색)을 재 둔다: 불투명하고 뚜렷이 파란 픽셀의 평균. 첫 책 전까지 이 색으로 칠한다', () => {
    expect(sky).toEqual([40, 150, 230])
    const two = splitMyeong(new Uint8ClampedArray([40, 150, 230, 255, 50, 160, 240, 255]))
    expect(two.sky).toEqual([45, 155, 235])
  })

  it('명이 없는 그림이면 색이 없다(덮개를 쓰지 않는다)', () => {
    expect(splitMyeong(new Uint8ClampedArray([...INK, ...NONE])).sky).toBeNull()
  })

  it('받은 픽셀은 고치지 않는다', () => {
    expect(at(pixels, 1)).toEqual(SKY)
  })
})

describe('movedLogoBox: 옮기고 줄인 로고 묶음 안에서 큰 로고가 실제로 보이는 자리', () => {
  const lockup = { left: 444, top: 300, width: 552 }
  it('묶음의 왼쪽 위를 기준으로 줄이고 옮긴다: 로고는 묶음의 왼쪽 위에 있어 그 자리가 곧 옮긴 자리다', () => {
    expect(movedLogoBox({ left: 444, top: 300, width: 552 }, lockup, { x: 43.2, y: 40.5, scale: 0.62 })).toEqual({
      left: 43.2,
      top: 40.5,
      width: 552 * 0.62,
    })
  })
  it('묶음 안에서 떨어져 있는 것은 그 거리도 함께 줄어든다', () => {
    const box = movedLogoBox({ left: 544, top: 350, width: 100 }, lockup, { x: 44, y: 40, scale: 0.5 })
    expect(box).toEqual({ left: 44 + 50, top: 40 + 25, width: 50 })
  })
  it('옮기지 않았으면 그대로다', () => {
    const big = { left: 444, top: 300, width: 552 }
    expect(movedLogoBox(big, lockup, null)).toBe(big)
  })
})
