import { readFileSync, existsSync } from 'node:fs'
import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { GRAIN_CHOICES, GRAIN_DEFAULT, GRAIN_ON, grainFromQuery } from '../src/data/grain'

beforeEach(() => {
  vi.spyOn(console, 'info').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
})

/**
 * 종이 질감(2026-12-04 편집자 요청 "배경에 전부 약간의 질감 … 종이는 약간 헤어리한 느낌이 있잖아요. 페이지 내 주요 색감에
 * 질감을 넣은 버전을 저에게 먼저 보여주세요". 같은 날 고운 결 fine으로 사이트에 반영): 바탕을 칠하는 면(종이색·책 페이지의 대표색. 책 페이지의 글 칸은 뺀다)에 따로 보이는 것 없이 은은한
 * 종이의 결을 얹는다. 책·사진·글자 위에는 얹지 않는다. 다른 결(soft)은 개발 서버의 주소(`?grain=soft`)로만 본다.
 */
describe('grainFromQuery: 종이 질감을 얹는가', () => {
  // 2026-12-04 편집자: "(`?grain=fine`) 느낌 너무 좋아요" → "그냥 웹사이트에 반영해달라구": 고운 결 fine을 켰다
  it('is on with the fine grain, and the built site does not listen to the address', () => {
    expect(GRAIN_ON).toBe(true)
    expect(GRAIN_DEFAULT).toBe('fine')
    expect(grainFromQuery('')).toBe('fine')
    expect(grainFromQuery('?grain=soft')).toBe('fine')
    expect(grainFromQuery('?grain=soft', false)).toBe('fine')
  })

  it('offers two kinds of grain', () => {
    expect([...GRAIN_CHOICES]).toEqual(['soft', 'fine'])
  })

  it.each(GRAIN_CHOICES)('shows %s on the dev server when the address asks', (choice) => {
    expect(grainFromQuery(`?grain=${choice}`, true)).toBe(choice)
  })

  it('keeps the chosen grain for anything else, even on the dev server', () => {
    expect(grainFromQuery('', true)).toBe('fine')
    expect(grainFromQuery('?grain=', true)).toBe('fine')
    expect(grainFromQuery('?grain=rough', true)).toBe('fine')
  })
})

describe('App: 종이 질감', () => {
  const app = () => document.querySelector<HTMLElement>('.app')!

  it('lays the fine grain by default', () => {
    render(<App renderer="css" initial={{ screen: 'shelf', index: 4 }} />)
    expect(app().getAttribute('data-grain')).toBe('fine')
  })

  it('adds nothing when the grain is taken off', () => {
    render(<App renderer="css" initial={{ screen: 'shelf', index: 4 }} grain={null} />)
    expect(app().hasAttribute('data-grain')).toBe(false)
  })

  it.each(GRAIN_CHOICES)('marks the app with the %s grain', (choice) => {
    render(<App renderer="css" initial={{ screen: 'shelf', index: 4 }} grain={choice} />)
    expect(app().getAttribute('data-grain')).toBe(choice)
  })
})

