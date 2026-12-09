import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { BracketButton } from '../chrome/BracketButton'
import '../chrome/chrome.css'
import '../app/fonts.css'
import { watchTabbing } from '../app/tabbing'
import { pageColorsFor } from '../data/bookColors'
import { books, volumeNo } from '../data/books'
import { quotes as allQuotes, type Quote } from '../data/quotes'
import {
  REVIEW_STORAGE_KEY,
  exportDropped,
  keptPerBook,
  parseDropped,
  pruneDropped,
  quoteKey,
  serializeDropped,
  stepReview,
  toggleDropped,
} from './reviewState'
import './reviewScreen.css'

interface Props {
  /** 테스트용 */
  list?: readonly Quote[]
  storage?: Pick<Storage, 'getItem' | 'setItem'>
}

function readStorage(storage: Props['storage']): Pick<Storage, 'getItem' | 'setItem'> | null {
  if (storage) return storage
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/**
 * 문장 거르기 화면(개발 서버의 `?quotes=review`, 2026-12-09 편집자 요청).
 * 문장을 한 장씩, 웰컴의 주크박스와 같은 서체(고운 돋움)로 그 책의 바탕색 위에 보인다.
 * ←/→로 넘기고 X(또는 `[ 빼기 ]`)로 빼거나 되살린다. 고른 것은 브라우저에 남고, `[ 목록 보기 ]`가 내보낼 글을 보인다.
 */
export function QuoteReview({ list = allQuotes, storage }: Props) {
  const store = readStorage(storage)
  const [dropped, setDropped] = useState<Set<string>>(() => pruneDropped(parseDropped(store?.getItem(REVIEW_STORAGE_KEY) ?? null), list))
  const [at, setAt] = useState(0)
  const [onlyDropped, setOnlyDropped] = useState(false)
  const [showList, setShowList] = useState(false)

  // `[ ]` 버튼의 포커스 링은 Tab을 썼을 때만 그린다(chrome.css): 사이트에서는 App이 켜는 표시를 여기서도 켠다
  useEffect(() => watchTabbing(), [])

  useEffect(() => {
    store?.setItem(REVIEW_STORAGE_KEY, serializeDropped(dropped))
  }, [store, dropped])

  const shown = useMemo(() => (onlyDropped ? list.filter((q) => dropped.has(quoteKey(q))) : list), [list, dropped, onlyDropped])
  const index = Math.min(at, Math.max(0, shown.length - 1))
  const quote = shown[index]
  const book = quote ? books.find((b) => b.no === quote.no) : undefined
  const isDropped = quote ? dropped.has(quoteKey(quote)) : false
  const kept = keptPerBook(list, dropped)
  const colors = quote ? pageColorsFor(quote.no) : null

  const step = (delta: number) => setAt((i) => stepReview(Math.min(i, Math.max(0, shown.length - 1)), delta, shown.length))
  const toggle = () => {
    if (quote) setDropped((d) => toggleDropped(d, quoteKey(quote)))
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      if (e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'ArrowLeft') step(-1)
      else if (e.key === 'Home') setAt(0)
      else if (e.key === 'End') setAt(Math.max(0, shown.length - 1))
      else if (e.key === 'x' || e.key === 'X' || e.key === 'Delete') toggle()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const style = colors ? ({ '--review-bg': colors.background, '--review-fg': colors.text } as CSSProperties) : undefined

  return (
    <main className="qreview" style={style}>
      <header className="qreview__head">
        <h1 className="qreview__name">문장 거르기</h1>
        <p className="qreview__count" aria-live="polite">
          {shown.length ? `${index + 1} / ${shown.length}` : '0 / 0'}
          {` · 뺀 문장 ${dropped.size}개 · 남는 문장 ${list.length - dropped.size}개`}
        </p>
      </header>

      {quote && book ? (
        <article className="qreview__card" data-dropped={isDropped || undefined}>
          <p className="qreview__quote">{quote.text}</p>
          <p className="qreview__meta">
            <span className="qreview__title">
              {book.title}
              <sup>{volumeNo(book.no)}</sup>
            </span>
            <span>{book.author} 지음</span>
            <span>{quote.page ? `${quote.page}쪽` : '쪽 확인 못 함'}</span>
            <span>이 권에 남는 문장 {kept.get(quote.no) ?? 0}개</span>
          </p>
          {isDropped ? <p className="qreview__mark">뺌</p> : null}
        </article>
      ) : (
        <p className="qreview__empty">뺀 문장이 없습니다.</p>
      )}

      <nav className="qreview__controls" aria-label="문장 거르기 조작">
        <BracketButton onClick={() => step(-1)} aria-disabled={!quote}>
          이전
        </BracketButton>
        <BracketButton onClick={toggle} aria-disabled={!quote}>
          {isDropped ? '되살리기' : '빼기'}
        </BracketButton>
        <BracketButton onClick={() => step(1)} aria-disabled={!quote}>
          다음
        </BracketButton>
        <BracketButton onClick={() => setOnlyDropped((v) => !v)} aria-pressed={onlyDropped}>
          뺀 것만 보기
        </BracketButton>
        <BracketButton onClick={() => setShowList((v) => !v)} aria-expanded={showList}>
          목록 보기
        </BracketButton>
      </nav>
      <p className="qreview__help">←/→ 넘기기 · X 빼기/되살리기 · Home/End 처음/끝. 고른 것은 이 브라우저에 저장됩니다.</p>

      {showList ? (
        <textarea className="qreview__export" readOnly aria-label="뺄 문장 목록" value={exportDropped(list, dropped)} onFocus={(e) => e.currentTarget.select()} />
      ) : null}
    </main>
  )
}
