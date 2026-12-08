import type { ReactNode, Ref } from 'react'
import './chrome.css'

interface Props {
  children: ReactNode
  onClick?: () => void
  className?: string
  /**
   * 감춰 두는가(2026-12-08): 서가에는 같은 일을 하는 `분류로 보기`가 둘(왼쪽의 큰 글자·왼쪽 아래) 있고 한 번에 하나만 보인다.
   * 감춘 쪽은 자리에 남아 옅어지며(`data-off`) 누를 수도, 포커스할 수도, 읽힐 수도 없다
   */
  off?: boolean
  ref?: Ref<HTMLButtonElement>
  /** 책에 다 덮여 꺼졌는가(서가 왼쪽의 큰 글자만. 책이 다 지나간 뒤에 꺼진다: `chrome.css`의 `[data-covered]`) */
  covered?: boolean
}

/**
 * 서가 화면의 보기를 바꾸는 글자 버튼(2026-12-08 편집자 요청): 서가에서는 `분류로 보기`, 분류에서는 `서가로 보기`.
 * 대괄호·상자 없이 글자만 놓인다: 평소 연한 회색이다가 포인터를 올리거나 키보드 포커스가 오면 먹색이 된다
 * (모양은 `chrome.css`의 `.viewtoggle`). 서가의 `분류로 보기`는 왼쪽 여백의 큰 글자(`.stage__side-toggle`)와
 * 왼쪽 아래의 것 가운데 하나만 보인다(`chrome/sideToggle.ts`).
 */
export function ViewToggle({ children, onClick, className, off = false, ref, covered = false }: Props) {
  return (
    <button
      ref={ref}
      type="button"
      className={className ? `viewtoggle ${className}` : 'viewtoggle'}
      onClick={onClick}
      data-off={off || undefined}
      inert={off || undefined}
      aria-hidden={off || undefined}
      data-covered={covered || undefined}
    >
      {children}
    </button>
  )
}
