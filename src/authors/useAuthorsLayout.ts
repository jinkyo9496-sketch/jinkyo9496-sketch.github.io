import { useLayoutEffect, useMemo, useState, type RefObject } from 'react'
import { authorsLayoutFor, authorsStyle, type AuthorsLayout } from './layout'

const same = (a: AuthorsLayout | null, b: AuthorsLayout | null) =>
  a === b ||
  (a !== null && b !== null && a.shift === b.shift && a.top === b.top && a.height === b.height && a.lift === b.lift && a.squeeze === b.squeeze)

/** 헤더를 재지 못했을 때의 높이(px): `index.css`의 `--header-h` */
const HEADER_H = 56

/**
 * 서가 아래 저자 화면의 자리(`layout.ts`)를 화면에서 재서 CSS 변수로 돌려준다(App이 `.app`에 넣는다). `intro/usePeek.ts`와 같은
 * 방식이다: 서가 칸(`.screen--shelf .shelf`)의 자리와 높이를 서가 화면 기준으로 재고, 창 크기가 바뀌면 다시 잰다.
 * 잴 수 없으면(jsdom) 빈 객체(CSS의 기본값으로 놓인다).
 */
export function useAuthorsLayout(rootRef: RefObject<HTMLElement | null>, books: readonly { coverAspect: number }[]) {
  const coverAspect = useMemo(() => Math.max(0, ...books.map((b) => b.coverAspect)), [books])
  const [layout, setLayout] = useState<AuthorsLayout | null>(null)
  useLayoutEffect(() => {
    const root = rootRef.current
    const screen = root?.querySelector<HTMLElement>('.screen--shelf')
    if (!root || !screen) return
    const measure = () => {
      // 서가 칸은 그리는 방식이 바뀌면 다른 요소가 된다(빈 칸 → WebGL → CSS): 잴 때마다 다시 찾는다
      const row = screen.querySelector<HTMLElement>('.shelf')
      const next =
        row && row.clientHeight > 0
          ? authorsLayoutFor({
              rowTop: row.getBoundingClientRect().top - screen.getBoundingClientRect().top,
              rowHeight: row.clientHeight,
              viewportWidth: window.innerWidth,
              viewportHeight: window.innerHeight,
              coverAspect,
              headerHeight: root.querySelector<HTMLElement>('.header')?.offsetHeight || HEADER_H,
            })
          : null
      setLayout((prev) => (same(prev, next) ? prev : next))
    }
    measure()
    window.addEventListener('resize', measure)
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    observer?.observe(screen)
    return () => {
      window.removeEventListener('resize', measure)
      observer?.disconnect()
    }
  }, [rootRef, coverAspect])
  return useMemo(() => authorsStyle(layout), [layout])
}
