import { bookColors } from '../data/bookColors'
import { books, type Book } from '../data/books'
import { oklabDistance } from '../data/colorMath'
import { quotes, type Quote } from '../data/quotes'

/**
 * 문장 카드의 더미(순수 계산. 단위 테스트 `tests/quoteDeck.test.ts`).
 * 문장 전체가 한 더미다(2026-11-27 2차. 처음에는 학문마다 한 더미였다). 카드는 그 책의 대표색(책 페이지의 바탕색)으로 칠하고
 * 화면에는 지금 장과 뒤의 다섯 장이 겹쳐 보이므로, **어느 자리에서든 이어진 여섯 장(끝에서 처음으로 도는 것 포함)이
 * 모두 다른 권이고 그 색이 서로 달라 보이게** 순서를 짠다. 순서는 매번 같다(무작위 없음).
 */

/** 카드 한 장: 문장과 그 문장이 실린 책 */
export interface QuoteCard {
  quote: Quote
  book: Book
}

/** 화면에 겹쳐 보이는 장수: 지금 장 + 뒤의 5장 */
export const DECK_WINDOW = 6
/**
 * 이어진 여섯 장의 색이 서로 이만큼은 떨어져야 한다(OKLab 거리). 대표색은 대부분 같은 밝기의 옅은 톤이라 색상이 비슷한 권이
 * 여럿이다(0.03 안에 서로 모인 권이 아홉: 여섯 장 간격으로는 다 떼어 놓을 수 없다). 따로 오래 찾아본 가장 좋은 순서의
 * 최솟값이 0.024쯤이어서 문턱은 0.02로 둔다: 같은 색·거의 같은 색(0.01 안팎)은 한 화면에 함께 놓이지 않는다
 */
export const DECK_COLOR_GAP = 0.02

const bookByNo = new Map(books.map((book) => [book.no, book]))
const backgroundOf = (no: number) => bookColors[no]?.background ?? null

const gaps = new Map<number, number>()
/** 두 권의 대표색 사이의 거리(색을 모르는 권은 아주 먼 것으로 친다) */
function colorGap(a: number, b: number): number {
  const key = a < b ? a * 100000 + b : b * 100000 + a
  let gap = gaps.get(key)
  if (gap === undefined) {
    const [ca, cb] = [backgroundOf(a), backgroundOf(b)]
    gap = ca && cb ? oklabDistance(ca, cb) : Infinity
    gaps.set(key, gap)
  }
  return gap
}

/** 더미가 얼마나 잘 흩어졌는가: 이어진 여섯 장(순환 포함) 안에서 */
export interface DeckSpread {
  /** 같은 권이 함께 든 쌍의 수 */
  repeats: number
  /** 권은 다르지만 배경색이 같은 쌍의 수 */
  sameColors: number
  /** 서로 다른 권의 색 거리 가운데 가장 작은 값(쌍이 없으면 Infinity) */
  minGap: number
}

/** 권 번호의 줄에서 흩어진 정도를 잰다 */
function spreadOf(nos: readonly number[]): DeckSpread {
  const n = nos.length
  let repeats = 0
  let sameColors = 0
  let minGap = Infinity
  for (let i = 0; i < n; i++) {
    for (let k = 1; k < DECK_WINDOW; k++) {
      // 더미가 짧으면 돌아서 자기 자신이나 이미 센 쌍을 만난다: 한 번씩만 센다
      if (2 * k > n || (2 * k === n && i >= n / 2)) continue
      const a = nos[i]
      const b = nos[(i + k) % n]
      if (a === b) repeats++
      else {
        const gap = colorGap(a, b)
        if (gap === 0) sameColors++
        minGap = Math.min(minGap, gap)
      }
    }
  }
  return { repeats, sameColors, minGap }
}

/** 더미가 얼마나 잘 흩어졌는가(테스트가 쓴다) */
export const deckSpread = (deck: readonly QuoteCard[]): DeckSpread => spreadOf(deck.map((card) => card.book.no))

/** a가 b보다 잘 흩어졌는가: 같은 권이 덜 겹치고, 같은 색이 덜 겹치고, 가장 가까운 색이 더 멀다 */
const better = (a: DeckSpread, b: DeckSpread) =>
  a.repeats !== b.repeats ? a.repeats < b.repeats : a.sameColors !== b.sameColors ? a.sameColors < b.sameColors : a.minGap > b.minGap

interface Candidate {
  no: number
  /** 같은 권이 가까이 있으면 몇 칸 떨어져 있는가(없으면 `DECK_WINDOW`) */
  apart: number
  /** 가까운 장들과의 색 거리 가운데 가장 작은 값 */
  gap: number
}

