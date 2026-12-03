import { describe, expect, it } from 'vitest'
import { bookColors } from '../src/data/bookColors'
import { books } from '../src/data/books'
import { quotes, type Quote } from '../src/data/quotes'
import { DECK_COLOR_GAP, DECK_WINDOW, deckOf, deckSize, deckSpread, quoteDeck, stepQuote, turnDirection } from '../src/quotes/deck'

/** 시험용 문장: 권 번호마다 몇 개씩 */
const make = (counts: Record<number, number>): Quote[] =>
  Object.entries(counts).flatMap(([no, count]) =>
    Array.from({ length: count }, (_, i) => ({ no: Number(no), text: `${no}권의 ${i + 1}번째`, page: String(i + 1) })),
  )

describe('문장 데이터', () => {
  it('문장은 모두 서가에 있는 권의 것이고 글과 쪽이 비어 있지 않다', () => {
    expect(quotes.length).toBeGreaterThan(0)
    const nos = new Set(books.map((book) => book.no))
    for (const quote of quotes) {
      expect(nos.has(quote.no)).toBe(true)
      expect(quote.text.trim().length).toBeGreaterThan(0)
      expect(quote.page.trim().length).toBeGreaterThan(0)
    }
  })
})

describe('더미: 전체가 한 더미이고, 이어진 여섯 장의 색이 겹치지 않게 놓인다(2026-11-27 2차)', () => {
  it('보이는 장수는 6(지금 장 + 뒤의 5장), 색 거리의 문턱은 OKLab 0.02', () => {
    expect(DECK_WINDOW).toBe(6)
    expect(DECK_COLOR_GAP).toBe(0.02)
  })

  it('(a) 모든 문장이 한 번씩 든다. 카드마다 그 문장의 책이 붙는다', () => {
    const deck = deckOf()
    expect(deck).toHaveLength(quotes.length)
    expect(deckSize()).toBe(quotes.length)
    expect(new Set(deck.map((card) => card.quote)).size).toBe(quotes.length)
    for (const card of deck) expect(card.book.no).toBe(card.quote.no)
  })

  it('(b) 순환을 포함해 어느 연속 6장도 권이 겹치지 않는다', () => {
    const deck = deckOf()
    for (let i = 0; i < deck.length; i++) {
      const nos = Array.from({ length: DECK_WINDOW }, (_, k) => deck[(i + k) % deck.length].book.no)
      expect(new Set(nos).size, `${i}번째 장부터`).toBe(DECK_WINDOW)
    }
    expect(deckSpread(deck).repeats).toBe(0)
  })

  it('(c) 어느 연속 6장에도 같은 배경색이 없고, 색 거리의 최솟값이 문턱 이상이다', () => {
    const deck = deckOf()
    for (let i = 0; i < deck.length; i++) {
      const colors = Array.from({ length: DECK_WINDOW }, (_, k) => bookColors[deck[(i + k) % deck.length].book.no].background)
      expect(new Set(colors).size, `${i}번째 장부터`).toBe(DECK_WINDOW)
    }
    const spread = deckSpread(deck)
    expect(spread.sameColors).toBe(0)
    expect(spread.minGap).toBeGreaterThanOrEqual(DECK_COLOR_GAP)
  })

  it('순서는 매번 같다(결정적)', () => {
    expect(quoteDeck(quotes).map((card) => card.quote)).toEqual(deckOf().map((card) => card.quote))
    const shuffled = [...quotes].reverse()
    expect(quoteDeck(shuffled)).toHaveLength(quotes.length)
  })

  it('같은 권의 문장은 `quotes.ts`에 적힌 순서대로 나온다', () => {
    const deck = deckOf()
    for (const no of [1, 24, 48]) {
      expect(deck.filter((card) => card.book.no === no).map((card) => card.quote)).toEqual(quotes.filter((quote) => quote.no === no))
    }
  })

  it('편집자가 문장을 추려 권마다 개수가 달라져도 (a)(b)(c)를 지킨다', () => {
    // 권마다 1~5개: 번호에 따라 들쭉날쭉, 몇 권은 아예 없다
    const list = quotes.filter((quote, i) => quote.no % 7 !== 0 && (i * 7 + quote.no) % 5 < 1 + (quote.no % 5))
    const perBook = new Map<number, number>()
    for (const quote of list) perBook.set(quote.no, (perBook.get(quote.no) ?? 0) + 1)
    expect(new Set(perBook.values()).size).toBeGreaterThan(2)
    const deck = quoteDeck(list)
    expect(deck).toHaveLength(list.length)
    expect(new Set(deck.map((card) => card.quote)).size).toBe(list.length)
    const spread = deckSpread(deck)
    expect(spread.repeats).toBe(0)
    expect(spread.sameColors).toBe(0)
    // 개수가 들쭉날쭉하면 문턱을 낮춰서라도 맞춘다: 같은 색·거의 같은 색(0.01 안)은 그래도 함께 놓이지 않는다
    expect(spread.minGap).toBeGreaterThanOrEqual(0.01)
  })

  it('한 권에 문장이 몰려 있어도 그 권이 고르게 흩어진다(여섯 장 안에 다시 나오지 않는다)', () => {
    const deck = quoteDeck(make({ 1: 8, 2: 3, 3: 3, 5: 3, 9: 3, 11: 3, 13: 3, 17: 3, 21: 3, 26: 3, 28: 3, 32: 3, 40: 3, 44: 3, 47: 3 }))
    expect(deck).toHaveLength(50)
    expect(deckSpread(deck).repeats).toBe(0)
  })

  it('지킬 수 없을 때(권이 여섯보다 적다): 모든 문장을 한 번씩 싣고, 같은 권을 할 수 있는 만큼 멀리 떼어 놓는다', () => {
    const three = quoteDeck(make({ 1: 2, 2: 2, 3: 2 }))
    expect(three).toHaveLength(6)
    three.forEach((card, i) => {
      // 권이 셋이면 같은 권은 세 장마다 돌아온다(바로 옆·한 장 건너에는 없다)
      expect(three[(i + 1) % 6].book.no).not.toBe(card.book.no)
      expect(three[(i + 2) % 6].book.no).not.toBe(card.book.no)
    })
    expect(deckSpread(three).repeats).toBeGreaterThan(0)
    const one = quoteDeck(make({ 4: 3 }))
    expect(one.map((card) => card.quote.text)).toEqual(['4권의 1번째', '4권의 2번째', '4권의 3번째'])
    expect(quoteDeck([])).toEqual([])
  })

  it('서가에 없는 권의 문장은 싣지 않는다', () => {
    expect(quoteDeck([{ no: 9999, text: '없는 권', page: '1' }, ...make({ 1: 1 })])).toHaveLength(1)
  })
})

