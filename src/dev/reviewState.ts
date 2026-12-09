import type { Quote } from '../data/quotes'

/**
 * 문장 거르기(개발 서버 전용, 2026-12-09 편집자 요청)의 순수 계산.
 * 편집자가 `?quotes=review` 화면에서 문장을 한 장씩 넘기며 뺄 것을 고르면, 고른 목록을 브라우저(localStorage)에 두었다가
 * 내보낸 글을 보고 `src/data/quotes.ts`와 문장 수집 문서에서 같이 지운다. 배포본에는 이 화면이 없다.
 */

/** 문장 하나를 가리키는 열쇠: 권 번호와 본문. 목록에서 다른 줄을 지워 순번이 바뀌어도 그대로다 */
export const quoteKey = (q: Pick<Quote, 'no' | 'text'>): string => `${q.no}|${q.text}`

/** localStorage에 쓰는 이름 */
export const REVIEW_STORAGE_KEY = 'seoga:quote-review:dropped'

/** 저장된 글을 열쇠 모음으로 읽는다. 깨졌거나 없으면 빈 모음 */
export function parseDropped(raw: string | null): Set<string> {
  if (!raw) return new Set()
  try {
    const value: unknown = JSON.parse(raw)
    return new Set(Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [])
  } catch {
    return new Set()
  }
}

/** 열쇠 모음을 저장할 글로 */
export const serializeDropped = (dropped: ReadonlySet<string>): string => JSON.stringify([...dropped].sort())

/** 하나를 빼거나 되살린다(새 모음) */
export function toggleDropped(dropped: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(dropped)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  return next
}

/** 지금 목록에 없는 문장의 열쇠(이미 `quotes.ts`에서 지운 것)는 버린다 */
export function pruneDropped(dropped: ReadonlySet<string>, list: readonly Quote[]): Set<string> {
  const live = new Set(list.map(quoteKey))
  return new Set([...dropped].filter((k) => live.has(k)))
}

/** 앞뒤로 한 장(끝에서 처음으로 이어진다) */
export function stepReview(at: number, delta: number, count: number): number {
  if (count <= 0) return 0
  return (((at + delta) % count) + count) % count
}

/** 권마다 남는 문장 수 */
export function keptPerBook(list: readonly Quote[], dropped: ReadonlySet<string>): Map<number, number> {
  const out = new Map<number, number>()
  for (const q of list) {
    if (!out.has(q.no)) out.set(q.no, 0)
    if (!dropped.has(quoteKey(q))) out.set(q.no, out.get(q.no)! + 1)
  }
  return out
}

/**
 * 내보낼 글: 뺀 문장을 목록 순서대로 "N권 (쪽) 문장" 한 줄씩, 끝에 문장이 하나도 남지 않는 권.
 * 편집자가 이 글을 채팅에 붙이거나 "목록 반영해 줘"라고 하면 된다.
 */
export function exportDropped(list: readonly Quote[], dropped: ReadonlySet<string>): string {
  const rows = list.filter((q) => dropped.has(quoteKey(q))).map((q) => `${q.no}권 (${q.page ? `${q.page}쪽` : '쪽 확인 못 함'}) ${q.text}`)
  const empty = [...keptPerBook(list, dropped)].filter(([, n]) => n === 0).map(([no]) => `${no}권`)
  const head = `뺄 문장 ${rows.length}개 / 전체 ${list.length}개`
  const tail = empty.length ? [``, `문장이 하나도 남지 않는 권: ${empty.join(', ')}`] : []
  return [head, ...rows, ...tail].join('\n')
}

/** 주소가 거르기 화면을 여는가(개발 서버에서만) */
export const isQuoteReview = (search: string, dev: boolean): boolean =>
  dev && new URLSearchParams(search).get('quotes') === 'review'