describe('질감의 규칙(grain.css)', () => {
  const css = readFileSync('src/app/grain.css', 'utf8').replace(/\r/g, '')
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const selectors = [...bare.matchAll(/([^{}]+)\{[^{}]*\}/g)].flatMap(([, s]) => s.split(',').map((x) => x.trim()))

  it('touches nothing unless the grain is on: every rule starts from .app[data-grain', () => {
    expect(selectors.length).toBeGreaterThan(0)
    for (const selector of selectors) expect(selector.startsWith('.app[data-grain')).toBe(true)
  })

  it('keeps colours out of the rules (the texture is a picture, not a colour)', () => {
    expect(bare).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(bare).not.toMatch(/rgba?\(/)
  })

  it.each(['', ' > .header', ' .intro', ' .screen--shelf', ' .menu', ' .detail'])(
    'lays the grain on every painted surface, in both kinds: [%s]',
    (surface) => {
      for (const choice of GRAIN_CHOICES) expect(selectors).toContain(`.app[data-grain='${choice}']${surface}`)
    },
  )

  it('only adds a background picture: the colour under it stays whatever the surface already had', () => {
    for (const [, body] of bare.matchAll(/\{([^{}]*)\}/g)) {
      const props = [...body.matchAll(/(?:^|;)\s*([a-z-]+)\s*:/g)].map(([, p]) => p)
      for (const prop of props) expect(prop).toBe('background-image')
    }
  })

  it.each(GRAIN_CHOICES)('has the %s texture as a tiling picture with see-through ground', (choice) => {
    const path = `src/assets/paper-grain-${choice}.svg`
    expect(existsSync(path)).toBe(true)
    const svg = readFileSync(path, 'utf8')
    expect(svg).toMatch(/^<svg /)
    // 바탕을 칠하지 않는다: 어떤 색 위에 얹어도 그 색이 그대로 보인다
    expect(svg).not.toMatch(/<rect[^>]*fill=/)
    // 모든 판은 노이즈 필터를 거친다(필터가 빠진 판은 검정으로 바탕을 덮는다). 따로 그린 섬유·무늬는 없다(2차: "너무 인위적")
    for (const [rect] of svg.matchAll(/<rect[^>]*>/g)) expect(rect).toMatch(/filter="url\(#/)
    expect(svg).not.toMatch(/<(path|line|circle|polyline)/)
    // 이어 붙는다: 노이즈마다 stitchTiles, 필터 영역은 타일 그대로
    const noises = [...svg.matchAll(/<feTurbulence[^>]*>/g)]
    expect(noises.length).toBeGreaterThan(0)
    for (const [noise] of noises) expect(noise).toContain('stitchTiles="stitch"')
    for (const [filter] of svg.matchAll(/<filter[^>]*>/g)) expect(filter).toContain('x="0" y="0" width="100%" height="100%"')
    // 은은하다: 겹마다 알파의 기울기(색 행렬의 알파 줄 첫 값)가 0.5를 넘지 않는다 = 노이즈가 끝까지 가도 한 겹의 알파가 0.25 아래
    for (const [, values] of svg.matchAll(/<feColorMatrix values="([^"]+)"/g)) expect(Math.abs(Number(values.split(' ')[15]))).toBeLessThanOrEqual(0.5)
  })

  // 책 페이지의 글 칸(책 소개가 놓이는 오른쪽 종이)에는 얹지 않는다(2026-12-04 편집자: "우측 종이에는 그 질감을 빼주시고요")
  it('leaves the sheet of the book page plain', () => {
    expect(bare).not.toContain('.bookpage__sheet')
  })

  // 화면에 쓰는 것은 미리 구운 그림이다: 노이즈 필터가 든 SVG를 그대로 쓰면 브라우저가 그 면을 다시 칠할 때 필터를 다시 계산할 수 있다(렉의 유력한 원인. 재지는 못했다)
  // (2026-12-04 편집자: "렉이 좀 심해진 것 같은 … 최적화를 해주세요"). SVG는 굽는 원본으로만 남는다
  it.each(GRAIN_CHOICES)('paints the %s grain from a baked picture, never from the filter SVG', (choice) => {
    // 화면 배율에 맞는 그림을 고른다(1배·2배): 1배 그림 하나를 늘리면 배율 125~200%인 화면에서 고운 알갱이가 무뎌진다(3차 1회차 검수)
    expect(bare).toContain(`image-set(url('../assets/paper-grain-${choice}.webp') 1x, url('../assets/paper-grain-${choice}-2x.webp') 2x)`)
    const big = readFileSync(`src/assets/paper-grain-${choice}-2x.webp`)
    expect(big.subarray(8, 12).toString('latin1')).toBe('WEBP')
    expect(big.length).toBeLessThan(800_000)
    expect(bare).not.toMatch(/\.svg/)
    const baked = readFileSync(`src/assets/paper-grain-${choice}.webp`)
    expect(baked.subarray(0, 4).toString('latin1')).toBe('RIFF')
    expect(baked.subarray(8, 12).toString('latin1')).toBe('WEBP')
    // 타일 하나가 가볍다(200KB 아래)
    expect(baked.length).toBeLessThan(200_000)
  })
})