/** 고리의 다음 자리에 a가 b보다 나은가: 같은 권이 멀수록, 색 거리가 문턱을 넘을수록, 그 뒤로는 `order`에서 앞설수록 */
function prefer(a: Candidate, b: Candidate, rank: ReadonlyMap<number, number>): boolean {
  if (a.apart !== b.apart) return a.apart > b.apart
  const [aFar, bFar] = [a.gap >= DECK_COLOR_GAP, b.gap >= DECK_COLOR_GAP]
  if (aFar !== bFar) return aFar
  if (!aFar && a.gap !== b.gap) return a.gap > b.gap
  return (rank.get(a.no) ?? 0) < (rank.get(b.no) ?? 0)
}

/**
 * 권들을 한 번씩 늘어놓는다(욕심쟁이 방식): 자리마다 남은 권 가운데, 가까운 장들(앞의 5장과, 끝 무렵에는 돌아서 만나는
 * 첫 장들)과 색 거리가 문턱을 넘는 권을 `order`의 순서대로 고른다. 넘는 권이 없으면 색이 가장 먼 권
 */
function arrange(order: readonly number[]): number[] {
  const total = order.length
  const rank = new Map(order.map((no, i) => [no, i]))
  const left = new Set(order)
  const placed: number[] = []
  for (let i = 0; i < total; i++) {
    const near: [number, number][] = []
    for (let k = 1; k < DECK_WINDOW; k++) {
      if (i - k >= 0) near.push([placed[i - k], k])
      const ahead = i + k - total
      if (ahead >= 0 && ahead < i - (DECK_WINDOW - 1)) near.push([placed[ahead], k])
    }
    let pick: Candidate | null = null
    for (const no of order) {
      if (!left.has(no)) continue
      let apart = DECK_WINDOW
      let gap = Infinity
      for (const [other, k] of near) {
        if (other === no) apart = Math.min(apart, k)
        else gap = Math.min(gap, colorGap(no, other))
      }
      const next = { no, apart, gap }
      if (!pick || prefer(next, pick, rank)) pick = next
    }
    if (!pick) break
    placed.push(pick.no)
    left.delete(pick.no)
  }
  return placed
}

/** 한 쌍이 어기는 정도: 같은 권이면 가까울수록 크게, 다른 권이면 색 거리가 문턱 `gap`에 못 미치는 만큼(같은 색이면 더 크게) */
function pairCost(a: number, b: number, k: number, gap: number): number {
  if (a === b) return (DECK_WINDOW - k) * 1e6
  const apart = colorGap(a, b)
  return apart >= gap && apart > 0 ? 0 : (apart === 0 ? 1e3 : 0) + 1 + (gap - apart) * 100
}

/** 그 자리의 장이 가까운 장들(앞뒤 5장, 순환 포함)과 어기는 정도의 합 */
function costAt(nos: readonly number[], i: number, gap: number): number {
  const n = nos.length
  let cost = 0
  for (let k = 1; k < DECK_WINDOW && k < n; k++) {
    cost += pairCost(nos[i], nos[(i + k) % n], k, gap)
    cost += pairCost(nos[i], nos[(((i - k) % n) + n) % n], k, gap)
  }
  return cost
}

/** 어긋난 자리가 몇 군데인가 */
const unsettled = (nos: readonly number[], gap: number) => nos.reduce((count, _, i) => count + (costAt(nos, i, gap) > 0 ? 1 : 0), 0)

/** 맞바꿔 다듬기를 되풀이하는 횟수의 상한 */
const REPAIR_PASSES = 8

/**
 * 어긋난 자리(같은 권이 가깝다, 색 거리가 문턱 `gap`에 못 미친다)의 장을 다른 자리의 장과 맞바꿔 본다: 두 자리의 어기는
 * 정도가 줄면 바꾼다. 더 줄일 수 없을 때까지(길어도 `REPAIR_PASSES`번) 되풀이한다. 앞에서부터 차례로 보므로 결과는
 * 매번 같다. 받은 배열은 그대로 두고 새 배열을 돌려준다
 */
function repair(input: readonly number[], gap: number): number[] {
  const nos = [...input]
  const n = nos.length
  for (let pass = 0; pass < REPAIR_PASSES; pass++) {
    let changed = false
    for (let i = 0; i < n; i++) {
      if (costAt(nos, i, gap) === 0) continue
      for (let j = 0; j < n; j++) {
        if (j === i || nos[j] === nos[i]) continue
        const before = costAt(nos, i, gap) + costAt(nos, j, gap)
        ;[nos[i], nos[j]] = [nos[j], nos[i]]
        const after = costAt(nos, i, gap) + costAt(nos, j, gap)
        if (after < before - 1e-9) {
          changed = true
          if (costAt(nos, i, gap) === 0) break
        } else [nos[i], nos[j]] = [nos[j], nos[i]]
      }
    }
    if (!changed) break
  }
  return nos
}

/** 권들의 고리를 짜 보는 횟수의 상한(`arrange`에 주는 권의 순서를 한 칸씩 돌려 가며) */
const RING_TURNS = 16