describe('넘기기: 끝에서 처음으로 돈다', () => {
  it('다음·이전', () => {
    expect(stepQuote(0, 1, 5)).toBe(1)
    expect(stepQuote(3, -1, 5)).toBe(2)
  })

  it('마지막 장에서 다음은 첫 장, 첫 장에서 이전은 마지막 장', () => {
    expect(stepQuote(4, 1, 5)).toBe(0)
    expect(stepQuote(0, -1, 5)).toBe(4)
  })

  it('한 장뿐이거나 비어 있으면 제자리(0)', () => {
    expect(stepQuote(0, 1, 1)).toBe(0)
    expect(stepQuote(0, -1, 0)).toBe(0)
  })
})

describe('넘어간 방향(카드가 빠져나가는 쪽)', () => {
  it('바로 다음 장은 next, 바로 앞 장은 prev', () => {
    expect(turnDirection(1, 2, 5)).toBe('next')
    expect(turnDirection(2, 1, 5)).toBe('prev')
  })

  it('끝에서 처음으로 돈 것은 next, 처음에서 끝으로 돈 것은 prev', () => {
    expect(turnDirection(4, 0, 5)).toBe('next')
    expect(turnDirection(0, 4, 5)).toBe('prev')
  })

  it('건너뛰었으면(Home/End) 번호가 커진 쪽이 next', () => {
    expect(turnDirection(1, 4, 6)).toBe('next')
    expect(turnDirection(4, 1, 6)).toBe('prev')
  })
})
