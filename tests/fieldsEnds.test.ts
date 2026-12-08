import { describe, expect, it } from 'vitest'
import { fieldOf, screenReducer, viaOf, type ScreenState } from '../src/app/screen'
import { fields } from '../src/data/fields'
import { dialAway } from '../src/fields/ring'

/**
 * 분류로 보기의 다이얼은 끝에서 멈춘다(2026-12-08 편집자 요청 "무한히 돌지 않게, 철학부터 시작해서 과학으로 끝나게").
 * 과학에서 아래로 가면 서가에서처럼 저자 화면('듣는 서가명강')이고, 거기서 위로 가면 분류 보기로 돌아온다.
 */
const COUNT = 48
const LAST = fields.length - 1
// 다이얼 위의 휠(2026-12-08 5차부터 다이얼 밖의 휠은 화면을 옮긴다: tests/screen.test.ts)
const down = { type: 'wheel', direction: 'down', over: 'dial' } as const
const up = { type: 'wheel', direction: 'up', over: 'dial' } as const
const at = (field: number): ScreenState => ({ screen: 'fields', index: 3, ...(field && { field }) })

describe('분류 다이얼의 끝', () => {
  it('철학에서 위로는 가지 않는다(과학으로 넘어가지 않는다)', () => {
    const state = at(0)
    expect(screenReducer(state, up, COUNT)).toBe(state)
    expect(screenReducer(state, { type: 'key', key: 'ArrowUp' }, COUNT)).toBe(state)
    // 아래로 쓸기 = 위로 가기
    expect(screenReducer(state, { type: 'swipe', direction: 'down' }, COUNT)).toBe(state)
  })

  it('가운데에서는 한 칸씩 간다', () => {
    expect(fieldOf(screenReducer(at(4), down, COUNT))).toBe(5)
    expect(fieldOf(screenReducer(at(4), up, COUNT))).toBe(3)
    expect(fieldOf(screenReducer(at(LAST - 1), down, COUNT))).toBe(LAST)
  })

  it('과학에서 아래로 가면 저자 화면이다: 분류 보기에서 왔다는 것이 남고 학문·책은 그대로다', () => {
    for (const action of [down, { type: 'key', key: 'ArrowDown' } as const, { type: 'key', key: 'PageDown' } as const, { type: 'swipe', direction: 'up' } as const]) {
      const next = screenReducer(at(LAST), action, COUNT)
      expect(next.screen).toBe('authors')
      expect(viaOf(next)).toBe('fields')
      expect(fieldOf(next)).toBe(LAST)
      expect(next.index).toBe(3)
    }
  })

  it('그 저자 화면에서 위로 가면 서가가 아니라 분류 보기(과학)로 돌아온다', () => {
    const authors = screenReducer(at(LAST), down, COUNT)
    const back = screenReducer(authors, up, COUNT)
    expect(back.screen).toBe('fields')
    expect(fieldOf(back)).toBe(LAST)
    expect(viaOf(back)).toBeNull()
  })

  it('사이트 소개를 다녀와도 분류 보기에서 왔다는 것이 남는다', () => {
    const authors = screenReducer(at(LAST), down, COUNT)
    const about = screenReducer(authors, down, COUNT)
    expect(about.screen).toBe('about')
    expect(viaOf(about)).toBe('fields')
    const again = screenReducer(about, up, COUNT)
    expect(again.screen).toBe('authors')
    expect(viaOf(again)).toBe('fields')
  })

  it('서가에서 내려온 저자 화면은 전처럼 위로 가면 서가다', () => {
    const authors = screenReducer({ screen: 'shelf', index: 3 }, down, COUNT)
    expect(viaOf(authors)).toBeNull()
    expect(screenReducer(authors, up, COUNT).screen).toBe('shelf')
  })

  it('저자 화면에서 다른 곳으로 가면(전체 메뉴의 서가) 분류 보기에서 왔다는 것을 잊는다', () => {
    const authors = screenReducer(at(LAST), down, COUNT)
    const shelf = screenReducer(authors, { type: 'jumpTo', screen: 'shelf' }, COUNT)
    expect(shelf.via).toBeUndefined()
    const back = screenReducer(authors, { type: 'jumpTo', screen: 'fields' }, COUNT)
    expect(back.via).toBeUndefined()
  })
})

describe('다이얼의 낱말이 가운데에서 떨어진 칸 수(dialAway): 고리로 이어 세지 않는다', () => {
  it('철학에서 과학은 열 칸이다', () => {
    expect(dialAway(LAST, 0)).toBe(LAST)
    expect(dialAway(0, LAST)).toBe(LAST)
    expect(dialAway(3, 5)).toBe(2)
    expect(dialAway(5, 5)).toBe(0)
  })
})
