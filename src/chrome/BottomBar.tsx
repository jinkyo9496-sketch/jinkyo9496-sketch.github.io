import type { Book } from '../data/books'
import { ViewToggle } from './ViewToggle'
import { VolumeDial } from './VolumeDial'

interface Props {
  books: readonly Book[]
  currentIndex: number
  /** 다이얼의 선을 눌렀다: 그 권으로(books의 순번) */
  onGo: (index: number) => void
  /** 가려져 있는가(책 페이지가 열려 있는 동안): 포커스·클릭·읽기에서 뺀다 */
  hidden?: boolean
  /** 왼쪽 끝의 `분류로 보기`를 눌렀다(2026-12-08). 없으면 버튼을 그리지 않는다 */
  onOpenFields?: () => void
  /**
   * `분류로 보기`를 감추는가(2026-12-08 편집자 요청): 서가 왼쪽 여백에 큰 `분류로 보기`가 보이는 동안에는 이것이 없다
   * (`chrome/ShelfSideToggle`). 자리에 남아 옅어진다
   */
  viewOff?: boolean
}

/** 보기를 바꾸는 버튼의 글(분류로 보기에서는 같은 자리에 `fields/Fields`의 `서가로 보기`가 있다) */
export const FIELDS_VIEW_LABEL = '분류로 보기'

/**
 * 서가의 하단 바: 가운데에 권수 다이얼(끌지 않아도 모든 책에 닿을 수 있다), 왼쪽 끝에 `분류로 보기`(2026-12-08 편집자 요청:
 * 학제별 분류를 서가 화면의 다른 보기로 연다. 대괄호 없는 연한 회색 글자 버튼).
 * 지금 책의 이름은 타이틀 띠와 보이지 않는 제목·알림이 전한다.
 * 전의 `[ 학제별 분류 ]` 버튼은 2026-11-24에 없앴었다. 아래 화면(저자 화면)으로는 휠·↓·PageDown·세로 쓸기로 간다.
 */
export function BottomBar({ books, currentIndex, onGo, hidden = false, onOpenFields, viewOff = false }: Props) {
  return (
    <footer className="bar" inert={hidden} aria-hidden={hidden || undefined}>
      {onOpenFields && (
        <ViewToggle className="bar__view" onClick={onOpenFields} off={viewOff}>
          {FIELDS_VIEW_LABEL}
        </ViewToggle>
      )}
      <VolumeDial className="bar__dial" books={books} currentIndex={currentIndex} onGo={onGo} />
    </footer>
  )
}
