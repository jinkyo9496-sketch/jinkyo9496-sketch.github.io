import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { LayoutBook } from '../shelf/layout'
import { useShelfLayout } from '../shelf/useShelfLayout'
import { FIELDS_VIEW_LABEL } from './BottomBar'
import { sideToggleCenter, sideToggleCover } from './sideToggle'
import { ViewToggle } from './ViewToggle'

interface Props {
  books: readonly LayoutBook[]
  currentIndex: number
  /** 이 화면에서 보일 수 있는가(서가 화면이고, 책 페이지가 열려 있지 않고, 보기가 바뀌는 중이 아니다) */
  shown: boolean
  onOpenFields: () => void
  /** 글자가 조금이라도 보이는가가 바뀌었다(App이 왼쪽 아래의 `분류로 보기`를 감추고 꺼낸다) */
  onFit: (fits: boolean) => void
  /**
   * 평면 표지(CSS 서가)인가: 캔버스가 없어 글자가 책 밑에 깔리지 않는다. 그때는 덮인 부분을 잘라 책 뒤로 들어간 것처럼 보인다
   */
  flat?: boolean
}

/**
 * 서가 왼쪽의 `분류로 보기`(2026-12-08 편집자 요청): 책의 세로 가운데 높이, 1권일 때 비어 있는 왼쪽 여백(화면 여백 ~ 1권의 왼쪽 끝)의 한가운데에 놓인다(같은 날 편집자 "파란 선 한 가운데". `sideToggleCenter`). 글자의 크기·굵기는
 * 서가 위 표제 띠와 같다(같은 날 편집자 "위 도서 표제들과 비슷한 정도로". `chrome.css`의 `.stage__side-toggle`).
 * 평소 연한 회색, 포인터·키보드 포커스에서 먹색(`.viewtoggle`). 누르면 분류로 보기로 간다.
 * 글자는 서가 캔버스 밑에 깔린다: 권이 넘어가 책이 왼쪽으로 오면 글자가 책에 덮여 점점 사라지고, 완전히 덮이면 꺼지며
 * `onFit(false)`로 왼쪽 아래의 것이 나온다(같은 날 편집자 요청). 누름은 덮이지 않은 부분만 받는다(`--side-cover`).
 * 서가 칸과 같은 칸(`.stage`의 둘째 줄)을 덮는 판(`.stage__side`, 누름은 통과)을 재서 서가와 같은 배치(`useShelfLayout`)를
 * 얻고, 글의 자리와 맨 왼쪽 책의 왼쪽 끝을 견준다(`sideToggleCover`). 판정은 가운데 책이 펼쳐진 쉬는 배치로 한다.
 */
export function ShelfSideToggle({ books, currentIndex, shown, onOpenFields, onFit, flat = false }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const { viewportWidth, lift, slots } = useShelfLayout(ref, books, currentIndex, false)
  // 글자의 자리는 1권일 때의 배치로 정한다(권을 넘겨도 움직이지 않고, 넘어오는 책에 덮인다)
  const { slots: firstSlots } = useShelfLayout(ref, books, 0, false)
  const [size, setSize] = useState({ button: 0, pad: 0, pagePad: 0 })

  // 버튼의 폭·안쪽 여백과 화면 여백(--page-pad): 글꼴이 도착하거나 화면이 바뀌면 다시 잰다.
  // 자리(offsetLeft)는 재지 않는다: 가운데 맞춤(translate)은 offsetLeft에 잡히지 않으므로 아래에서 셈으로 얻는다
  useLayoutEffect(() => {
    const button = buttonRef.current
    const panel = ref.current
    if (!button || !panel) return
    const measure = () => {
      const next = {
        button: button.offsetWidth,
        pad: parseFloat(getComputedStyle(button).paddingLeft) || 0,
        pagePad: parseFloat(getComputedStyle(panel).getPropertyValue('--page-pad')) || 0,
      }
      setSize((prev) =>
        prev.button === next.button && prev.pad === next.pad && prev.pagePad === next.pagePad ? prev : next,
      )
    }
    measure()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    observer?.observe(button)
    observer?.observe(panel)
    return () => observer?.disconnect()
  }, [])

  const labelWidth = Math.max(0, size.button - 2 * size.pad)
  const center = sideToggleCenter({ firstSlots, viewportWidth, pagePad: size.pagePad, labelWidth })
  const label = { left: center - labelWidth / 2, right: center + size.button / 2 }
  const { fits, cover } = sideToggleCover({ slots, viewportWidth, labelLeft: label.left, labelRight: label.right })
  useLayoutEffect(() => onFit(fits), [fits, onFit])

  const on = fits && shown
  return (
    <div
      className="stage__side"
      ref={ref}
      data-flat={flat || undefined}
      style={{ '--side-lift': `${lift}px`, '--side-cover': `${cover}px`, '--side-center': `${center}px` } as CSSProperties}
    >
      <ViewToggle
        ref={buttonRef}
        className="stage__side-toggle"
        onClick={onOpenFields}
        off={!on}
        covered={!fits}
      >
        {FIELDS_VIEW_LABEL}
      </ViewToggle>
    </div>
  )
}
