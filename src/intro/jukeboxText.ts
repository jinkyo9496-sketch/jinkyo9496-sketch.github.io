/**
 * 웰컴의 주크박스(2026-12-07. `docs/TODO.md`의 "웰컴의 주크박스")에서 뽑힌 책 위에 놓는 글의 순수 계산:
 * 그 책의 한 줄 고르기, 소속과 저자, 글자를 자리에 맞추는 계산, 글이 드러나는 박자.
 * DOM·무작위를 직접 쓰지 않는다(무작위는 0~1의 값을 받고, 재는 것은 `JukeboxCard.tsx`가 한다). 단위 테스트 `tests/jukeboxText.test.ts`.
 * 값은 편집자가 승인한 예시 `prototype/intro-jukebox.html`의 것이다.
 */
import { affiliations as allAffiliations } from '../data/affiliations'
import { editorNotes as allNotes } from '../data/editorNotes'
import { quotes as allQuotes, type Quote } from '../data/quotes'
import { JUKEBOX } from './jukebox'

/** 영상이 편집자의 한 마디보다 늦게 떠오르는 한 박자(ms) */
const FADE_STEP = 140

/**
 * 글이 드러나는 박자(ms. 책이 올라오기 시작한 때부터 잰다. 2026-12-07 편집자 조정: 책의 움직임에 맞춘다).
 * 책이 줄에서 다 뽑혀 올라온 뒤(`JUKEBOX.pullMs`), 앞표지 쪽으로 돌아 상자에 놓이는 동안(`JUKEBOX.turnMs`)에 걸쳐 나타난다:
 * 도서명이 왼쪽에서 오른쪽으로, 돌린 글이 위에서 아래로 드러나고, 편집자의 한 마디와 영상이 떠오른다(영상은 `fadeStep`만큼 뒤에.
 * 둘 다 책이 놓일 때까지 다 나온다). 문장(명언)은 책이 놓인 뒤에 타이핑된다(`JUKEBOX.typeCharMs`. 여기의 박자가 아니다).
 * 걷히는 시간은 `JUKEBOX.outMs`
 */
export const JUKEBOX_TEXT = {
  titleAt: JUKEBOX.pullMs,
  titleMs: JUKEBOX.turnMs,
  sideAt: JUKEBOX.pullMs,
  sideMs: JUKEBOX.turnMs,
  fadeAt: JUKEBOX.pullMs,
  fadeMs: JUKEBOX.turnMs - FADE_STEP,
  fadeStep: FADE_STEP,
} as const

/** 그 박자를 CSS에 넘긴다(`intro.css`의 "주크박스의 글과 영상") */
export function jukeboxTextVars(): Record<string, string> {
  return {
    '--juke-title-at': `${JUKEBOX_TEXT.titleAt}ms`,
    '--juke-title-ms': `${JUKEBOX_TEXT.titleMs}ms`,
    '--juke-side-at': `${JUKEBOX_TEXT.sideAt}ms`,
    '--juke-side-ms': `${JUKEBOX_TEXT.sideMs}ms`,
    '--juke-fade-at': `${JUKEBOX_TEXT.fadeAt}ms`,
    '--juke-fade-ms': `${JUKEBOX_TEXT.fadeMs}ms`,
    '--juke-fade-step': `${JUKEBOX_TEXT.fadeStep}ms`,
    '--juke-out-ms': `${JUKEBOX.outMs}ms`,
  }
}

/**
 * 그 권의 문장(`data/quotes.ts`) 가운데 하나를 무작위 값 `random`(0~1)으로 고른다. 문장이 없는 권이면 null
 */
export function jukeboxQuoteFor(no: number, random: number, list: readonly Quote[] = allQuotes): string | null {
  const mine = list.filter((quote) => quote.no === no)
  if (mine.length === 0) return null
  // 무작위 값이 1이어도(Math.random은 1을 주지 않지만) 목록을 넘지 않게
  const quote = mine[Math.min(mine.length - 1, Math.max(0, Math.floor(random * mine.length)))]
  // 편집자가 정한 줄(2026-12-09)이 있으면 그 자리에 줄바꿈 문자를 넣는다: 주크박스는 이 줄대로만 줄을 바꾼다
  return quote.lines && quote.lines.length > 0 ? quote.lines.join('\n') : quote.text
}

/**
 * 주크박스가 뽑을 수 있는 책(순번마다 참/거짓): 문장이 하나라도 있는 책만 뽑는다(2026-12-09 편집자 요청).
 * 문장이 없는 권(편집자가 '뽑을 문장 없음'으로 둔 책)은 줄에는 있지만 뽑히지 않는다
 */
export function jukeboxPickable(books: readonly { no: number }[], list: readonly Quote[] = allQuotes): boolean[] {
  const withQuote = new Set(list.map((quote) => quote.no))
  return books.map((book) => withQuote.has(book.no))
}

/** 돌린 글의 뒤쪽: 소속 뒤에 저자 이름("지음" 없음). 소속이 없는 권은 이름만 */
export function jukeboxByline(
  book: { no: number; author: string },
  affiliations: Readonly<Record<number, string>> = allAffiliations,
): string {
  return [affiliations[book.no], book.author].filter(Boolean).join(' ')
}

/**
 * 한 줄 글(도서명)의 글자 크기: 지금 크기 `size`에서 잰 폭 `need`가 쓸 수 있는 폭 `room`을 넘으면 넘는 비율만큼 줄인다.
 * 잴 수 없으면(0) 그대로
 */
export function fitOneLine(size: number, room: number, need: number): number {
  return need > room && room > 0 ? (size * room) / need : size
}

