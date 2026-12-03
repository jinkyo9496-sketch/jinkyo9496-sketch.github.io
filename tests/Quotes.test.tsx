import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Blurb } from '../src/data/blurbs'
import { bookColors } from '../src/data/bookColors'
import { QUOTE_DRAG_PX, QUOTE_TURN_MS, Quotes } from '../src/quotes/Quotes'
import { DECK_WINDOW, deckOf } from '../src/quotes/deck'
import { setSoundEngine } from '../src/sound/play'

afterEach(() => {
  vi.useRealTimers()
  setSoundEngine(null)
})

const css = () => readFileSync(resolve(process.cwd(), 'src/quotes/quotes.css'), 'utf8')
/** 그 선택자의 선언 블록(첫 번째 것) */
const rule = (selector: string) => {
  const at = css().indexOf(`${selector} {`)
  if (at < 0) return null
  const from = css().indexOf('{', at)
  return css().slice(from + 1, css().indexOf('}', from))
}

/** 문장 전체의 한 더미 */
const deck = deckOf()
const BLURBS: Record<number, Blurb> = { [deck[0].book.no]: { subtitle: '시험용 부제', summary: '' } }

const setup = (index = 0) => {
  const onPrev = vi.fn()
  const onNext = vi.fn()
  const onOpenBook = vi.fn()
  const props = { onPrev, onNext, onOpenBook, blurbs: BLURBS }
  const view = render(<Quotes index={index} {...props} />)
  const show = (next: number) => view.rerender(<Quotes index={next} {...props} />)
  return { ...view, show, onPrev, onNext, onOpenBook }
}
const region = () => screen.getByRole('region', { name: '문장 카드' })
/** 맨 위의 카드(빠져나가는 카드·뒤의 장들은 뺀다) */
const card = () => document.querySelector<HTMLElement>('.qcard[data-depth="0"]:not(.qcard--out)')!
/** 더미에 쌓인 장들(빠져나가는 카드는 뺀다), 맨 위부터 */
const sheets = () =>
  [...document.querySelectorAll<HTMLElement>('.qcard:not(.qcard--out)')].sort((a, b) => Number(a.dataset.depth) - Number(b.dataset.depth))
const pile = () => document.querySelector<HTMLElement>('.quotes__pile')!
const status = () => document.querySelector<HTMLElement>('.quotes [role="status"]')!

