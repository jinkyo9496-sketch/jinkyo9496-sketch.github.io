import { describe, expect, it } from 'vitest'
import { THUMB_TONE, thumbSampleBox, toneOfPixels } from '../src/intro/thumbTone'

/** 주크박스 영상 썸네일의 재생 표시 색(2026-12-08 편집자 요청): 어두운 그림에는 흰 ▶, 밝은 그림에는 어두운 ▶ */

const fill = (rgb: [number, number, number], count = 16) => {
  const data = new Uint8ClampedArray(count * 4)
  for (let i = 0; i < count; i++) data.set([...rgb, 255], i * 4)
  return data
}

describe('toneOfPixels: 재생 표시가 놓일 자리의 밝기', () => {
  it('어두운 그림이면 dark(흰 ▶), 밝은 그림이면 light(어두운 ▶)', () => {
    expect(toneOfPixels(fill([20, 20, 24]))).toBe('dark')
    expect(toneOfPixels(fill([235, 232, 228]))).toBe('light')
  })

  it('가운데 회색은 먹과 흰색 가운데 대비가 큰 쪽으로 고른다', () => {
    // #777777: 흰색 대비(약 4.4)가 먹 대비(약 4.2)보다 조금 크다 → 흰 ▶
    expect(toneOfPixels(fill([0x77, 0x77, 0x77]))).toBe('dark')
    // #999999: 먹 대비가 더 크다 → 어두운 ▶
    expect(toneOfPixels(fill([0x99, 0x99, 0x99]))).toBe('light')
  })

  it('픽셀의 평균으로 본다(반은 검고 반은 흰 그림은 평균 회색)', () => {
    const half = new Uint8ClampedArray([...fill([0, 0, 0], 8), ...fill([255, 255, 255], 8)])
    expect(['dark', 'light']).toContain(toneOfPixels(half))
    expect(toneOfPixels(new Uint8ClampedArray([...fill([0, 0, 0], 15), ...fill([255, 255, 255], 1)]))).toBe('dark')
  })

  it('픽셀이 없으면 고르지 않는다(null)', () => {
    expect(toneOfPixels(new Uint8ClampedArray(0))).toBeNull()
  })
})

describe('thumbSampleBox: 그림에서 볼 자리', () => {
  it('4:3 그림(640×480)은 16:9 상자에 맞춰 위아래가 잘리므로, 보이는 띠의 가운데에서 본다', () => {
    const box = thumbSampleBox(640, 480)
    const visibleH = 640 * (9 / 16)
    expect(box.sw).toBeCloseTo(640 * THUMB_TONE.share, 5)
    expect(box.sh).toBeCloseTo(visibleH * THUMB_TONE.share, 5)
    expect(box.sx + box.sw / 2).toBeCloseTo(320, 5)
    expect(box.sy + box.sh / 2).toBeCloseTo(240, 5)
  })

  it('16:9보다 넓은 그림은 좌우가 잘린다', () => {
    const box = thumbSampleBox(2000, 900)
    const visibleW = 900 * (16 / 9)
    expect(box.sw).toBeCloseTo(visibleW * THUMB_TONE.share, 5)
    expect(box.sh).toBeCloseTo(900 * THUMB_TONE.share, 5)
    expect(box.sx + box.sw / 2).toBeCloseTo(1000, 5)
  })
})