/** 문장의 글자 크기를 줄일 때의 아랫선(px)과 한 번에 줄이는 비율 */
export const JUKEBOX_QUOTE_MIN_PX = 15
const QUOTE_SHRINK = 0.95

/**
 * 문장의 글자 크기: `size`에서 시작해 상자에 들 때까지(`fits(크기)`) 5%씩 줄인다. 크기가 15px 아래로 내려가면 더 줄이지 않는다
 * (예시와 같다: 15px을 넘는 동안에만 한 번 더 줄인다)
 */
export function shrinkToFit(size: number, fits: (size: number) => boolean): number {
  let now = size
  while (now > JUKEBOX_QUOTE_MIN_PX && !fits(now)) now *= QUOTE_SHRINK
  return now
}

// ── 편집자의 한 마디(2026-12-07 편집자 조정) ─────────────────────────

/** 그 권의 "편집자의 한 마디"(`data/editorNotes.ts`): 문장들을 빈칸으로 이은 한 문단(신간 소개·책 페이지와 같다). 없는 권이면 null */
export function jukeboxNoteFor(no: number, notes: Readonly<Record<number, readonly string[]>> = allNotes): string | null {
  const lines = notes[no]
  return lines && lines.length > 0 ? lines.join(' ') : null
}

/**
 * 편집자의 한 마디의 모양(글자 크기에 대한 비율은 `intro.css`의 `.juke__note*`와 같은 값이다: 테스트 `tests/jukeboxLook.test.ts`).
 * 글자 크기는 화면에서 재지 않고 여기서 계산한다(`jukeboxNoteSize`): 상자에 들 때까지 줄인다
 */
export const JUKEBOX_NOTE = {
  label: '편집자의 한 마디',
  /** 기본 글자 크기: 화면 폭의 이 비율을 `basePx`~`maxPx`로 막는다 */
  sizeRatio: 0.0083,
  basePx: 13,
  maxPx: 16,
  /** 상자를 넘칠 때 줄이는 아랫선 */
  minPx: 10,
  /** 글의 줄 높이 */
  lineHeight: 1.6,
  /** 위의 선(px)과 그 아래의 여백(em) */
  rulePx: 1,
  padTop: 0.8,
  /** 이름표: 글자 크기의 비율과 줄 높이, 글과의 사이(em) */
  labelScale: 0.8,
  labelLine: 1.4,
  gap: 0.6,
} as const

/** 한 번에 줄이는 비율 */
const NOTE_SHRINK = 0.95

/**
 * 글자 하나의 폭(em)을 넉넉히 잡은 값: 한글·한자·전각 기호는 1, 빈칸 0.3, 영문 대문자 0.75, 그 밖의 반각 글자 0.62.
 * 실제 Pretendard의 글자는 이보다 좁다: 여기서 든다고 나온 글은 화면에서도 든다
 */
function glyphEm(ch: string): number {
  if (ch === ' ') return 0.3
  if (ch >= 'A' && ch <= 'Z') return 0.75
  return ch.charCodeAt(0) < 0x2000 ? 0.62 : 1
}
const wordEm = (word: string) => [...word].reduce((sum, ch) => sum + glyphEm(ch), 0)

/**
 * 글 `text`를 글자 크기 `size`(px)로 폭 `width`(px)에 낱말 단위로 줄을 바꿔 적었을 때의 줄 수(`word-break: keep-all`처럼
 * 낱말 사이에서만 줄을 바꾼다. 한 줄보다 긴 낱말은 그 낱말만으로 여러 줄). 빈 글은 0
 */
export function noteLineCount(text: string, size: number, width: number): number {
  const words = text.split(/\s+/).filter(Boolean)
  if (words.length === 0) return 0
  if (!(size > 0) || !(width > 0)) return Infinity
  const room = width / size
  let lines = 1
  let used = 0
  for (const word of words) {
    const w = wordEm(word)
    const next = used === 0 ? w : used + glyphEm(' ') + w
    if (next <= room) {
      used = next
      continue
    }
    if (used > 0) lines += 1
    // 한 줄보다 긴 낱말: 앞의 꽉 찬 줄들을 세고 남은 만큼이 지금 줄에 놓인다
    const full = Math.max(0, Math.ceil(w / room) - 1)
    lines += full
    used = w - full * room
  }
  return lines
}

/** 그 글자 크기에서 편집자의 한 마디가 차지하는 높이(px): 위의 선 + 여백 + 이름표 한 줄 + 사이 + 글의 줄들 */
export function noteHeightAt(text: string, size: number, width: number): number {
  const { rulePx, padTop, labelScale, labelLine, gap, lineHeight } = JUKEBOX_NOTE
  return rulePx + size * (padTop + labelScale * labelLine + gap + noteLineCount(text, size, width) * lineHeight)
}

/**
 * 편집자의 한 마디의 글자 크기(px): 화면 폭 `viewportWidth`를 따르는 기본 크기에서 시작해 상자 `box`에 들 때까지 5%씩 줄인다.
 * `minPx` 아래로는 줄이지 않는다(그래도 넘치면 상자가 자른다: 지금의 48권·다섯 화면 크기에서는 넘치지 않는다)
 */
export function jukeboxNoteSize(text: string, box: { width: number; height: number }, viewportWidth: number): number {
  const { sizeRatio, basePx, maxPx, minPx } = JUKEBOX_NOTE
  let size = Math.min(maxPx, Math.max(basePx, viewportWidth * sizeRatio))
  while (size > minPx && noteHeightAt(text, size, box.width) > box.height) size = Math.max(minPx, size * NOTE_SHRINK)
  return size
}