describe('문장 카드 화면: 구조', () => {
  it('영역 이름은 "문장 카드"이고, 보이지 않는 제목이 포커스를 받을 수 있다', () => {
    setup()
    const title = within(region()).getByRole('heading', { level: 1, name: '문장 카드' })
    expect(title).toHaveClass('sr-only')
    expect(title).toHaveAttribute('tabindex', '-1')
  })

  it('카드: 문장, 아래 줄에 표제(굵게)와 바로 뒤 위첨자의 권 숫자, 부제, "OOO 지음", N쪽', () => {
    setup()
    const { quote, book } = deck[0]
    expect(card().querySelector('.qcard__text')).toHaveTextContent(quote.text)
    expect(card().querySelector('strong.qcard__title')).toHaveTextContent(book.title)
    const no = card().querySelector('sup.qcard__no')!
    expect(no.textContent).toBe(String(book.no))
    expect(card().querySelector('.qcard__title')!.nextElementSibling).toBe(no)
    expect(card().querySelector('.qcard__sub')).toHaveTextContent('시험용 부제')
    expect(card().querySelector('.qcard__author')).toHaveTextContent(`${book.author} 지음`)
    expect(card().querySelector('.qcard__page')).toHaveTextContent(`${quote.page}쪽`)
  })

  it('위 줄(No.N·N쪽)과 책 목업은 없다(2026-11-27 2차). 왼쪽 위의 위치 표시도 없다', () => {
    setup()
    expect(card().querySelector('.qcard__top')).toBeNull()
    expect(card().querySelector('.qcard__book')).toBeNull()
    expect(card().querySelector('img')).toBeNull()
    expect(within(card()).queryByRole('button')).toBeNull()
    expect(document.querySelector('.quotes__where')).toBeNull()
    // 문장이 카드의 첫 내용이다(위쪽에서 시작한다)
    expect(card().firstElementChild).toHaveClass('qcard__text')
  })

  it('부제가 없는 권은 그 줄을 비운다', () => {
    const { show } = setup()
    show(deck.findIndex((c) => c.book.no !== deck[0].book.no))
    expect(card().querySelector('.qcard__sub')).toBeNull()
  })

  it('카드의 바탕은 그 책의 대표색(책 페이지의 바탕색), 글자는 그 책의 글자색이다(인라인 변수로 넘긴다)', () => {
    setup()
    const colors = bookColors[deck[0].book.no]
    expect(card().style.getPropertyValue('--card-bg')).toBe(colors.background)
    expect(card().style.getPropertyValue('--card-fg')).toBe(`var(--${colors.text})`)
    expect(rule('.qcard')).toMatch(/background:\s*var\(--card-bg/)
    expect(rule('.qcard')).toMatch(/color:\s*var\(--card-fg/)
    expect(rule('.qcard')).not.toMatch(/border:/)
  })

  it('더미: 지금 장 뒤에 앞으로 나올 다섯 장이 그 책의 색으로 쌓여 있다(모두 여섯 장, 뒤 장은 글 없는 장식)', () => {
    setup(3)
    const all = sheets()
    expect(all).toHaveLength(DECK_WINDOW)
    all.forEach((sheet, depth) => {
      const next = deck[(3 + depth) % deck.length]
      expect(sheet.dataset.depth).toBe(String(depth))
      expect(sheet.style.getPropertyValue('--card-bg')).toBe(bookColors[next.book.no].background)
      if (depth > 0) {
        expect(sheet).toHaveAttribute('aria-hidden', 'true')
        expect(sheet).toBeEmptyDOMElement()
      }
    })
    // 여섯 장의 색이 모두 다르다
    expect(new Set(all.map((sheet) => sheet.style.getPropertyValue('--card-bg'))).size).toBe(DECK_WINDOW)
  })

  it('더미의 끝에서는 처음의 장들이 뒤에 이어 쌓인다(순환)', () => {
    setup(deck.length - 2)
    const colors = sheets().map((sheet) => sheet.style.getPropertyValue('--card-bg'))
    expect(colors[2]).toBe(bookColors[deck[0].book.no].background)
    expect(colors[5]).toBe(bookColors[deck[3].book.no].background)
  })

  it('조작부 셋: 이전 문장 / 자세히 보기 / 다음 문장(이 순서, 대괄호 없음). 화면의 버튼은 이 셋뿐이다', () => {
    setup()
    const controls = document.querySelector<HTMLElement>('.quotes__controls')!
    const names = within(controls)
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label') ?? button.textContent)
    expect(names).toEqual(['이전 문장', '자세히 보기', '다음 문장'])
    expect(controls.textContent).not.toMatch(/[[\]]/)
    expect(within(region()).getAllByRole('button')).toHaveLength(3)
  })
})

describe('넘기기', () => {
  it('삼각형 버튼은 onPrev·onNext를 부른다', async () => {
    const { onPrev, onNext } = setup(1)
    await userEvent.click(screen.getByRole('button', { name: '다음 문장' }))
    expect(onNext).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: '이전 문장' }))
    expect(onPrev).toHaveBeenCalledTimes(1)
  })

  it('카드를 누르면 다음 장', () => {
    const { onNext, onOpenBook } = setup()
    fireEvent.click(card().querySelector('.qcard__text')!)
    expect(onNext).toHaveBeenCalledTimes(1)
    expect(onOpenBook).not.toHaveBeenCalled()
  })

  it('좌우로 끌면 넘어간다: 왼쪽으로 = 다음, 오른쪽으로 = 이전. 끌고 난 뒤의 클릭은 넘기지 않는다', () => {
    const { onNext, onPrev } = setup(1)
    const drag = (dx: number) => {
      fireEvent.pointerDown(pile(), { pointerId: 1, button: 0, clientX: 400, clientY: 300 })
      fireEvent.pointerMove(pile(), { pointerId: 1, clientX: 400 + dx / 2, clientY: 302 })
      fireEvent.pointerMove(pile(), { pointerId: 1, clientX: 400 + dx, clientY: 303 })
      fireEvent.pointerUp(pile(), { pointerId: 1, clientX: 400 + dx, clientY: 303 })
      fireEvent.click(card())
    }
    drag(-(QUOTE_DRAG_PX + 10))
    expect(onNext).toHaveBeenCalledTimes(1)
    expect(onPrev).not.toHaveBeenCalled()
    drag(QUOTE_DRAG_PX + 10)
    expect(onPrev).toHaveBeenCalledTimes(1)
    expect(onNext).toHaveBeenCalledTimes(1)
  })

  it('조금만 끌다 놓으면 넘어가지 않는다. 세로로 끈 것도 넘기지 않는다', () => {
    const { onNext, onPrev } = setup(1)
    fireEvent.pointerDown(pile(), { pointerId: 1, button: 0, clientX: 400, clientY: 300 })
    fireEvent.pointerMove(pile(), { pointerId: 1, clientX: 380, clientY: 301 })
    fireEvent.pointerUp(pile(), { pointerId: 1, clientX: 380, clientY: 301 })
    fireEvent.click(card())
    fireEvent.pointerDown(pile(), { pointerId: 2, button: 0, clientX: 400, clientY: 300 })
    fireEvent.pointerMove(pile(), { pointerId: 2, clientX: 404, clientY: 380 })
    fireEvent.pointerMove(pile(), { pointerId: 2, clientX: 300, clientY: 420 })
    fireEvent.pointerUp(pile(), { pointerId: 2, clientX: 300, clientY: 420 })
    fireEvent.click(card())
    expect(onNext).not.toHaveBeenCalled()
    expect(onPrev).not.toHaveBeenCalled()
  })

  it('다음으로 넘기면 맨 위 카드가 잠깐 남아 빠져나가고, 뒤 장들은 같은 요소인 채 한 칸씩 앞으로 온다', () => {
    vi.useFakeTimers()
    const { show } = setup(0)
    const before = sheets()
    show(1)
    const out = document.querySelector<HTMLElement>('.qcard--out')!
    expect(out).toHaveAttribute('aria-hidden', 'true')
    expect(out).toHaveTextContent(deck[0].quote.text)
    expect(out.style.getPropertyValue('--card-bg')).toBe(bookColors[deck[0].book.no].background)
    // 뒤에 있던 장이 그대로 앞으로 왔다: 색이 튀며 바뀌지 않는다
    const after = sheets()
    expect(after).toHaveLength(DECK_WINDOW)
    for (let depth = 0; depth < DECK_WINDOW - 1; depth++) expect(after[depth]).toBe(before[depth + 1])
    expect(card()).toHaveTextContent(deck[1].quote.text)
    expect(card()).not.toHaveAttribute('aria-hidden')
    act(() => void vi.advanceTimersByTime(QUOTE_TURN_MS + 50))
    expect(document.querySelector('.qcard--out')).toBeNull()
  })

  it('이전으로 넘기면 앞의 장이 맨 위로 들어오고(data-enter), 있던 장들은 같은 요소인 채 한 칸씩 뒤로 간다', () => {
    const { show } = setup(3)
    const before = sheets()
    show(2)
    expect(document.querySelector('.qcard--out')).toBeNull()
    expect(card()).toHaveAttribute('data-enter', 'prev')
    expect(card()).toHaveTextContent(deck[2].quote.text)
    const after = sheets()
    for (let depth = 1; depth < DECK_WINDOW; depth++) expect(after[depth]).toBe(before[depth - 1])
    // 뒤로 간 장은 글을 거두고 장식이 된다
    expect(after[1]).toBeEmptyDOMElement()
    expect(after[1]).toHaveAttribute('aria-hidden', 'true')
  })

  it('끝에서 처음으로 돈 것은 다음으로 넘긴 것이다', () => {
    const { show } = setup(deck.length - 1)
    show(0)
    expect(document.querySelector('.qcard--out')).toHaveTextContent(deck[deck.length - 1].quote.text)
  })

  it('보이지 않는 동안에는 넘기는 전환이 없다', () => {
    const view = render(<Quotes index={0} active={false} onPrev={vi.fn()} onNext={vi.fn()} onOpenBook={vi.fn()} />)
    view.rerender(<Quotes index={1} active={false} onPrev={vi.fn()} onNext={vi.fn()} onOpenBook={vi.fn()} />)
    expect(document.querySelector('.qcard--out')).toBeNull()
    expect(card()).toHaveTextContent(deck[1].quote.text)
  })
})

