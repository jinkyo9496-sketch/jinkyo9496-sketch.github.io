/**
 * 문장 카드의 글꼴 미리 받기(2026-12-02).
 *
 * Pretendard(`pretendard-dynamic-subset.css`)는 글자를 수십 개의 조각 파일로 나눠 두고, 어떤 글자가 화면에 처음
 * 그려질 때 그 글자가 든 조각을 받는다. 자주 쓰는 글자의 조각은 다른 화면에서 이미 받아 두지만, 드문 글자(흥·훌·륭 등)의
 * 조각은 그 카드가 맨 위에 올라온 뒤에야 받기 시작해, 받는 동안 그 글자만 대체 글꼴(더 굵고 큰 시스템 글꼴)로 보였다.
 * 뒤에 겹쳐 있는 장에는 글자를 그리지 않으므로 브라우저가 미리 받을 일도 없었다.
 * 그래서 지금 장을 그릴 때 앞으로 나올 장들의 글자를 카드가 쓰는 굵기마다 미리 받아 달라고 청한다.
 * 테스트 `tests/quoteFonts.test.ts`.
 */
import { blurbs as defaultBlurbs, type Blurb } from '../data/blurbs'
import { DECK_WINDOW, type QuoteCard } from './deck'

/** 카드의 글이 쓰는 굵기(`quotes.css`): 부제 400 · 지은이와 쪽 500 · 문장 600 · 표제 700 */
export const QUOTE_FONT_WEIGHTS = [400, 500, 600, 700] as const

/**
 * 지금 장(`at`)과 앞으로 나올 장들(보이는 더미만큼), 그리고 바로 앞 장(이전으로 넘길 때)에 나오는 글자들.
 * 같은 글자는 한 번만, 빈칸은 뺀다. 더미는 순환한다.
 */
export function glyphsAhead(
  deck: readonly QuoteCard[],
  at: number,
  blurbs: Record<number, Blurb | undefined> = defaultBlurbs,
  ahead: number = DECK_WINDOW,
): string {
  const size = deck.length
  if (size === 0) return ''
  const seen = new Set<string>()
  for (let step = -1; step < Math.min(ahead, size); step++) {
    const card = deck[(((at + step) % size) + size) % size]
    const words = `${card.quote.text}${card.book.title}${card.book.author}${blurbs[card.book.no]?.subtitle ?? ''}`
    for (const ch of words) if (!/\s/.test(ch)) seen.add(ch)
  }
  return [...seen].join('')
}

/** 그 글자들을 카드가 쓰는 굵기마다 받아 달라고 브라우저에 청한다. 글꼴 API가 없거나 받지 못해도 조용히 지나간다 */
export function warmQuoteFonts(deck: readonly QuoteCard[], at: number, blurbs?: Record<number, Blurb | undefined>): void {
  const text = glyphsAhead(deck, at, blurbs)
  const fonts = typeof document === 'undefined' ? undefined : document.fonts
  if (!text || !fonts?.load) return
  for (const weight of QUOTE_FONT_WEIGHTS) {
    try {
      void fonts.load(`${weight} 1em Pretendard`, text).catch(() => {})
    } catch {
      // 받지 못해도 화면은 그대로 그려진다(그 글자만 잠깐 대체 글꼴)
    }
  }
}
