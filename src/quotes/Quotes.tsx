import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'
import { blurbs as defaultBlurbs, type Blurb } from '../data/blurbs'
import { pageColorsFor } from '../data/bookColors'
import { dragAxis } from '../shelf/useShelfGestures'
import { play } from '../sound/play'
import { DECK_WINDOW, deckOf, turnDirection, type QuoteCard } from './deck'
import { warmQuoteFonts } from './fontWarm'
import './quotes.css'

/** 카드가 넘어가는 전환의 길이(ms). `quotes.css`의 `--quote-turn`과 같은 값 */
export const QUOTE_TURN_MS = 300
/** 좌우로 이만큼 끌고 놓으면 한 장 넘어간다(px). 덜 끌었으면 제자리로 돌아온다 */
export const QUOTE_DRAG_PX = 64
/** 끄는 동안 카드가 기우는 정도: 이만큼(px) 끌면 1° */
const DRAG_PX_PER_DEG = 40

interface Props {
  /** 더미(`deck.ts`. 문장 전체가 한 더미다)에서 지금 보는 장(0부터). 상태는 App이 가진다(`app/screen.ts`의 `quote`) */
  index: number
  /** 이 화면이 보이는가(보이지 않는 동안에는 넘기는 전환·소리·알림이 없다). 기본 true */
  active?: boolean
  onPrev: () => void
  onNext: () => void
  /** `자세히 보기`를 눌렀다: 지금 카드의 책 번호와 누른 버튼. App이 책 페이지(CSS 서가면 상세 창)를 연다 */
  onOpenBook: (no: number, opener: HTMLElement) => void
  /** 권별 부제. 주지 않으면 `data/blurbs.ts`(테스트에서 바꿔 넣는다) */
  blurbs?: Readonly<Record<number, Blurb>>
}

/** 빠져나가는 카드: 다음으로 넘기기 전의 맨 위 장과, 끌다 놓았으면 그때의 자리(거기서부터 빠져나간다) */
interface Leaving {
  card: QuoteCard
  id: number
  from: number
}

/** 그 책의 대표색을 카드에 넘긴다: 바탕은 책 페이지의 바탕색, 글자는 그 위에서 읽히는 쪽(먹·종이) */
function colorsOf(card: QuoteCard): CSSProperties {
  const colors = pageColorsFor(card.book.no)
  return (colors ? { '--card-bg': colors.background, '--card-fg': colors.text } : {}) as CSSProperties
}

/**
 * 문장 카드 화면(학제별 분류 아래, 맨 아래 화면. 2026-11-27. 같은 날 2차로 모양을 바꿨다): 책에서 뽑은 문장을 한 장씩 넘겨 본다.
 * 카드는 정사각형이고 그 책의 대표색(책 페이지의 바탕색)으로 칠한다. 선은 없다. 지금 장 뒤에는 앞으로 나올 다섯 장이
 * 조금씩 어긋나고 기울어 쌓여 있어 가장자리로 그 책들의 색이 보인다(더미의 순서가 이어진 여섯 장의 색을 서로 다르게 해 둔다:
 * `deck.ts`). 뒤의 장은 글이 없는 장식이고, 넘기면 같은 요소가 한 칸씩 앞으로 온다(색이 튀며 바뀌지 않는다).
 * 카드 안: 위쪽에서 시작하는 문장, 아래 줄에 표제(굵게)와 위첨자의 권 숫자·부제 / "OOO 지음" / N쪽.
 * 카드 아래의 조작부 셋(왼쪽 삼각형 / 자세히 보기 / 오른쪽 삼각형)은 상자·대괄호 없이 놓인다(`[ ]` 표기의 예외.
 * 편집자 요청 2026-11-27).
 * 넘기기: 카드 클릭(다음), 좌우 끌기, 삼각형 버튼. ←/→·Home/End와 위로 가는 휠·키·쓸기는 App(`useScreen`)이 듣는다.
 * 넘기는 규칙(끝에서 처음으로 돈다)은 `app/screen.ts`.
 */
