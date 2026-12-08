import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fields } from '../src/data/fields'
import { FieldCovers } from '../src/fields/FieldCovers'

/**
 * 분류 보기의 끝(과학)에서 내려간 저자 화면(data-via="fields")의 모습: 2026-12-08 3차 검수 지적의 수정.
 * 평면 표지(WebGL 없음·폭 900px 미만)도 3D 책처럼 표지의 아래쪽이 헤더 아래에 남아야 하고, 제목 띠는 다이얼처럼 옅어지며 걷힌다.
 */
const css = readFileSync(resolve(__dirname, '../src/fields/fields.css'), 'utf8')

describe('평면 표지: 표지의 아랫선을 서가 책의 아랫선으로 내린다', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  const rect = (top: number, height: number) => ({ top, height, bottom: top + height, left: 0, right: 100, width: 100, x: 0, y: top, toJSON: () => ({}) }) as DOMRect

  it('서가 칸의 책 아랫선(가운데 + 책 높이의 반 − lift)과 첫 표지의 아랫선의 차이를 --fcovers-drop으로 넣는다', () => {
    // 서가 칸: 위 100, 높이 600 → 가운데 400. 책 높이 400, lift 20 → 책 아랫선 = 400 + 200 − 20 = 580
    const shelfScreen = document.createElement('div')
    shelfScreen.className = 'screen--shelf'
    const shelf = document.createElement('div')
    shelf.className = 'shelf'
    shelf.style.setProperty('--book-h', '400px')
    shelf.style.setProperty('--lift', '20px')
    shelfScreen.appendChild(shelf)
    document.body.appendChild(shelfScreen)
    vi.spyOn(shelf, 'getBoundingClientRect').mockReturnValue(rect(100, 600))
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this === shelf) return rect(100, 600)
      // 첫 표지: 위 300, 높이 200 → 아랫선 500
      if (this.classList.contains('fcovers__cover')) return rect(300, 200)
      return rect(0, 0)
    })
    const { container } = render(<FieldCovers field={fields[0]} />)
    const list = container.querySelector<HTMLElement>('.fcovers')!
    expect(list.style.getPropertyValue('--fcovers-drop')).toBe('80px')
  })

  it('서가 칸을 잴 수 없으면 넣지 않는다', () => {
    const { container } = render(<FieldCovers field={fields[0]} />)
    expect(container.querySelector<HTMLElement>('.fcovers')!.style.getPropertyValue('--fcovers-drop')).toBe('')
  })

  it('저자 화면에서는 표지를 그만큼 내리고, 글과 가로 스크롤바는 감춘다', () => {
    expect(css).toMatch(/\.screens\[data-via='fields'\] \.fields \.fcovers \{[^}]*translate:\s*0 var\(--fcovers-drop, 0px\)[^}]*overflow-x:\s*hidden/)
    expect(css).toMatch(/\.screens\[data-via='fields'\] \.fields :is\(\.fcovers__no, \.fcovers__title, \.fcovers__author\) \{\s*opacity:\s*0/)
  })
})

describe('제목 띠는 감싸는 자리(.fields__band)에서 걷히고 나타난다', () => {
  it('내려갈 때 240ms로 옅어진다(띠는 숨기는 규칙에서 빼고 감싼 자리가 옅어진다)', () => {
    expect(css).toMatch(/\.screens\[data-via='fields'\] \.fields \.fields__band \{\s*opacity:\s*0;\s*transition:\s*opacity 240ms linear/)
    expect(css).toMatch(/\.screens\[data-via='fields'\] \.fields \.ftitles \{\s*opacity:\s*1/)
  })

  it('돌아오면 300ms 뒤 360ms로 나타난다', () => {
    expect(css).toMatch(
      /\.screens\[data-screen='fields'\]:is\(\[data-from='authors'\], \[data-from='about'\]\) \.fields :is\(\.fdial, \.fields__band, \.fields__foot, \.fbooks3d__prev, \.fbooks3d__next\) \{\s*animation:\s*fields-appear 360ms linear 300ms both/,
    )
  })
})

describe('이미 내려 둔 동안 다시 재기', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })
  const rect = (top: number, height: number) => ({ top, height, bottom: top + height, left: 0, right: 100, width: 100, x: 0, y: top, toJSON: () => ({}) }) as DOMRect

  it('저자 화면에서 창 크기가 바뀌면 지금 내려 둔 양을 빼고 다시 잰다', () => {
    const shelfScreen = document.createElement('div')
    shelfScreen.className = 'screen--shelf'
    const shelf = document.createElement('div')
    shelf.className = 'shelf'
    shelf.style.setProperty('--book-h', '400px')
    shelf.style.setProperty('--lift', '20px')
    shelfScreen.appendChild(shelf)
    document.body.appendChild(shelfScreen)
    // 첫 표지는 이미 80px 내려가 아랫선이 580에 있다(내리기 전에는 500)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this === shelf) return rect(100, 600)
      if (this.classList.contains('fcovers__cover')) return rect(380, 200)
      return rect(0, 0)
    })
    const real = window.getComputedStyle
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      const style = real(el, pseudo)
      if (!(el instanceof HTMLElement) || !el.classList.contains('fcovers')) return style
      return new Proxy(style, { get: (t, k) => (k === 'translate' ? '0px 80px' : Reflect.get(t, k)) })
    })
    const { container } = render(<FieldCovers field={fields[0]} />)
    expect(container.querySelector<HTMLElement>('.fcovers')!.style.getPropertyValue('--fcovers-drop')).toBe('80px')
  })
})
