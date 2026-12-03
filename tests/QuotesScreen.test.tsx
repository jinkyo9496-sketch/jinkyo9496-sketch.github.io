import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { SCREEN_TRANSITION_MS } from '../src/app/screen'
import { FOCUS_AFTER } from '../src/app/useScreen'
import { fields } from '../src/data/fields'
import type { FieldsSceneFactory, FieldsSceneHandle } from '../src/fields3d/sceneTypes'
import { deckOf } from '../src/quotes/deck'
import type { SceneFactory, ShelfSceneHandle } from '../src/shelf3d/sceneTypes'

const T0 = 3_000_000
const tick = (ms: number) => vi.setSystemTime(Date.now() + ms)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(T0)
  window.history.replaceState(null, '', '/')
})
afterEach(() => {
  vi.useRealTimers()
  window.history.replaceState(null, '', '/')
})

const read = (file: string) => readFileSync(resolve(process.cwd(), file), 'utf8')
const onScreen = () => document.querySelector<HTMLElement>('.screens')!.dataset.screen
const screenOf = (name: string) => document.querySelector<HTMLElement>(`[data-screen-name="${name}"]`)!
const quotesSection = () => document.querySelector<HTMLElement>('.quotes')!
const cardText = () => document.querySelector<HTMLElement>('.qcard[data-depth="0"]:not(.qcard--out) .qcard__text')!.textContent
/** 문장 전체의 한 더미 */
const deck = deckOf()
const textAt = (i: number) => deck[((i % deck.length) + deck.length) % deck.length].quote.text
const anchor = () => document.querySelector<HTMLElement>('.quotes__anchor')!
const dialCurrent = () => document.querySelector<HTMLElement>('.fdial [aria-current="true"]')!
const key = (k: string) => fireEvent.keyDown(window, { key: k })
const LAST = fields.length - 1