export function Quotes({ index, active = true, onPrev, onNext, onOpenBook, blurbs = defaultBlurbs }: Props) {
  const deck = deckOf()
  const size = deck.length
  const at = Math.max(0, Math.min(size - 1, index))
  const card: QuoteCard | undefined = deck[at]

  // 앞으로 나올 장들의 글자를 미리 받아 둔다: 드문 글자가 잠깐 다른 글꼴로 보이지 않게(`fontWarm.ts`)
  useEffect(() => {
    warmQuoteFonts(deck, at, blurbs)
  }, [deck, at, blurbs])

  // ── 넘어가는 전환 ──
  // 다음: 맨 위 카드가 비스듬히 빠져나가고(`leaving`), 뒤의 장들이 한 칸씩 앞으로 온다(같은 요소의 `data-depth`가 바뀐다).
  // 이전: 앞의 장이 빠져나갔던 쪽에서 맨 위로 들어오고(`enter`), 있던 장들은 한 칸씩 뒤로 간다
  const [seen, setSeen] = useState(at)
  const [leaving, setLeaving] = useState<Leaving | null>(null)
  const [enter, setEnter] = useState<'prev' | null>(null)
  /** 끌다 놓은 자리(px): 넘어가는 카드가 거기서부터 빠져나간다 */
  const released = useRef(0)
  if (seen !== at) {
    setSeen(at)
    const dir = active && deck[seen] ? turnDirection(seen, at, size) : null
    setLeaving(dir === 'next' ? { card: deck[seen], id: (leaving?.id ?? 0) + 1, from: released.current } : null)
    setEnter(dir === 'prev' ? 'prev' : null)
    released.current = 0
  }
  useEffect(() => {
    if (!leaving) return
    const id = setTimeout(() => setLeaving(null), QUOTE_TURN_MS)
    return () => clearTimeout(id)
  }, [leaving])

  // ── 알림과 소리: 보이는 동안 카드가 바뀌면 문장과 도서명을 한 번 알리고 소리 자리 `cardFlip`을 부른다 ──
  const [announcement, setAnnouncement] = useState('')
  const last = useRef(at)
  useEffect(() => {
    if (last.current === at) return
    last.current = at
    if (!active) return
    play('cardFlip')
    setAnnouncement(card ? `${card.quote.text} ${card.book.title}` : '')
  }, [at, active, card])
  // 화면을 떠나 있는 동안에는 알림을 비워 둔다
  useEffect(() => {
    if (!active) setAnnouncement('')
  }, [active])

  // ── 좌우 끌기: 문턱을 넘는 순간 가로로 더 움직였으면 맨 위 카드가 손을 따라오고, 충분히 끌고 놓으면 넘어간다 ──
  const drag = useRef<{ id: number; x: number; y: number; axis: 'x' | 'y' | null; dx: number } | null>(null)
  const [dragX, setDragX] = useState<number | null>(null)
  /** 끌고 난 뒤의 클릭은 카드를 넘기지 않는다 */
  const moved = useRef(false)
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    drag.current = null
    moved.current = false
    if (!card || (e.pointerType === 'mouse' && e.button !== 0)) return
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, axis: null, dx: 0 }
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    d.dx = e.clientX - d.x
    if (d.axis === null) {
      d.axis = dragAxis(d.dx, e.clientY - d.y)
      if (d.axis === null) return
      moved.current = true
      // 세로로 더 움직였다: 화면을 옮기는 쓸기다(`useScreen`). 카드는 그대로 둔다
      if (d.axis === 'y') {
        drag.current = null
        return
      }
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId)
      } catch {
        // 잡을 수 없는 포인터(테스트 환경 등): 요소 안에서의 움직임만 따라간다
      }
    }
    setDragX(d.dx)
  }
  const endDrag = (e: PointerEvent<HTMLDivElement>, cancelled = false) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    setDragX(null)
    if (cancelled || d.axis !== 'x' || Math.abs(d.dx) < QUOTE_DRAG_PX) return
    if (d.dx < 0) {
      released.current = d.dx
      onNext()
    } else onPrev()
  }
  /** 카드를 누르면 다음 장. 끌고 난 뒤의 클릭은 아니다 */
  const onPileClick = () => {
    if (moved.current) {
      moved.current = false
      return
    }
    if (card) onNext()
  }

  const tilt = (px: number) => ({ '--quote-x': `${px}px`, '--quote-r': `${px / DRAG_PX_PER_DEG}deg` }) as CSSProperties
  /** 쌓여 보이는 장들: 맨 뒤 장부터 맨 위 장까지(이 순서로 두어야 넘길 때 요소의 자리가 바뀌지 않는다) */
  const depths = Array.from({ length: Math.min(size, DECK_WINDOW) }, (_, i) => Math.min(size, DECK_WINDOW) - 1 - i)

  return (
    <section className="quotes" aria-labelledby="quotes-title">
      {/* 키보드·버튼으로 이 화면에 오거나 책 페이지를 닫고 돌아오면 포커스가 여기에 온다(`app/useScreen.ts`). 포커스 테두리 없음 */}
      <h1 id="quotes-title" className="quotes__anchor sr-only" tabIndex={-1}>
        문장 카드
      </h1>
      <div
        className="quotes__pile"
        data-dragging={dragX !== null || undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => endDrag(e)}
        onPointerCancel={(e) => endDrag(e, true)}
        onClick={onPileClick}
      >
        {depths.map((depth) => {
          const spot = (at + depth) % size
          const top = depth === 0
          return (
            <Card
              key={spot}
              card={deck[spot]}
              depth={depth}
              blurbs={blurbs}
              enter={top ? enter : null}
              style={top && dragX !== null ? tilt(dragX) : undefined}
            />
          )
        })}
        {!card && <p className="quotes__empty">문장이 아직 없습니다</p>}
        {/* 빠져나가는 카드: 눈에만 보인다(읽기·포커스에서는 뺀다) */}
        {leaving && <Card key={`out-${leaving.id}`} card={leaving.card} depth={0} blurbs={blurbs} out style={tilt(leaving.from)} />}
      </div>
      <div className="quotes__controls">
        <button type="button" className="quotes__arrow quotes__arrow--prev" aria-label="이전 문장" disabled={!card} onClick={onPrev} />
        <button
          type="button"
          className="quotes__more"
          disabled={!card}
          onClick={(e: MouseEvent<HTMLButtonElement>) => card && onOpenBook(card.book.no, e.currentTarget)}
        >
          자세히 보기
        </button>
        <button type="button" className="quotes__arrow quotes__arrow--next" aria-label="다음 문장" disabled={!card} onClick={onNext} />
      </div>
      <div className="sr-only" role="status" aria-atomic="true">
        {announcement}
      </div>
    </section>
  )
}

