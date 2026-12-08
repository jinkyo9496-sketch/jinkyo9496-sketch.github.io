import { describe, expect, it } from 'vitest'
import { SCREENS, screenReducer, type ScreenAction, type ScreenState } from '../src/app/screen'
import { fields } from '../src/data/fields'

const COUNT = 48
const run = (state: ScreenState, ...actions: ScreenAction[]) => actions.reduce((s, a) => screenReducer(s, a, COUNT), state)
const wheel = (direction: 'up' | 'down', over?: 'dial'): ScreenAction => ({ type: 'wheel', direction, ...(over && { over }) })
const key = (k: string): ScreenAction => ({ type: 'key', key: k })

/**
 * 저자 화면(`authors`, 2026-12-04 편집자 요청): 서가와 학제별 분류 사이. 서가에서 아래로 가면 화면이 절반쯤 올라가
 * 책의 아래쪽만 남고 그 아래에 저자 사진이 흐른다. 한 번 더 내리면 학제별 분류, 올리면 서가.
 */
describe('저자 화면: 서가 아래(2026-12-08부터 그 아래는 사이트 소개다)', () => {
  it('is one of the six screens', () => {
    expect([...SCREENS]).toEqual(['intro', 'feature', 'shelf', 'authors', 'fields', 'about'])
  })

  it('is where the shelf goes down to, whatever the input and the book', () => {
    for (const action of [wheel('down'), key('ArrowDown'), key('PageDown'), { type: 'swipe', direction: 'up' } as ScreenAction]) {
      expect(run({ screen: 'shelf', index: 7 }, action)).toEqual({ screen: 'authors', index: 7 })
    }
  })

  it('goes down to the about screen and up to the shelf, keeping the book and the field', () => {
    const here: ScreenState = { screen: 'authors', index: 7, field: 3 }
    expect(run(here, wheel('down'))).toEqual({ screen: 'about', index: 7, field: 3 })
    expect(run(here, key('PageDown'))).toEqual({ screen: 'about', index: 7, field: 3 })
    expect(run(here, wheel('up'))).toEqual({ screen: 'shelf', index: 7, field: 3 })
    expect(run(here, { type: 'swipe', direction: 'down' })).toEqual({ screen: 'shelf', index: 7, field: 3 })
  })

  it('does not turn the shelf: ←/→·Home·End·Space·next·prev do nothing here', () => {
    const here: ScreenState = { screen: 'authors', index: 7 }
    for (const action of [key('ArrowLeft'), key('ArrowRight'), key('Home'), key('End'), key(' '), { type: 'next' }, { type: 'prev' }] as ScreenAction[]) {
      expect(run(here, action)).toBe(here)
    }
  })

  it('does not open the book page from here, but a chosen book takes you to the shelf', () => {
    const here: ScreenState = { screen: 'authors', index: 7 }
    expect(run(here, { type: 'openBook' })).toBe(here)
    expect(run(here, { type: 'goTo', index: 2 })).toEqual({ screen: 'shelf', index: 2 })
    expect(run(here, { type: 'jumpTo', screen: 'fields', field: 4 })).toEqual({ screen: 'fields', index: 7, field: 4 })
    expect(run(here, { type: 'openIntro' })).toEqual({ screen: 'intro', index: 7 })
  })

  it('is where the about screen goes up to; the fields view never leads here (2026-12-08)', () => {
    expect(run({ screen: 'about', index: 7 }, key('PageUp'))).toEqual({ screen: 'authors', index: 7 })
    expect(run({ screen: 'about', index: 7 }, wheel('up'))).toEqual({ screen: 'authors', index: 7 })
    // 분류로 보기에서 다이얼 위의 휠과 키는 다이얼만 돌린다(책 위의 휠은 화면을 옮긴다: 2026-12-08 5차, tests/screen.test.ts)
    expect(run({ screen: 'fields', index: 7, field: 5 }, { type: 'wheel', direction: 'up', over: 'dial' })).toEqual({ screen: 'fields', index: 7, field: 4 })
    expect(run({ screen: 'fields', index: 7, field: 5 }, key('PageUp'))).toEqual({ screen: 'fields', index: 7, field: 4 })
    expect(fields.length).toBeGreaterThan(5)
  })

  it('walks the whole way down and back up', () => {
    const down = run({ screen: 'intro', index: 0 }, wheel('down'), wheel('down'), wheel('down'), wheel('down'), wheel('down'))
    expect(down.screen).toBe('about')
    const up = run(down, wheel('up'), wheel('up'), wheel('up'), wheel('up'), wheel('up'))
    expect(up.screen).toBe('intro')
  })
})
