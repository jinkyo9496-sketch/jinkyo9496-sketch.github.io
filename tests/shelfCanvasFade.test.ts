import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/** 서가 캔버스가 잘리는 아래 선: 칼로 자른 듯 끊기지 않고 옅어지며 사라진다(2026-11-27 편집자 제안) */
describe('서가 캔버스의 아래 끝이 옅어진다 (index.css)', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8').replace(/\r/g, '')
  const rule = (selector: string) => css.slice(css.indexOf(`\n${selector} {`)).split('}')[0]

  it('아래 선에서부터 --row-fade 폭만큼 투명도 마스크로 옅어진다(색을 칠하지 않는다)', () => {
    const canvas = rule('.shelf-canvas')
    for (const prop of ['-webkit-mask-image', 'mask-image']) {
      expect(canvas).toContain(
        `${prop}: linear-gradient(to top, transparent var(--mask-cut), black calc(var(--mask-cut) + var(--row-fade, 0px)));`,
      )
    }
    expect(canvas).toContain('--mask-cut: var(--row-bottom, 0px);')
    // 자르는 것은 그대로다: 마스크는 그 선 위쪽만 옅게 한다
    expect(canvas).toContain('clip-path: inset(var(--row-top, 0px) 0 var(--row-bottom, 0px) 0);')
  })

  it('마스크가 시작하는 자리는 길이로 등록한 값이라 자르기와 같은 때에(2300ms 뒤) 돌아온다', () => {
    const registered = css.slice(css.indexOf('@property --mask-cut')).split('}')[0]
    expect(registered).toContain("syntax: '<length>'")
    expect(registered).toContain('inherits: false')
    const canvas = rule('.shelf-canvas')
    expect(canvas).toMatch(/transition:\s*clip-path 0s linear 2300ms,\s*--mask-cut 0s linear 2300ms;/)
  })

  it('책 페이지에서는 마스크도 바로 걷힌다(책이 서가 칸 밖에 떠 있다)', () => {
    const book = rule(".app[data-view='book'] .shelf-canvas")
    expect(book).toContain('clip-path: inset(0);')
    expect(book).toContain('--mask-cut: -100vh;')
    expect(book).toContain('transition-delay: 0s;')
  })
})
