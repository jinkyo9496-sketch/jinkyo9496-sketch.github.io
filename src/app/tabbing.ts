/**
 * Tab으로 다니는 중인가를 문서에 적어 둔다(`:root[data-tabbed]`). 책의 포커스 테두리(2px 먹 네모)가 이것을 본다.
 *
 * 까닭(2026-11-27 편집자 요청): 브라우저의 `:focus-visible`은 키를 한 번이라도 누른 뒤의 포커스에 켜진다.
 * 그래서 마우스로 책을 누른 뒤 ←/→로 넘기거나, Esc로 책 페이지를 닫아 포커스가 책으로 돌아오면
 * Tab으로 다니지 않았는데도 책에 네모가 보였다. 책의 테두리는 Tab을 누른 뒤에만, 포인터를 쓰기 전까지만 그린다.
 * 서가에서는 포커스가 늘 가운데 책에 있어, 테두리가 없어도 ←/→·Enter가 어느 책에 듣는지 화면이 말해 준다.
 */
export const TABBED_ATTR = 'data-tabbed'

/** 지켜보기 시작한다. 돌려주는 함수는 그만두고 표시를 지운다 */
export function watchTabbing(): () => void {
  const root = document.documentElement
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Tab') root.setAttribute(TABBED_ATTR, '')
  }
  const onPointer = () => root.removeAttribute(TABBED_ATTR)
  window.addEventListener('keydown', onKey, true)
  window.addEventListener('pointerdown', onPointer, true)
  return () => {
    window.removeEventListener('keydown', onKey, true)
    window.removeEventListener('pointerdown', onPointer, true)
    root.removeAttribute(TABBED_ATTR)
  }
}