/**
 * 권들의 고리: 권마다 한 번씩 든 순환 순서로, 어느 이어진 여섯 권도 색이 서로 문턱 이상 떨어지게 짠다.
 * `arrange`로 짜고 `repair`로 다듬는다. 어긋난 자리가 없는 것이 나오면 거기서 멈추고, 끝내 없으면 가장 잘 흩어진 것을 쓴다
 */
function ringOf(nos: readonly number[]): number[] {
  let best: { ring: number[]; spread: DeckSpread } | null = null
  for (let turn = 0; turn < Math.min(nos.length, RING_TURNS); turn++) {
    const ring = repair(arrange([...nos.slice(turn), ...nos.slice(0, turn)]), DECK_COLOR_GAP)
    if (unsettled(ring, DECK_COLOR_GAP) === 0) return ring
    const spread = spreadOf(ring)
    if (!best || better(spread, best.spread)) best = { ring, spread }
  }
  return best ? best.ring : []
}

/** 권마다 문장 수가 달라 어긋난 자리를 다듬을 때: 문턱을 지킬 수 없으면 차례로 낮춰 본다(같은 색만은 겹치지 않게) */
const GAP_LADDER = [DECK_COLOR_GAP, 0.015, 0.01, 0.005, 0]

/**
 * 문장 목록으로 더미를 만든다. 같은 권의 문장은 목록에 적힌 순서대로 나오고, 서가에 없는 권의 문장은 싣지 않는다.
 * 1. 권들의 고리를 짠다(`ringOf`): 이어진 여섯 권의 색이 서로 문턱(`DECK_COLOR_GAP`) 이상 떨어진 순환 순서.
 * 2. 권마다 문장을 더미 전체에 고르게 편다: 그 권의 j번째 문장(전체 c개)의 자리는 (j + 고리에서의 순번 / 권수) / c.
 *    권마다 개수가 같으면 고리가 그대로 여러 바퀴 되풀이되어 1의 성질이 더미 전체에서 지켜진다. 개수가 달라도
 *    문장이 많은 권은 그만큼 고르게 흩어진다.
 * 3. 개수가 달라 어긋난 자리가 생겼으면 맞바꿔 다듬는다(`repair`). 문턱을 지킬 수 없으면 낮춰 본다(`GAP_LADDER`).
 * 지킬 수 없는 목록(권이 여섯보다 적다, 한 권에 문장이 너무 몰렸다)에서는 같은 권을 할 수 있는 만큼 멀리 떼어 놓는다.
 */
export function quoteDeck(list: readonly Quote[] = quotes): QuoteCard[] {
  const byBook = new Map<number, Quote[]>()
  for (const quote of list) {
    if (!bookByNo.has(quote.no)) continue
    const mine = byBook.get(quote.no)
    if (mine) mine.push(quote)
    else byBook.set(quote.no, [quote])
  }
  const nos = [...byBook.keys()].sort((a, b) => a - b)
  if (nos.length === 0) return []
  const ring = ringOf(nos)
  const slots = ring.flatMap((no, rank) => {
    const count = byBook.get(no)!.length
    return Array.from({ length: count }, (_, j) => ({ no, at: (j + rank / ring.length) / count, rank }))
  })
  slots.sort((a, b) => a.at - b.at || a.rank - b.rank)
  let order = slots.map((slot) => slot.no)
  let left = unsettled(order, DECK_COLOR_GAP)
  for (const gap of GAP_LADDER) {
    if (left === 0) break
    const tried = repair(order, gap)
    const now = unsettled(tried, gap)
    if (now === 0 || now < left) [order, left] = [tried, now]
  }
  const taken = new Map<number, number>()
  return order.map((no) => {
    const at = taken.get(no) ?? 0
    taken.set(no, at + 1)
    return { quote: byBook.get(no)![at], book: bookByNo.get(no)! }
  })
}

let whole: QuoteCard[] | null = null

/** `data/quotes.ts` 전체로 만든 더미(한 번 만들어 두고 다시 쓴다) */
export const deckOf = (): QuoteCard[] => (whole ??= quoteDeck())

/** 더미가 몇 장인가 */
export const deckSize = () => deckOf().length

/** 한 장 넘긴 자리: 끝에서 처음으로, 처음에서 끝으로 돈다. 비어 있으면 0 */
export function stepQuote(index: number, by: 1 | -1, size: number): number {
  if (size <= 0) return 0
  return (((index + by) % size) + size) % size
}

/**
 * `from`장에서 `to`장으로 갔을 때의 방향(카드가 빠져나가는 쪽을 정한다): 바로 다음 장이면(끝에서 처음으로
 * 돈 것도) 'next', 바로 앞 장이면 'prev'. 건너뛰었으면(Home/End) 번호가 커진 쪽이 'next'
 */
export function turnDirection(from: number, to: number, size: number): 'next' | 'prev' {
  if (to === stepQuote(from, 1, size)) return 'next'
  if (to === stepQuote(from, -1, size)) return 'prev'
  return to > from ? 'next' : 'prev'
}
