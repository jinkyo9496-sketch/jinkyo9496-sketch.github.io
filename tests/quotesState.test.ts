import { describe, expect, it } from 'vitest'
import { SCREENS, bookOrigin, isBookView, quoteOf, screenReducer, type ScreenAction, type ScreenState } from '../src/app/screen'
import { books } from '../src/data/books'
import { fields as fieldList } from '../src/data/fields'
import { menuBookRoute } from '../src/menu/bookRoute'
import { deckSize } from '../src/quotes/deck'

const COUNT = books.length
const LAST_FIELD = fieldList.length - 1
const step = (state: ScreenState, action: ScreenAction) => screenReducer(state, action, COUNT)
const run = (state: ScreenState, ...actions: ScreenAction[]) => actions.reduce(step, state)
const key = (state: ScreenState, k: string) => step(state, { type: 'key', key: k })
/** 학제별 분류 화면 */
const fields = (index = 0, field = 0): ScreenState => (field ? { screen: 'fields', index, field } : { screen: 'fields', index })
/** 문장 카드 화면. field는 가리키는 학문(더미와는 상관없다), quote는 더미에서 몇 번째 장인가(0이면 적지 않는다) */
const quotes = (index = 0, field = 0, quote = 0): ScreenState => ({
  screen: 'quotes',
  index,
  ...(field && { field }),
  ...(quote && { quote }),
})

describe('화면 다섯', () => {
  it('문장 카드(quotes)는 학제별 분류 다음, 맨 아래 화면이다', () => {
    expect(SCREENS).toEqual(['intro', 'feature', 'shelf', 'fields', 'quotes'])
  })
})

describe('학제별 분류 → 문장 카드', () => {
  it('글자 다이얼 밖에서 아래로 굴린 휠은 문장 카드로 간다(어느 학문이든, 보던 학문과 책은 그대로)', () => {
    expect(step(fields(7), { type: 'wheel', direction: 'down' })).toEqual(quotes(7))
    expect(step(fields(7, 3), { type: 'wheel', direction: 'down' })).toEqual(quotes(7, 3))
  })

  it('다이얼 위의 휠·↓·PageDown·위로 쓸기는 다이얼을 돌리고, 마지막 학문에서만 문장 카드로 간다', () => {
    const middle = fields(7, 3)
    for (const action of [
      { type: 'wheel', direction: 'down', over: 'dial' },
      { type: 'key', key: 'ArrowDown' },
      { type: 'key', key: 'PageDown' },
      { type: 'swipe', direction: 'up' },
    ] as ScreenAction[]) {
      expect(step(middle, action)).toEqual(fields(7, 4))
      expect(step(fields(7, LAST_FIELD), action)).toEqual(quotes(7, LAST_FIELD))
    }
  })

  it('End는 지금처럼 마지막 학문까지만 간다(화면은 그대로)', () => {
    expect(key(fields(7, 5), 'End')).toEqual(fields(7, LAST_FIELD))
  })
})

describe('문장 카드 화면의 입력', () => {
  it('위(휠·↑·PageUp·아래로 쓸기)는 학제별 분류로: 학문과 보던 장은 그대로 남는다', () => {
    const state = quotes(7, 3, 4)
    for (const action of [
      { type: 'wheel', direction: 'up' },
      { type: 'wheel', direction: 'up', over: 'dial' },
      { type: 'key', key: 'ArrowUp' },
      { type: 'key', key: 'PageUp' },
      { type: 'swipe', direction: 'down' },
    ] as ScreenAction[]) {
      expect(step(state, action)).toEqual({ screen: 'fields', index: 7, field: 3, quote: 4 })
    }
  })

  it('아래는 더 갈 화면이 없어 멈춘다(같은 state)', () => {
    const state = quotes(7, 3, 4)
    expect(step(state, { type: 'wheel', direction: 'down' })).toBe(state)
    expect(key(state, 'ArrowDown')).toBe(state)
    expect(key(state, 'PageDown')).toBe(state)
    expect(step(state, { type: 'swipe', direction: 'up' })).toBe(state)
    expect(key(state, ' ')).toBe(state)
  })

  it('→·next는 다음 장, ←·prev는 이전 장', () => {
    expect(key(quotes(7), 'ArrowRight')).toEqual(quotes(7, 0, 1))
    expect(step(quotes(7), { type: 'next' })).toEqual(quotes(7, 0, 1))
    expect(key(quotes(7, 0, 2), 'ArrowLeft')).toEqual(quotes(7, 0, 1))
    expect(step(quotes(7, 0, 1), { type: 'prev' })).toEqual(quotes(7))
  })

  it('끝에서는 처음으로 돈다(문장 전체가 한 더미다)', () => {
    const size = deckSize()
    expect(size).toBeGreaterThan(1)
    expect(key(quotes(7, 2, size - 1), 'ArrowRight')).toEqual(quotes(7, 2))
    expect(key(quotes(7, 2), 'ArrowLeft')).toEqual(quotes(7, 2, size - 1))
  })

  it('Home/End는 첫 장/마지막 장', () => {
    const size = deckSize()
    expect(key(quotes(7, 0, 3), 'Home')).toEqual(quotes(7))
    expect(key(quotes(7, 0, 3), 'End')).toEqual(quotes(7, 0, size - 1))
    const first = quotes(7)
    expect(key(first, 'Home')).toBe(first)
  })

  it('quoteOf: 지금 몇 번째 장인가(없으면 0, 더미보다 크면 마지막 장)', () => {
    expect(quoteOf(quotes(7))).toBe(0)
    expect(quoteOf(quotes(7, 0, 3))).toBe(3)
    expect(quoteOf(quotes(7, 1, 9999))).toBe(deckSize() - 1)
  })
})