describe('자세히 보기', () => {
  it('"자세히 보기"는 지금 카드의 책 번호와 누른 버튼으로 onOpenBook을 부른다(카드는 넘어가지 않는다)', async () => {
    const { onOpenBook, onNext } = setup(4)
    const more = screen.getByRole('button', { name: '자세히 보기' })
    await userEvent.click(more)
    expect(onOpenBook).toHaveBeenCalledTimes(1)
    expect(onOpenBook).toHaveBeenLastCalledWith(deck[4].book.no, more)
    expect(onNext).not.toHaveBeenCalled()
  })
})

describe('알림과 소리', () => {
  it('카드가 바뀌면 문장과 도서명을 한 번 알린다. 처음에는 알리지 않는다', () => {
    const { show } = setup()
    expect(status()).toBeEmptyDOMElement()
    expect(status()).toHaveAttribute('aria-atomic', 'true')
    show(1)
    expect(status()).toHaveTextContent(deck[1].quote.text)
    expect(status()).toHaveTextContent(deck[1].book.title)
  })

  it('권 숫자는 읽기 도구에 "N권"으로 읽힌다(위첨자의 숫자는 장식)', () => {
    setup()
    expect(card().querySelector('sup.qcard__no')).toHaveAttribute('aria-hidden', 'true')
    expect(card().querySelector('.qcard__meta .sr-only')).toHaveTextContent(`${deck[0].book.no}권`)
  })

  it('보이는 동안 카드를 넘기면 `cardFlip` 소리 자리를 부른다. 보이지 않는 동안은 부르지 않는다', () => {
    const played: string[] = []
    setSoundEngine({ unlocked: true, play: (name) => void played.push(name) })
    const { show, rerender } = setup()
    show(1)
    expect(played).toEqual(['cardFlip'])
    rerender(<Quotes index={2} active={false} onPrev={vi.fn()} onNext={vi.fn()} onOpenBook={vi.fn()} />)
    expect(played).toEqual(['cardFlip'])
  })
})

