import { useEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { TABBED_ATTR } from '../app/tabbing'
import { affiliations } from '../data/affiliations'
import { authorPhotos, type AuthorPhoto } from '../data/authorPhotos'
import { books, volumeNo } from '../data/books'
import { AUTHORS, flowStep, glideStep, stepTarget, wrap } from './layout'
import '../app/fonts.css'
import './authors.css'

/** 끊김 없이 돌게 같은 사진을 한 벌 더 그린다(둘째 벌은 장식) */
const COPIES = 2

/** 문구(2026-12-04 편집자 요청: 큰 문구 "듣는 서가명강", 작은 문구는 유튜브로 보는 서가명강을 알리는 글. 세 줄로 잡아 큰 문구의 오른쪽에 붙여 둔다. 서체는 Pretendard: 사이트 기본) */
export const AUTHORS_COPY = {
  title: '듣는 서가명강',
  lead: ['책장을 덮은 뒤에도 강의는 이어집니다.', '서가명강 유튜브에서 저자의 목소리로,', '책에 담긴 이야기를 다시 만나 보세요.'],
} as const

/** 사진 위에서 포인터가 멈추면 포인터 바로 오른쪽에 타이핑되듯 나오는 글(2026-12-07 편집자 지정) */
export const AUTHORS_HINT = '강의 들으러 가기'

const labelOf = (photo: AuthorPhoto) => {
  const book = books.find((b) => b.no === photo.no)
  return book ? `${book.no}권 ${book.title}, ${book.author}` : `${photo.no}권`
}

/** 키보드로 온 포커스인가(마우스로 누른 포커스에는 사진을 옮기지 않는다): Tab을 쓰는 중이라는 표시(`app/tabbing.ts`)나 브라우저의 `:focus-visible` */
const keyFocus = (el: Element) => {
  if (document.documentElement.hasAttribute(TABBED_ATTR)) return true
  try {
    return el.matches(':focus-visible')
  } catch {
    return false
  }
}

/** 사진에 적는 책과 저자: 도서명(권 번호는 위 첨자), 그 아래에 소속과 이름. 문장의 반대편에 놓는다 */
function Credit({ photo }: { photo: AuthorPhoto }) {
  const book = books.find((b) => b.no === photo.no)
  if (!book) return null
  const affiliation = affiliations[book.no]
  return (
    <p className="authors__credit" data-side={photo.side === 'left' ? 'right' : 'left'} style={{ '--credit-top': `${photo.creditTop}%`, ...(photo.creditWidth ? { '--credit-w': `${photo.creditWidth}%` } : {}), ...(photo.creditInset ? { '--credit-x': `${photo.creditInset}%` } : {}) } as CSSProperties}>
      <span className="authors__book">
        {book.title}
        <sup>{volumeNo(book.no)}</sup>
      </span>
      <span className="authors__by">{affiliation ? `${affiliation} ${book.author}` : book.author}</span>
    </p>
  )
}

interface Props {
  /** 이 화면이 보이는가: 보이는 동안에만 흐른다 */
  active: boolean
  photos?: readonly AuthorPhoto[]
}

/**
 * 서가 아래 저자 화면(2026-12-04 편집자 요청): 문구 아래에 저자 사진이 한 줄로 천천히 왼쪽으로 흐른다.
 * - 마우스 포인터를 올리면 흐름이 멈추고, 그 사진이 커지며 옆의 사진을 살짝 밀어낸다(`data-push`, 모양은 `authors.css`).
 * - 사진 줄을 좌우로 끌면 그만큼 넘어간다. `<` `>`는 한 장씩 넘긴다. 손을 떼면 다시 흐른다(다이얼은 넣었다가 같은 날 뺐다).
 * - 사진을 누르면 그 저자의 유튜브 영상이 새 창으로 열린다(2026-12-07 편집자 요청. `authorPhotos.ts`의 `video`). 끌어서 넘긴 뒤의 클릭은 열지 않는다.
 * - 사진 위에서 마우스 포인터가 멈춰 있으면(`hintStillMs`) 포인터 바로 오른쪽에 `AUTHORS_HINT`가 한 글자씩 빠르게 나온다. 포인터가 움직이면 거두고, 다시 멈추면 그 자리에서 다시 나온다(장식: 링크의 이름이 같은 뜻을 전한다).
 * 사진마다 빈 쪽에 그 책의 문장을 얹고(`authorPhotos.ts`의 `quote`·`side`), 반대편의 배경 자리(사진마다 고른 높이·폭: `creditTop`·`creditWidth`)에 책 제목과 저자를 적는다(`Credit`).
 * 자리는 App이 재서 넣는 `--authors-*`(`layout.ts`)를 CSS가 쓴다. 흐른 거리는 여기서 `--authors-flow`로 넣는다.
 */
export function Authors({ active, photos = authorPhotos }: Props) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [hovered, setHovered] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)
  /** 포인터 옆의 안내 글: 사진 줄 칸(`.authors__strip`) 안의 자리(px). `id`가 바뀌면 처음부터 다시 타이핑된다 */
  const [hint, setHint] = useState<{ x: number; y: number; left: boolean; id: number } | null>(null)
  const stripRef = useRef<HTMLDivElement>(null)
  const still = useRef<{ timer: ReturnType<typeof setTimeout> | undefined; x: number; y: number; n: number }>({ timer: undefined, x: 0, y: 0, n: 0 })
  const dropHint = () => {
    clearTimeout(still.current.timer)
    still.current.timer = undefined
    setHint(null)
  }
  // 화면을 떠나면 올려 둔 것도 거둔다
  if (!active && hovered !== null) setHovered(null)
  if (!active && hint !== null) setHint(null)
  useEffect(() => {
    if (!active) clearTimeout(still.current.timer)
    return () => clearTimeout(still.current.timer)
  }, [active])
  /** 키보드 포커스가 온 사진(링크): 그동안 흐름을 멈추고 그 사진을 줄의 맨 앞으로 데려온다 */
  const [focused, setFocused] = useState<number | null>(null)
  const flowing = active && hovered === null && focused === null && !dragging

  /** 흐른 거리(px, 0 이상 한 바퀴 미만)와 넘겨 갈 자리(없으면 흐른다), 사진 한 장의 간격 */
  const offset = useRef(0)
  const target = useRef<number | null>(null)
  const pitch = useRef(0)
  const held = useRef({ hovered: false, dragging: false })
  held.current = { hovered: hovered !== null || focused !== null, dragging }

  useEffect(() => {
    if (!active) return
    const track = trackRef.current
    if (!track) return
    let last: number | null = null
    let id = requestAnimationFrame(function frame(now) {
      const [first, second] = track.children as unknown as HTMLElement[]
      // 사진 한 장의 간격(폭 + 틈): 화면에서 잰다(창 크기가 바뀌면 따라간다). 잴 수 없으면(jsdom) 흐르지 않는다
      pitch.current = first && second ? second.offsetLeft - first.offsetLeft : 0
      const loop = pitch.current * photos.length
      const dt = last === null ? 0 : now - last
      last = now
      if (!held.current.dragging) {
        if (target.current !== null) {
          offset.current = glideStep(offset.current, target.current, dt)
          if (offset.current === target.current) {
            offset.current = wrap(offset.current, loop)
            target.current = null
          }
        } else if (!held.current.hovered) {
          offset.current = flowStep(offset.current, dt, pitch.current, loop)
        }
      }
      track.style.setProperty('--authors-flow', `${-wrap(offset.current, loop)}px`)
      id = requestAnimationFrame(frame)
    })
    return () => cancelAnimationFrame(id)
  }, [active, photos.length])

  const step = (dir: 1 | -1) => {
    target.current = stepTarget(target.current ?? offset.current, pitch.current, dir)
  }

  /** 링크에 키보드 포커스가 왔다: 흐름을 멈추고(위의 `focused`), 그 사진의 왼쪽 끝이 줄의 맨 앞에 오게 가까운 쪽으로 넘긴다 */
  const bringToFront = (at: number) => {
    setFocused(at)
    const loop = pitch.current * photos.length
    if (loop <= 0) return
    let delta = wrap(at * pitch.current - offset.current, loop)
    if (delta > loop / 2) delta -= loop
    target.current = offset.current + delta
  }

  /** 끌기: 가로로 `dragStartPx`를 넘게 움직이면 그때부터 사진 줄이 손을 따라온다 */
  const drag = useRef<{ pointerId: number; x: number; from: number; on: boolean } | null>(null)
  /** 방금 누름이 끌기였는가: 끌고 난 뒤의 클릭은 사진의 링크를 열지 않는다 */
  const dragged = useRef(false)
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    dragged.current = false
    dropHint()
    drag.current = { pointerId: e.pointerId, x: e.clientX, from: offset.current, on: false }
  }
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.pointerId !== e.pointerId) return
    const dx = e.clientX - d.x
    if (!d.on) {
      if (Math.abs(dx) < AUTHORS.dragStartPx) return
      d.on = true
      dragged.current = true
      d.from = offset.current
      d.x = e.clientX
      target.current = null
      setDragging(true)
      e.currentTarget.setPointerCapture?.(e.pointerId)
      return
    }
    offset.current = d.from - dx
  }
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId !== e.pointerId) return
    drag.current = null
    setDragging(false)
  }

  const onClickCapture = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (!dragged.current) return
    dragged.current = false
    e.preventDefault()
    e.stopPropagation()
  }

  const overMouse = (e: ReactPointerEvent) => e.pointerType === 'mouse'
  /** 사진 위에서 포인터가 움직였다: 안내 글을 거두고, 멈추기를 기다린다 */
  const onRest = (e: ReactPointerEvent) => {
    if (!overMouse(e) || !active || drag.current) return
    const { clientX: x, clientY: y } = e
    const s = still.current
    if (hint && Math.hypot(x - s.x, y - s.y) <= AUTHORS.hintSlackPx) return
    clearTimeout(s.timer)
    if (hint) setHint(null)
    s.x = x
    s.y = y
    s.timer = setTimeout(() => {
      const box = stripRef.current?.getBoundingClientRect()
      if (!box) return
      setHint({ x: x - box.left, y: y - box.top, left: x - box.left + AUTHORS.hintGapPx + AUTHORS.hintRoomPx > box.width && box.width > 0, id: ++s.n })
    }, AUTHORS.hintStillMs)
  }
  const items = Array.from({ length: COPIES }, (_, copy) => photos.map((photo, i) => ({ photo, copy, at: copy * photos.length + i }))).flat()

  return (
    <section className="authors" aria-labelledby="authors-title">
      <div className="authors__copy">
        <h1 id="authors-title" className="authors__title authors__anchor" tabIndex={-1}>
          {AUTHORS_COPY.title}
        </h1>
        <p className="authors__lead">
          {AUTHORS_COPY.lead.map((line) => (
            <span key={line}>{line} </span>
          ))}
        </p>
      </div>
      <div className="authors__strip" ref={stripRef}>
        <div
          ref={trackRef}
          className="authors__track"
          data-flowing={flowing ? '' : undefined}
          data-dragging={dragging ? '' : undefined}
          style={{ '--authors-scale': AUTHORS.hoverScale, '--authors-hover': `${AUTHORS.hoverMs}ms` } as CSSProperties}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onClickCapture={onClickCapture}
        >
          {items.map(({ photo, copy, at }) => (
            <div
              key={at}
              className="authors__item"
              aria-hidden={copy > 0 || undefined}
              data-push={hovered === null || dragging ? undefined : at === hovered ? 'self' : at < hovered ? 'before' : 'after'}
              onPointerEnter={(e) => {
                if (overMouse(e) && active) setHovered(at)
                onRest(e)
              }}
              onPointerMove={onRest}
              onPointerLeave={(e) => {
                if (!overMouse(e)) return
                setHovered((now) => (now === at ? null : now))
                dropHint()
              }}
            >
              <img className="authors__photo" src={photo.src} alt={copy > 0 ? '' : labelOf(photo)} draggable={false} decoding="async" />
              {/* 사진의 빈 쪽에 놓는 책 속 문장: 그 자리는 살짝 어둡게 깔아 글이 묻히지 않게 한다(authors.css) */}
              <p className="authors__quote" data-side={photo.side}>
                <span className="authors__lines">
                  {photo.quote.map((line) => (
                    <span key={line}>{line} </span>
                  ))}
                </span>
              </p>
              {/* 문장의 반대편, 사람이 없는 배경 자리: 책 제목(위 첨자로 권 번호) / 저자의 소속과 이름 */}
              <Credit photo={photo} />
              {/* 사진 전체를 덮는 링크: 누르면 그 저자의 영상이 새 창으로. 둘째 벌은 장식이라 탭 순서에서 뺀다 */}
              <a className="authors__link" href={photo.video} target="_blank" rel="noopener noreferrer" aria-label={`${labelOf(photo)} 영상 보기(새 창)`} tabIndex={copy > 0 ? -1 : undefined} draggable={false} onFocus={(e) => keyFocus(e.currentTarget) && bringToFront(at)} onBlur={() => setFocused(null)} />
            </div>
          ))}
        </div>
        {hint && (
          <span
            key={hint.id}
            className="authors__hint"
            aria-hidden="true"
            data-side={hint.left ? 'left' : 'right'}
            style={{ left: hint.x, top: hint.y, '--hint-gap': `${AUTHORS.hintGapPx}px`, '--hint-step': `${AUTHORS.hintCharMs}ms` } as CSSProperties}
          >
            {[...AUTHORS_HINT].map((ch, i) => (
              <span key={i} style={{ '--i': i } as CSSProperties}>
                {ch}
              </span>
            ))}
          </span>
        )}
        <button type="button" className="authors__prev" aria-label="이전 사진" onClick={() => step(-1)} />
        <button type="button" className="authors__next" aria-label="다음 사진" onClick={() => step(1)} />
      </div>
    </section>
  )
}
