import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { READ_HINT, usePointerHint } from '../chrome/PointerHint'
import { VolumeDial } from '../chrome/VolumeDial'
import { blurbs as allBlurbs, type Blurb } from '../data/blurbs'
import { editorNotes as allNotes } from '../data/editorNotes'
import { authorIntros as allIntros, type AuthorIntro } from '../data/authorIntros'
import { coverColorFor } from '../data/bookColors'
import { sheetAccent } from '../data/colorMath'
import { tocs as allTocs, type TocEntry } from '../data/tocs'
import { volumeNo, type Book } from '../data/books'
import { kyoboUrl, storeLinks } from '../data/stores'
import { STORE_LOGOS, type StoreLogo } from './storeLogos'
import { affiliations as allAffiliations } from '../data/affiliations'
import { clampSpread, pileShare, pileTarget, spreadLabel, type PreviewShape } from '../reader/spread'
import './bookPage.css'

interface Props {
  books: readonly Book[]
  currentIndex: number
  /** 권별 저자 소속. 기본값은 `data/affiliations.ts` */
  affiliations?: Readonly<Record<number, string>>
  /** 떠 있는 책의 펼침면(`reader/spread.ts`): 0 = 덮임, 1 = 면지, 2부터 본문. 주지 않으면 펼치는 조작이 없다 */
  spread?: number
  maxSpread?: number
  /** 미리보기의 모양(자리 이름을 적는 데 쓴다) */
  preview?: PreviewShape
  onSpread?: (spread: number) => void
  /** 펼친 책 위의 포인터: 어느 쪽 면의 위쪽·아래쪽에 있는가. 떠나면 null */
  onPeek?: (peek: { side: 'left' | 'right'; corner: 'top' | 'bottom'; depth?: number } | null) => void
  /** 종이 더미의 옆면을 보인다(책 전체가 든 권): 올리면 그 깊이에 틈이 보이고, 누르면 그 쪽으로 건너뛴다 */
  pile?: boolean
  /** 미리보기가 끝난 면(마지막 펼침면의 오른쪽)에 서점으로 가는 버튼을 둔다(`data/bookContent.ts`의 `endsAtStore`) */
  storeEnd?: boolean
  /** 서점 로고(테스트에서 바꿔 넣는다). 기본값은 `storeLogos.ts` */
  logos?: Readonly<Partial<Record<string, StoreLogo>>>
  /** 다이얼의 선을 눌렀다: 그 권으로(books의 순번) */
  onGo: (index: number) => void
  /** 다이얼에서 조금 높게 그릴 선들의 권 번호: 분류 보기에서 연 책 페이지에서 휠·←/→가 도는 그 학문의 책들(2026-12-09) */
  marked?: readonly number[]
  /** 권별 부제·소개. 없는 권은 그 자리를 비운다. 기본값은 `data/blurbs.ts` */
  blurbs?: Readonly<Record<number, Blurb>>
  /** 권별 "편집자의 한 마디"(문장 묶음 여러 줄). 없는 권은 그 자리를 비운다. 기본값은 `data/editorNotes.ts` */
  notes?: Readonly<Record<number, readonly string[]>>
  /** 권별 목차(들어가는 글부터 나가는 글까지). 없는 권은 그 줄을 두지 않는다. 기본값은 `data/tocs.ts` */
  tocs?: Readonly<Record<number, readonly TocEntry[]>>
  /** 권별 저자 소개(한 줄 소개 + 글). 없는 권은 그 줄을 두지 않는다. 기본값은 `data/authorIntros.ts` */
  intros?: Readonly<Record<number, AuthorIntro>>
  /** 처음 나타나는 방식: 'open'은 서가에서 열렸다(책이 자리를 잡은 뒤 글이 나온다), 'direct'는 주소로 바로 들어왔거나 분류 화면에서 열었다 */
  entrance?: 'open' | 'direct'
  /** 닫히는 중(글이 먼저 사라진다). 이 동안에는 조작·읽기에서 뺀다 */
  leaving?: boolean
}

const NO_PREVIEW: PreviewShape = { pages: 0 }

/** 미리보기가 끝난 면의 한 줄과 서점으로 가는 버튼의 글(2026-11-25. 문구는 편집자가 고른다) */
export const PREVIEW_END_NOTE = '미리보기는 여기까지입니다.'
export const PREVIEW_END_LABEL = '이어서 읽기'

/** 글 칸의 마지막 줄: 서점 셋의 그 책 페이지로 가는 로고(2026-11-26) */
export const MORE_LABEL = '자세히 보기'