interface CardProps {
  card: QuoteCard
  /** 더미에서 몇 번째 장인가: 0 = 맨 위(글이 있다), 1~5 = 뒤에 쌓인 장(색만 보이는 장식) */
  depth: number
  blurbs: Readonly<Record<number, Blurb>>
  /** 이전으로 넘겨 맨 위로 들어오는 카드 */
  enter?: 'prev' | null
  /** 빠져나가는 카드(장식) */
  out?: boolean
  style?: CSSProperties
}

/** 카드 한 장. 맨 위 장과 빠져나가는 장에만 글을 그린다 */
function Card({ card, depth, blurbs, enter, out = false, style }: CardProps) {
  const { quote, book } = card
  const subtitle = blurbs[book.no]?.subtitle
  const hidden = out || depth > 0
  return (
    <article
      className={out ? 'qcard qcard--out' : 'qcard'}
      data-depth={depth}
      data-enter={enter ?? undefined}
      aria-hidden={hidden ? true : undefined}
      style={{ ...colorsOf(card), ...style }}
    >
      {(out || depth === 0) && (
        <>
          <blockquote className="qcard__text">{quote.text}</blockquote>
          <div className="qcard__foot">
            <div className="qcard__meta">
              <p className="qcard__line">
                <span className="sr-only">{book.no}권 </span>
                <strong className="qcard__title">{book.title}</strong>
                {/* 권 숫자는 표제 바로 뒤의 위첨자, 숫자만(전체 메뉴의 책 목록과 같은 방식) */}
                <sup className="qcard__no" aria-hidden="true">
                  {book.no}
                </sup>
              </p>
              {subtitle && <p className="qcard__sub">{subtitle}</p>}
            </div>
            <p className="qcard__author">{book.author} 지음</p>
            <p className="qcard__page">{quote.page}쪽</p>
          </div>
        </>
      )}
    </article>
  )
}