describe('화면 틀: 문장 카드는 학제별 분류 아래의 다섯째 화면이다', () => {
  it('화면 다섯이 있고, 문장 카드는 다른 화면에서 조작·읽기에서 빠져 있다', () => {
    render(<App initial={{ screen: 'fields', index: 0 }} />)
    expect(document.querySelectorAll('.screens > .screen')).toHaveLength(5)
    const quotes = screenOf('quotes')
    expect(quotes).toHaveClass('screen--quotes')
    expect(quotes).toHaveAttribute('inert')
    expect(quotes).toHaveAttribute('aria-hidden', 'true')
    expect(within(quotes).getByRole('region', { name: '문장 카드', hidden: true })).toBeInTheDocument()
  })

  it('세로로 쌓이는 자리가 넷이 되었다: .screens 400%, 한 화면은 1/4', () => {
    const css = read('src/index.css')
    expect(css).toMatch(/\.screens \{[^}]*height:\s*400%/)
    expect(css).toMatch(/\.screens\[data-screen='shelf'\] \{\s*transform:\s*translate3d\(0, -25%, 0\)/)
    expect(css).toMatch(/\.screens\[data-screen='fields'\] \{\s*transform:\s*translate3d\(0, -50%, 0\)/)
    expect(css).toMatch(/\.screens\[data-screen='quotes'\] \{\s*transform:\s*translate3d\(0, -75%, 0\)/)
    expect(css).toMatch(/\.screen \{\s*height:\s*25%/)
  })

  it('키보드·버튼으로 왔을 때 포커스가 갈 곳은 보이지 않는 제목이다', () => {
    expect(FOCUS_AFTER.quotes).toBe('.quotes__anchor')
  })
})

describe('학제별 분류 → 문장 카드', () => {
  it('다이얼 밖에서 아래로 굴린 휠은 문장 카드로 간다(어느 학문에서 와도 같은 더미의 보던 장이다)', () => {
    render(<App initial={{ screen: 'fields', index: 0, field: 2 }} />)
    fireEvent.wheel(document.querySelector('.fields__content > :not(.fdial)')!, { deltaY: 200 })
    expect(onScreen()).toBe('quotes')
    expect(screenOf('quotes')).not.toHaveAttribute('inert')
    expect(screenOf('fields')).toHaveAttribute('inert')
    expect(cardText()).toBe(textAt(0))
  })

  it('마지막 학문에서 ↓는 문장 카드로 가고, 포커스는 보이지 않는 제목으로 옮긴다', () => {
    render(<App initial={{ screen: 'fields', index: 0, field: LAST }} />)
    key('ArrowDown')
    expect(onScreen()).toBe('quotes')
    expect(anchor()).toHaveFocus()
  })

  it('분류 화면 아래에 카드가 비치지 않는다(2026-11-27 2차): 누르는 판도, 아래를 비운 자리도 없다', () => {
    render(<App initial={{ screen: 'fields', index: 0, field: 1 }} />)
    expect(document.querySelector('.fields__peek')).toBeNull()
    const css = read('src/fields/fields.css')
    expect(css).not.toMatch(/quotes-peek|fields__peek/)
    expect(css).toMatch(/\.fields \{[^}]*padding:\s*var\(--header-h\) var\(--page-pad\) 0;/)
  })
})

describe('문장 카드 화면의 입력', () => {
  const start = (quote = 0, field = 0) => render(<App initial={{ screen: 'quotes', index: 0, ...(field && { field }), ...(quote && { quote }) }} />)

  it('←/→로 카드를 넘기고, 끝에서 처음으로 돈다', () => {
    start()
    key('ArrowRight')
    expect(cardText()).toBe(textAt(1))
    key('ArrowLeft')
    key('ArrowLeft')
    expect(cardText()).toBe(textAt(-1))
    key('ArrowRight')
    expect(cardText()).toBe(textAt(0))
    expect(onScreen()).toBe('quotes')
  })

  it('Home/End는 첫 장/마지막 장', () => {
    start(2)
    key('End')
    expect(cardText()).toBe(textAt(deck.length - 1))
    key('Home')
    expect(cardText()).toBe(textAt(0))
  })

  it('삼각형 버튼과 카드 클릭으로도 넘어간다', async () => {
    start()
    await userEvent.click(screen.getByRole('button', { name: '다음 문장' }))
    expect(cardText()).toBe(textAt(1))
    fireEvent.click(document.querySelector('.qcard[data-depth="0"]:not(.qcard--out) .qcard__text')!)
    expect(cardText()).toBe(textAt(2))
    await userEvent.click(screen.getByRole('button', { name: '이전 문장' }))
    expect(cardText()).toBe(textAt(1))
  })

  it('위(↑·PageUp)는 학제별 분류로: 포커스는 다이얼의 지금 학문. 아래는 멈춘다', () => {
    start(0, 3)
    key('ArrowDown')
    key('PageDown')
    expect(onScreen()).toBe('quotes')
    key('ArrowUp')
    expect(onScreen()).toBe('fields')
    expect(dialCurrent()).toHaveFocus()
    expect(dialCurrent()).toHaveTextContent(fields[3].name)
  })

  it('위로 굴린 휠과 아래로 쓴 손짓도 학제별 분류로 간다', () => {
    start()
    fireEvent.wheel(quotesSection(), { deltaY: 200 })
    expect(onScreen()).toBe('quotes')
    tick(1000)
    fireEvent.wheel(quotesSection(), { deltaY: -200 })
    expect(onScreen()).toBe('fields')
    // 전환이 끝난 뒤 다시 내려와서, 이번에는 아래로 쓴다
    tick(2000)
    key('End')
    key('ArrowDown')
    expect(onScreen()).toBe('quotes')
    tick(2000)
    fireEvent.pointerDown(quotesSection(), { pointerId: 1, button: 0, clientX: 300, clientY: 200 })
    fireEvent.pointerMove(quotesSection(), { pointerId: 1, clientX: 302, clientY: 280 })
    expect(onScreen()).toBe('fields')
  })

  it('보던 장은 분류 화면에 다녀와도, 그 사이 학문이 바뀌어도 그대로다(더미는 학문과 상관없다)', () => {
    start(0, LAST)
    key('ArrowRight')
    key('ArrowRight')
    expect(cardText()).toBe(textAt(2))
    key('ArrowUp')
    tick(2000)
    key('ArrowUp') // 다이얼이 한 칸 위로
    expect(dialCurrent()).toHaveTextContent(fields[LAST - 1].name)
    tick(2000)
    fireEvent.wheel(document.querySelector('.fields__content > :not(.fdial)')!, { deltaY: 200 })
    expect(onScreen()).toBe('quotes')
    expect(cardText()).toBe(textAt(2))
  })

  it('누르고 있는 →(자동 반복)는 걸음 사이 간격을 지켜 넘긴다', () => {
    start()
    key('ArrowRight')
    fireEvent.keyDown(window, { key: 'ArrowRight', repeat: true })
    fireEvent.keyDown(window, { key: 'ArrowRight', repeat: true })
    expect(cardText()).toBe(textAt(1))
    tick(400)
    fireEvent.keyDown(window, { key: 'ArrowRight', repeat: true })
    expect(cardText()).toBe(textAt(2))
  })
})

describe('자세히 보기 — CSS 서가(상세 창)', () => {
  it('"자세히 보기"는 그 책의 상세 창을 연다. 닫으면 보던 문장 카드 그대로이고 포커스가 누른 버튼으로 돌아온다', async () => {
    const user = userEvent.setup()
    render(<App renderer="css" initial={{ screen: 'quotes', index: 2, field: 1, quote: 1 }} />)
    const { book, quote } = deck[1]
    const more = screen.getByRole('button', { name: '자세히 보기' })
    await user.click(more)
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('heading', { level: 2 })).toHaveTextContent(book.title)
    expect(onScreen()).toBe('quotes')
    await user.click(within(dialog).getByRole('button', { name: '닫기' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(more).toHaveFocus()
    expect(cardText()).toBe(quote.text)
    // 카드는 넘어가지 않았다
    expect(cardText()).toBe(quote.text)
  })
})

describe('자세히 보기 — WebGL 서가(책 페이지)', () => {
  const fakeShelfScene = () => {
    const scene = {
      setStage: vi.fn(),
      setState: vi.fn(),
      setPointer: vi.fn(),
      setPage: vi.fn(),
      setPagePointer: vi.fn(),
      setActive: vi.fn(),
      restore: vi.fn(),
      dispose: vi.fn(),
    } satisfies ShelfSceneHandle
    return { scene, create: vi.fn<SceneFactory>(() => scene) }
  }
  const fakeFieldsScene = () => {
    const scene = {
      setStage: vi.fn(),
      setField: vi.fn(),
      setActive: vi.fn(),
      setScroll: vi.fn(),
      setHover: vi.fn(),
      bookAt: vi.fn<FieldsSceneHandle['bookAt']>(() => null),
      bookBox: vi.fn<FieldsSceneHandle['bookBox']>(() => null),
      restore: vi.fn(),
      dispose: vi.fn(),
    } satisfies FieldsSceneHandle
    return { scene, create: vi.fn<FieldsSceneFactory>(() => scene) }
  }
  const setup = async () => {
    const shelf = fakeShelfScene()
    const fieldsScene = fakeFieldsScene()
    render(
      <App
        renderer="webgl"
        createScene={shelf.create}
        createFieldsScene={fieldsScene.create}
        initial={{ screen: 'quotes', index: 2, field: 1, quote: 1 }}
      />,
    )
    await waitFor(() => expect(shelf.create).toHaveBeenCalledTimes(1), { timeout: 5000 })
    return { shelf }
  }
  const app = () => document.querySelector<HTMLElement>('.app')!

  it('그 책의 책 페이지가 전환 없이 열리고(화면은 서가 자리로), Esc로 닫으면 보던 문장 카드로 돌아온다', async () => {
    await setup()
    const { book, quote } = deck[1]
    fireEvent.click(screen.getByRole('button', { name: '자세히 보기' }))
    expect(onScreen()).toBe('shelf')
    expect(app()).toHaveAttribute('data-view', 'book')
    expect(app()).toHaveAttribute('data-page', 'direct')
    expect(screen.getByRole('region', { name: book.title })).toBeInTheDocument()
    expect(window.location.hash).toBe(`#/book/${book.no}`)
    // 화면이 옮겨 가는 동안의 Esc는 듣지 않는다
    key('Escape')
    expect(onScreen()).toBe('shelf')
    tick(SCREEN_TRANSITION_MS + 50)
    key('Escape')
    expect(onScreen()).toBe('quotes')
    expect(app()).not.toHaveAttribute('data-view')
    expect(cardText()).toBe(quote.text)
    expect(anchor()).toHaveFocus()
  })

  it('책 페이지 안에서 권을 넘겼어도, 닫으면 문장 카드로 돌아온다', async () => {
    await setup()
    const { quote } = deck[1]
    fireEvent.click(screen.getByRole('button', { name: '자세히 보기' }))
    expect(onScreen()).toBe('shelf')
    tick(SCREEN_TRANSITION_MS + 50)
    key('ArrowRight')
    tick(3000)
    key('Escape')
    expect(onScreen()).toBe('quotes')
    expect(cardText()).toBe(quote.text)
  })
})