/**
 * 서점 로고의 평소 색: 그 페이지의 글자색을 이만큼, 나머지는 바탕색(`bookPage.css`의 `.bookpage__store`와 같은 값).
 * 섞어서 흐리게 한다. 2026-11-27부터 글 칸이 종이(내지 한 장)라 종이와 먹을 섞은 색이 되고, 종이와 3:1 이상이다(테스트가 확인한다). 같은 날 먹을 조금 더 뺐다(0.7 → 0.5)
 */
export const STORE_DIM = 0.5

/** 더미 옆면의 누르는 자리가 띠의 양옆으로 더 받는 폭(px). `bookPage.css`의 `--edge-pad`와 같은 값 */
export const EDGE_PAD = 10

/** 키보드로 더미의 옆면을 눌렀을 때 건너뛰는 펼침면 수(포인터가 없어 깊이를 알 수 없다) */
const EDGE_KEY_STEP = 10

/** 지나간 책의 글이 사라지는 시간(ms). bookPage.css의 `bookpage-out`과 같은 값 */
const GHOST_MS = 220

/** 글 칸의 줄 이름표(2026-11-27, 내지 한 장): 왼쪽 좁은 칸에 놓인다 */
export const SUMMARY_LABEL = '책 소개'
/** 두 줄로 나눠 적는다(편집자 요청 2026-11-27). 읽히는 이름은 '편집자의 한 마디' 그대로 */
export const NOTE_LABEL_LINES = ['편집자의', '한 마디'] as const
export const TOC_LABEL = '목차'
export const INTRO_LABEL = '저자 소개'

/** 줄의 이름표. 지금 책의 글에서는 h2, 지나간 책의 장식용 복사본에서는 p */
function Side({ heading, className, children }: { heading: boolean; className?: string; children: ReactNode }) {
  const Tag = heading ? 'h2' : 'p'
  return <Tag className={className ? `bookpage__side ${className}` : 'bookpage__side'}>{children}</Tag>
}

/** 이름표의 별색: 그 책의 표지색을 종이 위에서 읽히게 맞춘 색(`colorMath.ts`의 `sheetAccent`). 표지색이 없는 권은 먹 */
const accentOf = (book: Book): CSSProperties | undefined => {
  const cover = coverColorFor(book.no)
  return cover ? ({ '--accent': sheetAccent(cover) } as CSSProperties) : undefined
}

