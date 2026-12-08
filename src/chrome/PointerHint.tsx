import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** 서가의 정면에 나온 책 위에서 나오는 글(누르면 책 페이지·상세 창이 열린다) */
export const SHELF_HINT = '자세히 보기'
/** 책 페이지의 떠 있는(덮인) 책 위에서 나오는 글(누르면 펼쳐진다) */
export const READ_HINT = '읽어 보기'

/**
 * 박자와 자리. 멈춤·글자가 찍히는 간격·손떨림·포인터와의 사이는 저자 화면의 안내 글(`authors/layout.ts`의 `AUTHORS.hint*`)과 같다.
 * 다른 것은 하나: 글이 들어갈 폭 `roomPx`는 글이 짧아 124(저자 화면은 144)
 */
export const POINTER_HINT = {
  /** 포인터가 이만큼(ms) 멈춰 있으면 나온다 */
  stillMs: 250,
  /** 한 글자가 나오는 간격(ms). 처음의 35ms에서 두 배로 늘렸다: 글이 대여섯 자로 짧아 35ms면 0.14~0.175초 만에 끝나 타이핑으로 보이지 않는다(2026-12-07 편집자 요청). "자세히 보기" 0.35초, "읽어 보기" 0.28초. 저자 화면도 같은 날 이 값으로 맞췄다 */
  charMs: 70,
  /** 나온 뒤 이만큼(px)의 손떨림은 그대로 둔다 */
  slackPx: 4,
  /** 포인터와 글 사이(px) */
  gapPx: 14,
  /** 글과 상자가 차지하는 폭의 어림(px): 오른쪽에 이만큼 없으면 왼쪽에 놓는다 */
  roomPx: 124,
} as const

type Hint = { x: number; y: number; left: boolean; id: number }

/**
 * 포인터 옆의 안내 글(2026-12-07 편집자 요청: 저자 화면의 "강의 들으러 가기"와 같은 것을 서가의 정면 책과 책 페이지의 책에).
 * 마우스 포인터가 멈추면 바로 오른쪽에 `text`가 한 글자씩 찍히듯 나온다. 움직이면 거두고, 다시 멈추면 그 자리에서 다시 나온다.
 * 쓰는 쪽은 포인터가 그 책 위에서 움직일 때마다 `rest(clientX, clientY)`를, 벗어나거나 누르면 `drop()`을 부르고 `node`를 그린다.
 * 글은 화면 좌표에 고정되고(`body`에 붙인다: 옮겨진 화면 틀 안에서는 `position: fixed`가 어긋난다) 장식이다(`aria-hidden`. 읽기 도구에는 그 책의 버튼이 있다: 서가는 "N권 제목", 책 페이지는 "펼쳐 보기").
 */
export function usePointerHint(text: string): { rest: (x: number, y: number) => void; drop: () => void; node: ReactNode } {
  const [hint, setHint] = useState<Hint | null>(null)
  const still = useRef<{ timer: ReturnType<typeof setTimeout> | undefined; x: number; y: number; n: number }>({ timer: undefined, x: 0, y: 0, n: 0 })
  useEffect(() => () => clearTimeout(still.current.timer), [])

  const drop = () => {
    clearTimeout(still.current.timer)
    still.current.timer = undefined
    setHint(null)
  }
  const rest = (x: number, y: number) => {
    const s = still.current
    if (hint && Math.hypot(x - s.x, y - s.y) <= POINTER_HINT.slackPx) return
    clearTimeout(s.timer)
    if (hint) setHint(null)
    s.x = x
    s.y = y
    s.timer = setTimeout(() => {
      const width = window.innerWidth
      setHint({ x, y, left: width > 0 && x + POINTER_HINT.gapPx + POINTER_HINT.roomPx > width, id: ++s.n })
    }, POINTER_HINT.stillMs)
  }

  const node = hint
    ? createPortal(
        <span
          key={hint.id}
          className="phint"
          aria-hidden="true"
          data-side={hint.left ? 'left' : 'right'}
          style={{ left: hint.x, top: hint.y, '--hint-gap': `${POINTER_HINT.gapPx}px`, '--hint-step': `${POINTER_HINT.charMs}ms` } as CSSProperties}
        >
          {[...text].map((ch, i) => (
            <span key={i} style={{ '--i': i } as CSSProperties}>
              {ch}
            </span>
          ))}
        </span>,
        document.body,
      )
    : null

  return { rest, drop, node }
}
