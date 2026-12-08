import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * 따로 받는 서체(아스타 산스·고운 돋움)의 선언은 한곳(`src/app/fonts.css`)에만 둔다(2026-12-07: 웰컴의 주크박스의 문장도
 * 고운 돋움을 쓰게 되어 저자 화면의 `authors.css`에서 옮겼다). 쓰는 화면이 그 파일을 불러온다
 */
const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8').replace(/\r/g, '')
const fonts = read('src/app/fonts.css')
const faces = (css: string) => css.match(/@font-face\s*\{[^}]*\}/g) ?? []

describe('서체 선언 (app/fonts.css)', () => {
  it('아스타 산스와 고운 돋움을 한 번씩 선언한다: Regular(400) 한 굵기, public/fonts의 woff2', () => {
    const all = faces(fonts)
    expect(all).toHaveLength(2)
    const asta = all.find((face) => face.includes("font-family: 'Asta Sans'"))!
    const gowun = all.find((face) => face.includes("font-family: 'Gowun Dodum'"))!
    expect(asta).toContain("url('/fonts/AstaSans-Regular.woff2') format('woff2')")
    expect(gowun).toContain("url('/fonts/GowunDodum-Regular.woff2') format('woff2')")
    for (const face of [asta, gowun]) {
      expect(face).toContain('font-weight: 400;')
      expect(face).toContain('font-style: normal;')
      expect(face).toContain('font-display: swap;')
    }
  })

  it('다른 스타일 파일에는 선언이 없다(중복 선언 금지)', () => {
    for (const path of ['src/authors/authors.css', 'src/intro/intro.css', 'src/index.css']) {
      expect(faces(read(path)), path).toHaveLength(0)
    }
  })

  it('그 서체를 쓰는 두 화면(저자 화면, 웰컴)이 선언을 불러온다', () => {
    expect(read('src/authors/Authors.tsx')).toContain("import '../app/fonts.css'")
    expect(read('src/intro/Intro.tsx')).toContain("import '../app/fonts.css'")
  })

  it('저자 화면은 전처럼 두 서체를 쓴다', () => {
    const authors = read('src/authors/authors.css')
    expect(authors).toMatch(/\.authors__credit \{[^}]*font-family:\s*'Asta Sans'/)
    expect(authors).toMatch(/\.authors__quote \{[^}]*font-family:\s*'Gowun Dodum'/)
  })

  it('서체 파일이 있다', () => {
    expect(readFileSync(resolve(process.cwd(), 'public/fonts/GowunDodum-Regular.woff2')).length).toBeGreaterThan(1000)
    expect(readFileSync(resolve(process.cwd(), 'public/fonts/AstaSans-Regular.woff2')).length).toBeGreaterThan(1000)
  })
})
