import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { volumeNo } from '../data/books'
import { fieldBooks, type Field } from '../data/fields'

interface Props {
  /** 지금 가리키는 학문 */
  field: Field
  /** 표지를 눌렀다: 그 책의 번호와 누른 버튼(상세 창이 닫힐 때 포커스가 돌아올 자리) */
  onOpen?: (no: number, opener: HTMLElement) => void
}

/**
 * 가리키는 학문의 책을 앞표지 그림으로 나란히 보인다(움직임 없음, 넘치면 가로 스크롤).
 * WebGL로 책을 그릴 수 없거나 폭이 900px 미만일 때의 책 자리다(`fields3d/FieldBooks3D`의 대체).
 * 표지마다 버튼(이름 "N권 제목")이고 누르면 그 책의 상세 창이 열린다. 그림은 장식이라 alt를 비우고,
 * 표지 아래에 번호·제목·저자를 작은 글자로 적는다.
 */
export function FieldCovers({ field, onOpen }: Props) {
  const listRef = useRef<HTMLOListElement>(null)
  // 저자 화면에 내려갈 때 표지를 내릴 양(2026-12-08): 서가 칸의 책 아랫선 − 첫 표지의 아랫선(`fields.css`의 --fcovers-drop).
  // 두 칸은 같은 자리에 겹쳐 있어 화면 틀이 움직여도 차이는 같다. 이미 내려 둔 동안(저자 화면에서 창 크기를 바꿨다)에는
  // 지금 내려 둔 양(움직이는 중이면 그 순간의 값)을 빼고 잰다
  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) return
    const measure = () => {
      const moved = parseFloat(getComputedStyle(list).translate.split(' ')[1] ?? '') || 0
      const shelf = document.querySelector<HTMLElement>('.screen--shelf .shelf')
      const cover = list.querySelector<HTMLElement>('.fcovers__cover')
      const bookH = parseFloat(shelf?.style.getPropertyValue('--book-h') ?? '')
      if (!shelf || !cover || !(bookH > 0)) return
      const lift = parseFloat(shelf.style.getPropertyValue('--lift')) || 0
      const box = shelf.getBoundingClientRect()
      const shelfBottom = box.top + box.height / 2 + bookH / 2 - lift
      list.style.setProperty('--fcovers-drop', `${Math.round(shelfBottom - (cover.getBoundingClientRect().bottom - moved))}px`)
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [field])
  return (
    <ol ref={listRef} className="fcovers" aria-label={`${field.name}의 책`}>
      {fieldBooks(field).map((book) => (
        <li key={book.no} className="fcovers__item" data-no={book.no}>
          <button
            type="button"
            className="fcovers__book"
            aria-label={`${book.no}권 ${book.title}`}
            style={{ '--aspect': book.coverAspect } as CSSProperties}
            onClick={(e) => onOpen?.(book.no, e.currentTarget)}
          >
            <span className="fcovers__cover">
              <img src={book.images.front} alt="" width={300} height={Math.round(300 / book.coverAspect)} decoding="async" draggable={false} />
            </span>
            <span className="fcovers__no">{volumeNo(book.no)}</span>
            <span className="fcovers__title">{book.title}</span>
            <span className="fcovers__author">{book.author}</span>
          </button>
        </li>
      ))}
    </ol>
  )
}