describe('모양(quotes.css)', () => {
  const plain = () => css().replace(/\/\*[\s\S]*?\*\//g, '')

  it('색은 토큰과 책의 대표색 변수만 쓴다: hex·rgb 값이 없다. 둥근 모서리·그림자·이탤릭·그라데이션도 없다', () => {
    expect(plain()).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(plain()).not.toMatch(/rgba?\(/)
    expect(plain()).not.toMatch(/border-radius|box-shadow|italic|gradient/)
  })

  it('카드는 정사각형이다: 더미의 폭과 높이가 같은 한 변(--quotes-side)이고, 화면 높이·폭과 620px 가운데 가장 작은 값', () => {
    expect(rule('.quotes__pile')).toMatch(/width:\s*var\(--quotes-side\)/)
    expect(rule('.quotes__pile')).toMatch(/height:\s*var\(--quotes-side\)/)
    const side = plain().match(/--quotes-side:\s*min\(([^;]+);/)![1]
    expect(side).toMatch(/620px/)
    expect(side).toMatch(/100vw/)
    expect(side).toMatch(/var\(--quotes-vh\)/)
  })

  it('문장은 낱말 단위로 줄을 바꾸고 굵기는 500~600, 왼쪽 맞춤으로 카드 위쪽에서 시작한다', () => {
    expect(rule('.qcard__text')).toMatch(/word-break:\s*keep-all/)
    const weight = Number(rule('.qcard__text')!.match(/font-weight:\s*(\d+)/)![1])
    expect(weight).toBeGreaterThanOrEqual(500)
    expect(weight).toBeLessThanOrEqual(600)
    expect(rule('.qcard__text')).toMatch(/text-align:\s*left/)
    expect(rule('.qcard__text')).not.toMatch(/align-self:\s*center/)
  })

  it('카드 위의 글은 모두 그 책의 글자색 하나다: --ink-2 같은 회색이나 불투명도로 흐리게 하지 않는다', () => {
    const blocks = plain().match(/\.qcard__[^{]*\{[^}]*\}/g) ?? []
    expect(blocks.length).toBeGreaterThan(4)
    for (const block of blocks) expect(block).not.toMatch(/var\(--ink-2\)|var\(--ink-faint\)|var\(--ink-soft\)|opacity/)
  })

  it('뒤의 다섯 장은 장마다 다르게 어긋나고 기울어 있다', () => {
    const turns = [1, 2, 3, 4, 5].map((depth) => rule(`.qcard[data-depth='${depth}']`)!.match(/rotate\((-?[\d.]+)deg\)/)![1])
    expect(new Set(turns).size).toBe(5)
    expect(turns.some((turn) => Number(turn) < 0)).toBe(true)
    expect(turns.some((turn) => Number(turn) > 0)).toBe(true)
  })

  it('조작부 셋은 평소 --ink-2, 포인터·포커스에서 --ink. 누르는 영역 44px, 포커스 링 2px 먹, 삼각형은 clip-path', () => {
    expect(rule('.quotes__arrow,\n.quotes__more')).toMatch(/color:\s*var\(--ink-2\)/)
    expect(rule('.quotes__arrow,\n.quotes__more')).toMatch(/min-height:\s*44px/)
    expect(rule('.quotes__arrow,\n.quotes__more')).toMatch(/background:\s*none/)
    expect(rule('.quotes__arrow')).toMatch(/min-width:\s*44px/)
    expect(css()).toMatch(/\.quotes__arrow:hover,\s*\.quotes__more:hover \{\s*color:\s*var\(--ink\)/)
    expect(rule('.quotes__arrow:focus-visible,\n.quotes__more:focus-visible')).toMatch(/color:\s*var\(--ink\)/)
    expect(rule('.quotes__arrow:focus-visible,\n.quotes__more:focus-visible')).toMatch(/outline:\s*2px solid var\(--ink\)/)
    expect(rule('.quotes__arrow::before')).toMatch(/clip-path:\s*polygon/)
  })

  it('분류 화면 아래에 비치지 않는다(2026-11-27 2차): 화면을 당기거나 자르는 규칙이 없다', () => {
    expect(plain()).not.toMatch(/screen--quotes/)
    expect(plain()).not.toMatch(/quotes-peek|quotes-shift|quotes-clip/)
  })
})
