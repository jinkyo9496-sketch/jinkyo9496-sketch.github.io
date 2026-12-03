import { afterEach, describe, expect, it, vi } from 'vitest'
import { QUOTE_FONT_WEIGHTS, glyphsAhead, warmQuoteFonts } from '../src/quotes/fontWarm'
import { DECK_WINDOW, deckOf } from '../src/quotes/deck'

/**
 * 문장 카드의 글자가 가끔 다른 글꼴(더 굵고 큰 시스템 글꼴)로 보이던 문제(2026-12-02 편집자 보고).
 * Pretendard는 글자를 여러 조각 파일로 나눠 두고 화면에 처음 나올 때 받는다: 드문 글자(흥·훌·륭 등)는
 * 그 카드가 맨 위에 올라온 뒤에야 받기 시작해, 받는 동안 대체 글꼴로 그려졌다. 앞으로 나올 카드의 글자를 미리 받아 둔다.
 */
describe('문장 카드의 글꼴 미리 받기', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('지금 장과 앞으로 나올 장들(보이는 더미만큼), 그리고 바로 앞 장의 글자를 모은다', () => {
    const deck = deckOf()
    const text = glyphsAhead(deck, 0)
    for (let k = 0; k < DECK_WINDOW; k++) {
      for (const ch of deck[k].quote.text.replace(/\s/g, '')) expect(text).toContain(ch)
      for (const ch of deck[k].book.title.replace(/\s/g, '')) expect(text).toContain(ch)
      for (const ch of deck[k].book.author.replace(/\s/g, '')) expect(text).toContain(ch)
    }
    for (const ch of deck[deck.length - 1].quote.text.replace(/\s/g, '')) expect(text).toContain(ch)
  })

  it('같은 글자는 한 번만 담고 빈칸은 담지 않는다', () => {
    const text = glyphsAhead(deckOf(), 3)
    expect(new Set(text).size).toBe([...text].length)
    expect(text).not.toMatch(/\s/)
  })

  it('끝에서는 처음으로 돌아 모은다(더미는 순환한다)', () => {
    const deck = deckOf()
    const text = glyphsAhead(deck, deck.length - 1)
    for (const ch of deck[0].quote.text.replace(/\s/g, '')) expect(text).toContain(ch)
  })

  it('카드가 쓰는 굵기마다 Pretendard를 그 글자로 받아 달라고 브라우저에 청한다', () => {
    const load = vi.fn(() => Promise.resolve([]))
    vi.stubGlobal('document', Object.assign(document, { fonts: { load } }))
    warmQuoteFonts(deckOf(), 0)
    expect(load).toHaveBeenCalledTimes(QUOTE_FONT_WEIGHTS.length)
    for (const weight of QUOTE_FONT_WEIGHTS) {
      expect(load).toHaveBeenCalledWith(`${weight} 1em Pretendard`, glyphsAhead(deckOf(), 0))
    }
    expect(QUOTE_FONT_WEIGHTS).toContain(600)
  })

  it('글꼴 API가 없거나 받기가 실패해도 조용히 지나간다', async () => {
    vi.stubGlobal('document', Object.assign(document, { fonts: undefined }))
    expect(() => warmQuoteFonts(deckOf(), 0)).not.toThrow()
    const load = vi.fn(() => Promise.reject(new Error('막힘')))
    vi.stubGlobal('document', Object.assign(document, { fonts: { load } }))
    expect(() => warmQuoteFonts(deckOf(), 0)).not.toThrow()
    await Promise.resolve()
  })

  it('빈 더미에서는 아무것도 청하지 않는다', () => {
    const load = vi.fn(() => Promise.resolve([]))
    vi.stubGlobal('document', Object.assign(document, { fonts: { load } }))
    warmQuoteFonts([], 0)
    expect(load).not.toHaveBeenCalled()
  })
})
