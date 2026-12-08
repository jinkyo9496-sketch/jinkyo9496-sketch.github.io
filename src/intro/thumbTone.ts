import { rgbToHex, textOn } from '../data/colorMath'

/**
 * 주크박스 영상 썸네일의 재생 표시 색(2026-12-08 편집자 요청): 평소에는 재생 표시가 없고, 포인터를 올리거나 키보드 포커스가
 * 오면 가운데에 ▶이 나타난다. 그림이 어두우면 흰 ▶, 밝으면 어두운 ▶. 밝기는 ▶이 놓일 자리(그림의 가운데)의 평균 색으로 본다.
 */

/** 어느 쪽인가: dark = 어두운 그림(흰 ▶), light = 밝은 그림(어두운 ▶) */
export type ThumbTone = 'dark' | 'light'

export const THUMB_TONE = {
  /** 썸네일이 보이는 상자의 비율(16:9: `object-fit: cover`로 잘린다) */
  aspect: 16 / 9,
  /** 보이는 자리의 가운데에서 볼 몫(가로·세로 각각) */
  share: 0.24,
  /** 줄여 그려 볼 크기(px) */
  sampleW: 24,
  sampleH: 14,
} as const

/** 그림(가로 w, 세로 h)에서 볼 자리: 16:9 상자에 맞춰 잘리고 남은 띠의 가운데 */
export function thumbSampleBox(w: number, h: number) {
  const visibleW = w / h > THUMB_TONE.aspect ? h * THUMB_TONE.aspect : w
  const visibleH = w / h > THUMB_TONE.aspect ? h : w / THUMB_TONE.aspect
  const sw = visibleW * THUMB_TONE.share
  const sh = visibleH * THUMB_TONE.share
  return { sx: (w - sw) / 2, sy: (h - sh) / 2, sw, sh }
}

/** 픽셀(RGBA)의 평균 색 위에서 흰색과 먹 가운데 대비가 큰 쪽을 고른다. 흰색이면 dark(어두운 그림) */
export function toneOfPixels(data: Uint8ClampedArray): ThumbTone | null {
  const count = Math.floor(data.length / 4)
  if (count === 0) return null
  const sum = [0, 0, 0]
  for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) sum[c] += data[i * 4 + c]
  return textOn(rgbToHex(sum.map((v) => Math.round(v / count)))).text === 'paper' ? 'dark' : 'light'
}

/** 받은 썸네일 그림에서 고른다. 그림을 읽을 수 없으면(캔버스가 없다, 다른 출처라 막혔다) null */
export function thumbToneOf(img: HTMLImageElement): ThumbTone | null {
  try {
    const { naturalWidth: w, naturalHeight: h } = img
    if (!w || !h) return null
    const canvas = document.createElement('canvas')
    canvas.width = THUMB_TONE.sampleW
    canvas.height = THUMB_TONE.sampleH
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    const { sx, sy, sw, sh } = thumbSampleBox(w, h)
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
    return toneOfPixels(ctx.getImageData(0, 0, canvas.width, canvas.height).data)
  } catch {
    return null
  }
}
