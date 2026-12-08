import { describe, expect, it } from 'vitest'
import { SCREENS, screenReducer, type ScreenAction, type ScreenState } from '../src/app/screen'

const COUNT = 48
const run = (state: ScreenState, ...actions: ScreenAction[]) => actions.reduce((s, a) => screenReducer(s, a, COUNT), state)
const wheel = (direction: 'up' | 'down'): ScreenAction => ({ type: 'wheel', direction })
const key = (k: string): ScreenAction => ({ type: 'key', key: k })

describe('사이트 소개(2026-12-08): 저자 화면 아래의 맨 아래 화면', () => {
  it('문장 카드 화면은 없어지고 그 자리에 사이트 소개가 온다', () => {
    expect([...SCREENS]).toEqual(['intro', 'feature', 'shelf', 'authors', 'fields', 'about'])
  })

  it('저자 화면에서 아래로 가면 사이트 소개(보던 책·학문 그대로)', () => {
    const here: ScreenState = { screen: 'authors', index: 7, field: 3 }
    expect(run(here, wheel('down'))).toEqual({ screen: 'about', index: 7, field: 3 })
    expect(run(here, key('PageDown'))).toEqual({ screen: 'about', index: 7, field: 3 })
    expect(run(here, { type: 'swipe', direction: 'up' })).toEqual({ screen: 'about', index: 7, field: 3 })
  })

  it('위로 가면 저자 화면, 아래는 더 갈 곳이 없어 멈춘다', () => {
    const about: ScreenState = { screen: 'about', index: 7 }
    expect(run(about, wheel('up'))).toEqual({ screen: 'authors', index: 7 })
    expect(run(about, key('ArrowUp'))).toEqual({ screen: 'authors', index: 7 })
    expect(run(about, wheel('down'))).toBe(about)
    expect(run(about, key('PageDown'))).toBe(about)
  })

  it('좌우·Home·End·next·prev는 쓰지 않는다', () => {
    const about: ScreenState = { screen: 'about', index: 7 }
    for (const action of [key('ArrowLeft'), key('ArrowRight'), key('Home'), key('End'), { type: 'next' }, { type: 'prev' }] as ScreenAction[]) {
      expect(run(about, action)).toBe(about)
    }
  })
})
