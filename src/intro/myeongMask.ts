/**
 * 웰컴의 주크박스(2026-12-07): 로고의 '명' 글자만 그 권의 색으로 칠한다. 방법은 예시(`prototype/intro-jukebox.html`의
 * `myeongMask()`)와 같다: 로고 그림에서 '명'의 획만 뽑은 마스크를 만들어 그 위에 색 면을 덮고, 밑그림에서는 '명'을 지운다.
 * 여기에는 픽셀을 나누는 순수 계산 `splitMyeong`(단위 테스트 `tests/myeongMask.test.ts`)과, 그림 요소에서 마스크를 만드는
 * `makeMyeongMask`(캔버스를 쓴다. 쓸 수 없는 환경에서는 null: 덮개 없이 원래 로고 그대로)를 둔다.
 */

/** '명'의 획으로 치는 기준: 파랑이 빨강보다 이만큼 넘게 세다(먹색 획은 r ≈ g ≈ b). 흐린 가장자리까지 든다 */
export const MYEONG_BLUE_MIN = 18
/** '명'의 원래 색을 잴 때 쓰는 픽셀: 불투명하고 파랑이 빨강보다 이만큼 넘게 센 것만(가장자리의 섞인 색은 뺀다) */
export const MYEONG_SKY_MIN = 60

export interface MyeongSplit {
  /** '명'의 획만 남긴 마스크(검정, 불투명도는 원래 그대로) */
  mask: Uint8ClampedArray
  /** '명'을 지운 밑그림: 마스크가 덮는 바로 그 픽셀을 지운다(로고가 줄어들 때 덮은 색의 둘레로 원래 색이 비치지 않는다) */
  base: Uint8ClampedArray
  /** '명'의 원래 색(하늘색) [r, g, b]. '명'이 없는 그림이면 null */
  sky: [number, number, number] | null
}

/** 로고 그림의 픽셀(RGBA)을 밑그림과 '명'의 마스크로 나눈다. 받은 픽셀은 고치지 않는다 */
export function splitMyeong(rgba: Uint8ClampedArray): MyeongSplit {
  const mask = new Uint8ClampedArray(rgba.length)
  const base = new Uint8ClampedArray(rgba)
  const sum = [0, 0, 0, 0]
  for (let i = 0; i < rgba.length; i += 4) {
    const blue = rgba[i + 2] - rgba[i]
    if (blue <= MYEONG_BLUE_MIN) continue
    mask[i + 3] = rgba[i + 3]
    base[i + 3] = 0
    if (rgba[i + 3] === 255 && blue > MYEONG_SKY_MIN) {
      sum[0] += rgba[i]
      sum[1] += rgba[i + 1]
      sum[2] += rgba[i + 2]
      sum[3] += 1
    }
  }
  const sky = sum[3] ? (sum.slice(0, 3).map((v) => Math.round(v / sum[3])) as [number, number, number]) : null
  return { mask, base, sky }
}

export interface MyeongMask {
  /** 마스크 그림의 주소(data URL) */
  mask: string
  /** '명'을 지운 밑그림의 주소(data URL) */
  base: string
  /** '명'의 원래 색(CSS 색). 책이 뽑히기 전과 웰컴을 떠난 뒤에는 이 색으로 칠한다 */
  sky: string
}

/**
 * 다 받은 로고 그림에서 마스크·밑그림·원래 색을 만든다. 캔버스를 쓸 수 없거나(jsdom) 그림에 '명'이 없으면 null:
 * 그때는 덮개를 쓰지 않고 원래 로고를 그대로 둔다
 */
export function makeMyeongMask(img: HTMLImageElement): MyeongMask | null {
  const width = img.naturalWidth
  const height = img.naturalHeight
  if (!(width > 0) || !(height > 0)) return null
  try {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return null
    context.drawImage(img, 0, 0)
    const image = context.getImageData(0, 0, width, height)
    const { mask, base, sky } = splitMyeong(image.data)
    if (!sky) return null
    const urlOf = (data: Uint8ClampedArray) => {
      image.data.set(data)
      context.putImageData(image, 0, 0)
      return canvas.toDataURL()
    }
    return { mask: urlOf(mask), base: urlOf(base), sky: `rgb(${sky.join(' ')})` }
  } catch {
    return null
  }
}