/** 책 한 권의 글: 제목(바로 뒤에 위첨자 권 번호), 부제, 저자와 소속('서울대학교'는 뺀다), 그 아래 이름표가 붙은 줄들(책 소개, 편집자의 한 마디, 목차, 저자 소개, 자세히 보기). 제목은 heading(없으면 장식용 복사본) */
function Text({
  book,
  blurb,
  affiliation,
  note,
  heading,
  toc,
  intro,
  logos,
}: {
  book: Book
  blurb: Blurb | undefined
  affiliation: string | undefined
  note: readonly string[] | undefined
  heading: boolean
  toc: readonly TocEntry[] | undefined
  intro: AuthorIntro | undefined
  logos: Readonly<Partial<Record<string, StoreLogo>>>
}) {
  return (
    <>
      {/* 권 번호는 제목 바로 뒤의 위첨자다(2026-12-08 편집자 요청: 제목 위의 `서가명강 NN` 줄을 없앴다). 장식: 제목의 이름은 도서명 그대로 */}
      {heading ? (
        <h1 id="bookpage-title" className="bookpage__title" tabIndex={-1}>
          {book.title}
          <sup className="bookpage__no" aria-hidden="true">
            {volumeNo(book.no)}
          </sup>
        </h1>
      ) : (
        <p className="bookpage__title">
          {book.title}
          <sup className="bookpage__no">{volumeNo(book.no)}</sup>
        </p>
      )}
      {blurb?.subtitle && <p className="bookpage__subtitle">{blurb.subtitle}</p>}
      {/* 저자는 줄을 따로 잡지 않고 부제 바로 아래에 둔다(2026-11-27) */}
      <p className="bookpage__meta">
        <span className="bookpage__author">{book.author} 지음</span>
        {affiliation && <span className="bookpage__affiliation">{affiliation}</span>}
      </p>
      {/* 아래는 줄마다 왼쪽 좁은 칸의 이름표(방주)와 글. 글이 없는 줄은 두지 않는다 */}
      {blurb?.summary && (
        <div className="bookpage__row">
          <Side heading={heading}>{SUMMARY_LABEL}</Side>
          <p className="bookpage__summary">{blurb.summary}</p>
        </div>
      )}
      {note && note.length > 0 && (
        <div className="bookpage__row bookpage__note">
          <Side heading={heading} className="bookpage__note-label">
            <span className="bookpage__side-line">{NOTE_LABEL_LINES[0]}</span> <span className="bookpage__side-line">{NOTE_LABEL_LINES[1]}</span>
          </Side>
          <p className="bookpage__note-text">{note.join(' ')}</p>
        </div>
      )}
      {toc && toc.length > 0 && (
        <div className="bookpage__row">
          <Side heading={heading}>{TOC_LABEL}</Side>
          <ul className="bookpage__toc">
            {toc.map((entry, i) => (
              <li key={i} className="bookpage__toc-entry">
                <p className="bookpage__toc-head">
                  <span className="bookpage__toc-label">{entry.label}</span>
                  {entry.title && <span className="bookpage__toc-title">{entry.title}</span>}
                </p>
                {entry.items && entry.items.length > 0 && (
                  <ul className="bookpage__toc-items">
                    {entry.items.map((item, k) => (
                      <li key={k}>{item}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {intro && (intro.tagline || intro.text.length > 0) && (
        <div className="bookpage__row">
          <Side heading={heading}>{INTRO_LABEL}</Side>
          <div className="bookpage__intro">
            {/* 첫 줄: 저자 이름(굵게)과 그 옆의 한 줄 소개(보통 굵기). 2026-11-27 */}
            <p className="bookpage__intro-head">
              <span className="bookpage__intro-name">{book.author}</span>
              {intro.tagline && <span className="bookpage__tagline">{intro.tagline}</span>}
            </p>
            {intro.text.map((paragraph, i) => (
              <p key={i} className="bookpage__intro-text">
                {paragraph}
              </p>
            ))}
          </div>
        </div>
      )}
      <div className="bookpage__row bookpage__more">
        <Side heading={heading} className="bookpage__more-label">
          {MORE_LABEL}
        </Side>
        <ul className="bookpage__stores">
          {storeLinks(book).map((store) => {
            const logo = logos[store.key]
            return (
              <li key={store.key}>
                <a
                  className="bookpage__store"
                  data-store={store.key}
                  href={store.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${store.name}, 새 창`}
                >
                  {logo ? (
                    <span
                      className="bookpage__store-mark"
                      aria-hidden="true"
                      style={{ '--mark': `url("${logo.src}")`, '--mark-aspect': logo.aspect, '--mark-h': `${logo.height}px` } as CSSProperties}
                    />
                  ) : (
                    <span aria-hidden="true">{store.name}</span>
                  )}
                </a>
              </li>
            )
          })}
        </ul>
      </div>
    </>
  )
}

/**
 * 책 페이지의 글과 조작부(WebGL 서가일 때 상세 dialog를 대신한다). 화면 왼쪽에는 장면이 그리는 책이 떠 있고,
 * 여기는 오른쪽의 소개 글과 책 아래의 권수 다이얼이다(돌아가는 버튼은 2026-11-24에 없앴다: Esc와 브라우저의 뒤로 가기로 닫는다). 모달이 아니라 보통의 영역(region)이다.
 * 색은 App이 화면 전체에 넣은 책의 대표색을 따른다(`--paper`·`--ink`가 그 페이지의 바탕·글자색).
 * 다만 글은 책 옆의 종이 한 장(`.bookpage__sheet`, 2026-11-27 '내지 한 장') 위에 놓이고, 그 안에서는 본문 종이와 먹이다.
 * 책이 바뀌면 제목 요소는 그대로 두고 내용만 바꾼다(포커스가 남는다). 지나간 책의 글은 장식으로 잠깐 남아 사라진다.
 */
export function BookPage({
  books,
  currentIndex,
  affiliations = allAffiliations,
  spread = 0,
  maxSpread = 0,
  preview = NO_PREVIEW,
  onSpread,
  onPeek,
  pile = false,
  storeEnd = false,
  logos = STORE_LOGOS,
  onGo,
  marked,
  blurbs = allBlurbs,
  notes = allNotes,
  tocs = allTocs,
  intros = allIntros,
  entrance = 'open',
  leaving = false,
}: Props) {
  const book = books[currentIndex]
  // 떠 있는(덮인) 책 위에서 마우스 포인터가 멈추면 포인터 옆에 "읽어 보기"가 나온다(2026-12-07. `chrome/PointerHint.tsx`. 터치에는 없다)
  const tip = usePointerHint(READ_HINT)
  const dropTip = tip.drop
  // 책이 펼쳐지거나 닫히거나 다른 권으로 넘어가면 거둔다(포인터가 다시 움직여 멈추면 새로 나온다)
  useEffect(() => {
    dropTip()
  }, [spread > 0, leaving, currentIndex])
  // 미리보기가 끝난 면(빈 종이) 위에서 멈추면 같은 안내 글로 "이어서 읽기"가 나온다(2026-12-08 편집자 요청: 면에 적던 낱말을 없애고 "읽어 보기"처럼. 같은 훅이라 빠르기·상자가 같다)
  const endTip = usePointerHint(PREVIEW_END_LABEL)
  const dropEndTip = endTip.drop
  useEffect(() => {
    dropEndTip()
  }, [spread, leaving, currentIndex])
  // 펼친 책의 면 위에서 포인터가 위쪽·아래쪽 어디에 있는지 알린다(터치는 올려 둘 수 없으니 뺀다)
  const peekOn = (side: 'left' | 'right') => ({
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'touch') return
      const box = e.currentTarget.getBoundingClientRect()
      onPeek?.({
        side,
        corner: e.clientY - box.top < box.height / 2 ? 'top' : 'bottom',
      })
    },
    onPointerLeave: () => onPeek?.(null),
  })

  // 종이 더미의 옆면(배 쪽의 띠): 포인터의 가로 자리가 더미의 깊이다(쪽에 가까운 쪽 = 맨 위 장, 바깥 끝 = 맨 아래 장)
  const share = pileShare(spread, preview)
  const depthAt = (side: 'left' | 'right', e: { clientX: number; currentTarget: HTMLElement }) => {
    const box = e.currentTarget.getBoundingClientRect()
    if (box.width <= 0) return 0
    const along = side === 'right' ? e.clientX - box.left : box.right - e.clientX
    // 양옆의 덧댄 폭은 깊이에 넣지 않는다(쪽 쪽의 덧댄 곳 = 맨 위 장, 바깥의 덧댄 곳 = 맨 아래 장)
    const band = Math.max(1, box.width - EDGE_PAD * 2)
    return Math.round(Math.min(1, Math.max(0, (along - EDGE_PAD) / band)) * 100) / 100
  }
  const edgeOn = (side: 'left' | 'right') => {
    const empty = side === 'right' ? spread >= maxSpread : spread <= 1
    return {
      'aria-disabled': empty || undefined,
      style: { '--pile': side === 'right' ? 1 - share : share } as CSSProperties,
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        if (e.pointerType === 'touch' || empty) return
        const depth = depthAt(side, e)
        onPeek?.({ side, corner: 'bottom', depth })
      },
      onPointerLeave: () => onPeek?.(null),
      onClick: (e: MouseEvent<HTMLElement>) => {
        if (empty) return
        // 키보드(detail 0)는 깊이가 없다: 정해 둔 만큼 건너뛴다
        const to = e.detail === 0 ? clampSpread(spread + (side === 'right' ? EDGE_KEY_STEP : -EDGE_KEY_STEP), preview) : pileTarget(side, depthAt(side, e), spread, preview)
        onSpread?.(Math.max(1, to))
      },
    }
  }

  // 책이 바뀌면: 지나간 책을 장식(ghost)으로 남기고, 글이 들어오는 움직임을 다시 튼다(turns의 홀짝으로 이름을 바꾼다)
  const [shown, setShown] = useState(currentIndex)
  const [ghost, setGhost] = useState<number | null>(null)
  const [turns, setTurns] = useState(0)
  if (shown !== currentIndex) {
    setGhost(shown)
    setShown(currentIndex)
    setTurns(turns + 1)
  }
  useEffect(() => {
    if (ghost === null) return
    const id = setTimeout(() => setGhost(null), GHOST_MS)
    return () => clearTimeout(id)
  }, [ghost, turns])

  // 책이 바뀌면 한 번 알린다(포커스는 그대로라 아무것도 읽히지 않는다). 열릴 때는 제목으로 포커스가 가며 읽힌다
  const label = `${book.no}권 ${book.title}`
  const [announcement, setAnnouncement] = useState('')
  const announced = useRef(label)
  useEffect(() => {
    if (announced.current === label) return
    announced.current = label
    setAnnouncement(label)
  }, [label])

  const enter = turns === 0 ? entrance : turns % 2 ? 'turn-a' : 'turn-b'

  // 내지 한 장: 글은 종이 안의 상자에서만 스크롤된다. 책이 바뀌면 종이의 맨 위에서 다시 읽는다
  const scroller = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0
  }, [currentIndex])

  return (
    <section
      className="bookpage"
      aria-labelledby="bookpage-title"
      data-entrance={entrance}
      data-leaving={leaving || undefined}
      inert={leaving}
      aria-hidden={leaving || undefined}
    >
      <div className="sr-only" role="status" aria-atomic="true">
        {announcement}
      </div>
      {onSpread && (
        <>
          {/* 책 위의 누르는 자리(그림은 캔버스가 그린다): 덮인 책을 누르면 펼치고, 펼친 책의 오른쪽 면은 다음 장, 왼쪽 면은 이전 장 */}
          <div
            className="bookpage__hits"
            role="group"
            aria-label="책 펼쳐 보기"
            data-open={spread > 0 || undefined}
            style={{ '--cover-aspect': book.coverAspect, '--spine-aspect': book.spineAspect } as CSSProperties}
          >
            {spread === 0 ? (
              <button
                type="button"
                className="bookpage__hit bookpage__hit--book"
                aria-label="펼쳐 보기"
                onClick={() => {
                  tip.drop()
                  onSpread(1)
                }}
                onPointerMove={(e) => {
                  if (e.pointerType === 'mouse') tip.rest(e.clientX, e.clientY)
                }}
                onPointerDown={tip.drop}
                onPointerLeave={tip.drop}
              />
            ) : (
              <>
                <button
                  type="button"
                  className="bookpage__hit bookpage__hit--left"
                  aria-label={spread === 1 ? '덮기' : '이전 장'}
                  onClick={() => onSpread(spread - 1)}
                  {...peekOn('left')}
                />
                <button
                  type="button"
                  className="bookpage__hit bookpage__hit--right"
                  aria-label="다음 장"
                  aria-disabled={spread >= maxSpread || undefined}
                  onClick={spread >= maxSpread ? undefined : () => onSpread(spread + 1)}
                  {...peekOn('right')}
                />
              </>
            )}
            {pile && spread > 0 && (
              <>
                <button type="button" className="bookpage__hit bookpage__edge bookpage__edge--left" aria-label="앞쪽으로 건너뛰기" {...edgeOn('left')} />
                <button type="button" className="bookpage__hit bookpage__edge bookpage__edge--right" aria-label="뒤쪽으로 건너뛰기" {...edgeOn('right')} />
              </>
            )}
            {/* 미리보기가 끝난 면: 빈 종이 위에 한 줄만 적는다. 면 전체가 교보문고의 그 책 페이지로 가는 링크이고(글자 없음, 이름은 `이어서 읽기`), 그 위에서 포인터가 멈추면 포인터 옆에 `이어서 읽기`가 나온다(마지막 장이 다 넘어온 뒤에 나타난다) */}
            {storeEnd && spread > 0 && spread >= maxSpread && (
              <div className="bookpage__end">
                <p className="bookpage__end-note">{PREVIEW_END_NOTE}</p>
                <a
                  className="bookpage__end-link"
                  href={kyoboUrl(book)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={PREVIEW_END_LABEL}
                  onClick={endTip.drop}
                  onPointerMove={(e) => {
                    if (e.pointerType === 'mouse') endTip.rest(e.clientX, e.clientY)
                  }}
                  onPointerDown={endTip.drop}
                  onPointerLeave={endTip.drop}
                />
              </div>
            )}
            {/* 지금 펼쳐진 자리는 보조 기술에만 알린다 */}
            <span className="sr-only" role="status">
              {spread > 0 ? spreadLabel(spread, preview) : ''}
            </span>
          </div>
        </>
      )}
      {/* 책 아래의 권수 다이얼(서가의 하단 바와 같은 것). 선을 누르면 그 권의 책 페이지로 간다 */}
      {tip.node}
      {endTip.node}
      <VolumeDial className="bookpage__dial" books={books} currentIndex={currentIndex} onGo={onGo} marked={marked} data-open={spread > 0 || undefined} />
      {/* 내지 한 장: 책 옆에 놓인 종이. 색은 책의 대표색이 아니라 종이와 먹이다(어느 권에서나 같다) */}
      <div className="bookpage__sheet">
        <div ref={scroller} className="bookpage__column">
          <div className="bookpage__text" data-enter={enter} style={accentOf(book)}>
            <Text
              book={book}
              blurb={blurbs[book.no]}
              affiliation={affiliations[book.no]}
              note={notes[book.no]}
              toc={tocs[book.no]}
              intro={intros[book.no]}
              heading
              logos={logos}
            />
          </div>
          {ghost !== null && (
            <div key={turns} className="bookpage__text bookpage__ghost" aria-hidden="true" inert style={accentOf(books[ghost])}>
              <Text
                book={books[ghost]}
                blurb={blurbs[books[ghost].no]}
                affiliation={affiliations[books[ghost].no]}
                note={notes[books[ghost].no]}
                toc={tocs[books[ghost].no]}
                intro={intros[books[ghost].no]}
                heading={false}
                logos={logos}
              />
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