describe('보던 장은 화면을 오가도 남는다. 학문이 바뀌어도 그대로다(2026-11-27 2차: 더미는 학문과 상관없다)', () => {
  it('문장 카드 → 분류 → 문장 카드: 보던 장 그대로', () => {
    const back = run(quotes(7, LAST_FIELD, 3), { type: 'wheel', direction: 'up' }, { type: 'wheel', direction: 'down' })
    expect(back).toEqual(quotes(7, LAST_FIELD, 3))
  })

  it('서가·인트로를 다녀와도 남는다', () => {
    const away = run(quotes(7, 2, 3), { type: 'openIntro' }, { type: 'openShelf' })
    expect(away).toEqual({ screen: 'shelf', index: 7, field: 2, quote: 3 })
  })

  it('학문이 바뀌어도(다이얼, 전체 메뉴) 보던 장은 그대로다', () => {
    const onFields: ScreenState = { screen: 'fields', index: 7, field: 3, quote: 4 }
    expect(step(onFields, { type: 'goField', index: 5 })).toEqual({ screen: 'fields', index: 7, field: 5, quote: 4 })
    expect(key(onFields, 'ArrowUp')).toEqual({ screen: 'fields', index: 7, field: 2, quote: 4 })
    expect(step(quotes(7, 3, 4), { type: 'jumpTo', screen: 'fields', field: 1 })).toEqual({ screen: 'fields', index: 7, field: 1, quote: 4 })
    // 학문이 달라도 같은 더미의 같은 장이다
    expect(quoteOf(quotes(7, 3, 4))).toBe(quoteOf(quotes(7, 9, 4)))
  })
})

describe('문장 카드에서 여는 책 페이지', () => {
  const at = quotes(7, 3, 4)
  const open: ScreenAction = { type: 'openBook', index: 21, from: 'quotes' }

  it('그 책의 책 페이지가 열리고, 연 곳을 기억한다', () => {
    const opened = step(at, open)
    expect(opened).toEqual({ screen: 'shelf', index: 21, view: 'book', from: 'quotes', field: 3, quote: 4 })
    expect(isBookView(opened)).toBe(true)
    expect(bookOrigin(opened)).toBe('quotes')
  })

  it('닫으면(closeBook·Esc) 보던 문장 카드로 돌아온다', () => {
    for (const close of [{ type: 'closeBook' }, { type: 'key', key: 'Escape' }] as ScreenAction[]) {
      expect(run(at, open, close)).toEqual({ screen: 'quotes', index: 21, field: 3, quote: 4 })
    }
  })

  it('책 페이지 안에서 권을 넘겼어도 닫으면 문장 카드로(학문과 보던 장은 그대로)', () => {
    const closed = run(at, open, { type: 'wheel', direction: 'down' }, { type: 'key', key: 'ArrowRight' }, { type: 'closeBook' })
    expect(closed).toEqual({ screen: 'quotes', index: 23, field: 3, quote: 4 })
  })

  it("`from: 'quotes'`는 문장 카드 화면에 있을 때만 받는다. `from: 'fields'`도 분류 화면에서만", () => {
    expect(bookOrigin(step(fields(7), open))).toBe('shelf')
    expect(bookOrigin(step(at, { type: 'openBook', index: 21, from: 'fields' }))).toBe('shelf')
  })

  it('전체 메뉴에서 고른 책(menu)은 연 곳을 잊는다: 닫으면 서가', () => {
    const fromMenu = run(at, open, { type: 'openBook', index: 3, menu: true })
    expect(bookOrigin(fromMenu)).toBe('shelf')
    expect(step(fromMenu, { type: 'closeBook' })).toEqual({ screen: 'shelf', index: 3, field: 3, quote: 4 })
    // 문장 카드 화면에서 메뉴로 바로 고른 책도 같다
    const direct = step(at, { type: 'openBook', index: 3, menu: true })
    expect(bookOrigin(direct)).toBe('shelf')
  })

  it('전체 메뉴의 화면 이동(jumpTo)은 책 페이지를 닫고 고른 곳으로 간다', () => {
    const opened = step(at, open)
    expect(step(opened, { type: 'jumpTo', screen: 'shelf' })).toEqual({ screen: 'shelf', index: 21, field: 3, quote: 4 })
    expect(step(opened, { type: 'jumpTo', screen: 'fields' })).toEqual({ screen: 'fields', index: 21, field: 3, quote: 4 })
    expect(step(at, { type: 'jumpTo', screen: 'shelf' })).toEqual({ screen: 'shelf', index: 7, field: 3, quote: 4 })
  })

  it('전체 메뉴에서 책을 고른 길: 문장 카드 화면에서는 분류 화면처럼 한 번에 간다', () => {
    expect(menuBookRoute(at, 3, COUNT)).toEqual([{ action: { type: 'openBook', index: 3, menu: true }, afterMs: 0 }])
  })
})
