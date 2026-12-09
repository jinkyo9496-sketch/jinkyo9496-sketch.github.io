import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { bookHash } from '../src/app/bookHash'
import { BOOK_WELCOME_RETURN_MS } from '../src/app/screen'
import { pageColorsFor } from '../src/data/bookColors'
import { books } from '../src/data/books'
import { quotes } from '../src/data/quotes'
import { JUKEBOX, jukeboxStayMs, quoteChars } from '../src/intro/jukebox'
import type { JukeboxStage } from '../src/intro/useJukebox'
import { JUKEBOX_FLIGHT, jukeboxFlightMs } from '../src/shelf3d/jukeboxMotion'
import type { SceneFactory, SceneJukebox, ScenePage, ShelfSceneHandle } from '../src/shelf3d/sceneTypes'

// 주크박스의 흐름만 본다: 편집자가 고르는 실제 문장 목록(일부 권은 문장이 없다, 2026-12-09)에 기대지 않도록
// 모든 권에 길이가 서로 다른 시험 문장을 둔다
vi.mock('../src/data/quotes', async () => {
  const { books } = await import('../src/data/books')
  return { quotes: books.map((b) => ({ no: b.no, text: `${b.no}권의 시험 문장이다.`.repeat(1 + (b.no % 3)), page: '1' })) }
})

/**
 * 웰컴의 주크박스에서 뽑힌 책 ↔ 책 페이지(2026-12-07 3차 편집자 요청)와 App:
 * 앞표지를 누르면 그 책이 그 자리에서 들려 책 페이지의 자리로 날아가고(서가를 거치지 않는다) 닿은 뒤 책 페이지가 펼쳐진다.
 * Esc·뒤로 가기로 닫으면 서가가 아니라 웰컴으로 돌아와 그 책이 앞표지 자리에 놓이고 주크박스가 이어진다.
 * 3D의 그림은 여기서 볼 수 없다: 화면 틀과 장면에 넘기는 값까지를 본다
 */

vi.mock('../src/intro/myeongMask', async (original) => ({
  ...(await original<typeof import('../src/intro/myeongMask')>()),
  makeMyeongMask: vi.fn(() => null),
}))

const STAGE: JukeboxStage = {
  width: 1440,
  height: 900,
  peekShift: 240,
  bookHeight: 590,
  lockup: { left: 444, top: 280, width: 552, height: 259 },
}

const fakeScene = () => {
  const scene = {
    setStage: vi.fn(),
    setState: vi.fn(),
    setPointer: vi.fn(),
    setPage: vi.fn(),
    setPagePointer: vi.fn(),
    setJukebox: vi.fn(),
    setActive: vi.fn(),
    restore: vi.fn(),
    dispose: vi.fn(),
  } satisfies ShelfSceneHandle
  return { scene, create: vi.fn<SceneFactory>(() => scene) }
}

const app = () => document.querySelector<HTMLElement>('.app')!
const screens = () => document.querySelector<HTMLElement>('.screens')!
const intro = () => document.querySelector<HTMLElement>('.intro')!
const card = () => document.querySelector<HTMLElement>('.juke')
const bookPage = () => document.querySelector<HTMLElement>('.bookpage')
const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const key = (name: string) =>
  act(() => {
    fireEvent.keyDown(window, { key: name })
  })

/** 무작위: 처음에는 20권(20~40권의 첫 권), 그 뒤로는 늘 가장 적은 권수(4권)로 오른쪽 */
const random = () => {
  const values = [0, 0.9]
  let i = 0
  return () => values[i++ % values.length]
}

const setup = async (props: Partial<Parameters<typeof App>[0]> = {}) => {
  const { scene, create } = fakeScene()
  await import('../src/shelf3d/Shelf3D')
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  const all = { renderer: 'webgl', createScene: create, jukeboxStage: STAGE, random: random(), quoteRandom: () => 0, ...props } as const
  render(<App {...all} />)
  for (let i = 0; i < 200 && create.mock.calls.length === 0; i++) {
    await act(async () => {
      await new Promise((resolve) => setImmediate(resolve))
    })
  }
  expect(create).toHaveBeenCalledTimes(1)
  const lastJuke = () => scene.setJukebox.mock.calls.at(-1)![0] as SceneJukebox | null
  const lastPage = () => scene.setPage.mock.calls.at(-1)![0] as ScenePage
  return { scene, lastJuke, lastPage }
}

const FLY_MS = jukeboxFlightMs() + JUKEBOX_FLIGHT.restMs
/** 닫은 뒤 책 페이지의 글이 걷히기를 기다리는 시간(덮인 책) */
const SETTLE_MS = 240
const quoteOf = (no: number) => quotes.find((item) => item.no === no)!.text

/** 첫 책이 다 올라와 머무는 데까지 흘린다. 그 책을 돌려준다 */
const toHold = (lastJuke: () => SceneJukebox | null) => {
  pass(JUKEBOX.startAt + 20)
  const book = books[lastJuke()!.index]
  pass(lastJuke()!.spinMs)
  pass(JUKEBOX.liftMs)
  expect(intro().dataset.jukebox).toBe('hold')
  return book
}
const clickCover = (book: { no: number; title: string }) =>
  act(() => {
    fireEvent.click(screen.getByRole('button', { name: `${book.no}권 ${book.title} 자세히 보기` }))
  })
/** 뽑힌 책을 눌러 책 페이지에 닿은 데까지 */
const toPage = async () => {
  const made = await setup()
  const book = toHold(made.lastJuke)
  clickCover(book)
  pass(FLY_MS)
  pass(100)
  return { ...made, book }
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', window.location.pathname)
})

describe('주크박스의 뽑힌 책을 누르면: 그 자리에서 책 페이지로 날아간다', () => {
  it('상태는 바로 책 페이지지만 화면 틀은 웰컴 그대로다: 서가를 거치지 않고, 넓힌 캔버스와 뽑힌 책도 그대로다', async () => {
    const { scene, lastJuke, lastPage } = await setup()
    const book = toHold(lastJuke)
    const jukeCalls = scene.setJukebox.mock.calls.length
    clickCover(book)
    expect(window.location.hash).toBe(bookHash(book.no))
    expect(screens().dataset.screen).toBe('intro')
    expect(screens().dataset.place).toBe('welcome')
    expect(screens()).toHaveAttribute('data-raise')
    // 장면: 책 페이지가 주크박스의 뽑힌 책에서 열린다. 주크박스의 값은 그대로다(책을 줄로 돌려보내지 않는다)
    expect(lastPage()).toMatchObject({ open: true, jukebox: true })
    expect(scene.setJukebox.mock.calls).toHaveLength(jukeCalls)
    expect(lastJuke()).toMatchObject({ index: books.indexOf(book), lifted: true })
    // 바탕은 그 책의 색으로 넘어간다(날아가는 동안의 박자: data-fly)
    expect(app()).toHaveAttribute('data-fly')
    expect(app().dataset.view).toBe('book')
    expect(app().style.getPropertyValue('--page-bg')).toBe(pageColorsFor(book.no)!.background)
    expect(app().style.getPropertyValue('--fly-veil-at')).toBe(`${JUKEBOX_FLIGHT.liftMs + JUKEBOX_FLIGHT.flyMs * JUKEBOX_FLIGHT.veilFrom}ms`)
  })

  it('날아가는 동안에는 책 페이지의 글이 없고, 웰컴의 글과 로고 묶음은 걷힌다', async () => {
    const { lastJuke } = await setup()
    const book = toHold(lastJuke)
    clickCover(book)
    expect(bookPage()).toBeNull()
    expect(intro().dataset.jukebox).toBe('leave')
    expect(intro().dataset.hop).toBe('out')
    expect(card()).toHaveAttribute('data-out')
    expect(card()).toHaveAttribute('inert')
    // 두 화면 모두 조작에서 빠져 있다
    expect(document.querySelector('[data-screen-name="shelf"]')).toHaveAttribute('inert')
    expect(document.querySelector('[data-screen-name="intro"]')).toHaveAttribute('inert')
    pass(FLY_MS - 20)
    expect(bookPage()).toBeNull()
    expect(screens().dataset.screen).toBe('intro')
  })

  it('닿으면 전환 없이 책 페이지의 틀로 바뀐다: 넓힌 캔버스를 거두고, 글이 나타나고, 제목에 포커스가 온다', async () => {
    const { lastJuke, lastPage } = await setup()
    const book = toHold(lastJuke)
    clickCover(book)
    pass(FLY_MS)
    expect(screens().dataset.screen).toBe('shelf')
    expect(screens()).toHaveAttribute('data-snap')
    expect(screens()).not.toHaveAttribute('data-raise')
    expect(app()).not.toHaveAttribute('data-fly')
    expect(app()).not.toHaveAttribute('data-jukebox')
    expect(lastJuke()).toBeNull()
    expect(lastPage()).toMatchObject({ open: true })
    expect(bookPage()).not.toBeNull()
    expect(document.activeElement).toBe(document.querySelector('.bookpage__title'))
    expect(document.querySelector('[data-screen-name="shelf"]')).not.toHaveAttribute('inert')
    // 그 틀이 자리 잡으면 표시를 거둔다
    pass(100)
    expect(screens()).not.toHaveAttribute('data-snap')
    expect(screens().dataset.screen).toBe('shelf')
    expect(window.location.hash).toBe(bookHash(book.no))
  })

  it('날아가는 중의 Esc는 듣지 않는다', async () => {
    const { lastJuke } = await setup()
    const book = toHold(lastJuke)
    clickCover(book)
    pass(400)
    key('Escape')
    expect(window.location.hash).toBe(bookHash(book.no))
    pass(FLY_MS)
    expect(screens().dataset.screen).toBe('shelf')
    expect(bookPage()).not.toBeNull()
  })

  it('도서명을 눌러도 같다', async () => {
    const { lastJuke, lastPage } = await setup()
    const book = toHold(lastJuke)
    act(() => {
      fireEvent.click(document.querySelector('.juke__title')!)
    })
    expect(screens().dataset.screen).toBe('intro')
    expect(lastPage()).toMatchObject({ open: true, jukebox: true })
    expect(window.location.hash).toBe(bookHash(book.no))
  })
})

describe('그 책 페이지를 닫으면: 서가가 아니라 웰컴으로, 책이 날아서 돌아온다', () => {
  it('Esc: 글이 걷히는 동안에는 책 페이지의 틀 그대로이고, 그 뒤 전환 없이 웰컴의 틀로 바뀌며 그 책이 뽑힌 책으로 돌아온다', async () => {
    const { lastJuke, lastPage, book } = await toPage()
    key('Escape')
    // 책 페이지의 모습 그대로(색·떠 있는 책), 글은 걷히는 중
    expect(screens().dataset.screen).toBe('shelf')
    expect(app().dataset.view).toBe('book')
    expect(lastPage()).toMatchObject({ open: true })
    expect(lastJuke()).toBeNull()
    expect(document.querySelector('[data-screen-name="intro"]')).toHaveAttribute('inert')
    pass(SETTLE_MS)
    // 웰컴의 틀: 넓힌 캔버스, 그 책이 뽑힌 책, 책 페이지는 주크박스의 책으로 닫힌다
    expect(screens().dataset.screen).toBe('intro')
    expect(screens()).toHaveAttribute('data-snap')
    expect(screens()).toHaveAttribute('data-raise')
    expect(app()).not.toHaveAttribute('data-view')
    expect(app()).toHaveAttribute('data-jukebox')
    expect(lastPage()).toMatchObject({ open: false, jukebox: true })
    expect(lastJuke()).toMatchObject({ index: books.indexOf(book), lifted: true })
    expect(bookPage()).toBeNull()
    expect(intro().dataset.jukebox).toBe('lift')
    expect(intro().dataset.book).toBe(String(book.no))
    expect(intro().dataset.hop).toBe('in')
    expect(document.querySelector('[data-screen-name="intro"]')).not.toHaveAttribute('inert')
    // 주소도 닫혔다(브라우저의 뒤로 가기로 지워져 한 박자 늦다)
    for (let i = 0; i < 50 && window.location.hash !== ''; i++) {
      await act(async () => {
        await new Promise((resolve) => setImmediate(resolve))
      })
    }
    expect(window.location.hash).toBe('')
  })

  it('장면에는 주크박스(뽑힌 책)를 먼저, 책 페이지의 닫힘을 그 뒤에 알린다', async () => {
    const { scene } = await toPage()
    key('Escape')
    pass(SETTLE_MS)
    expect(scene.setJukebox.mock.invocationCallOrder.at(-1)!).toBeLessThan(scene.setPage.mock.invocationCallOrder.at(-1)!)
  })

  it('돌아온 책이 놓이면 그 책의 문장이 처음부터 타이핑되고, 머문 뒤 평소대로 내려가 다음 책으로 간다', async () => {
    const { lastJuke, book } = await toPage()
    key('Escape')
    pass(SETTLE_MS)
    expect(intro().dataset.jukebox).toBe('lift')
    pass(jukeboxFlightMs())
    expect(intro().dataset.jukebox).toBe('hold')
    expect(intro().dataset.book).toBe(String(book.no))
    // 같은 권이면 떠날 때의 문장이다
    expect(card()!.querySelector('.sr-only')).toHaveTextContent(quoteOf(book.no))
    pass(jukeboxStayMs(quoteChars(quoteOf(book.no))))
    expect(intro().dataset.jukebox).toBe('drop')
    pass(JUKEBOX.dropMs)
    expect(intro().dataset.jukebox).toBe('spin')
    expect(lastJuke()!.index).not.toBe(books.indexOf(book))
    // 전환의 표시는 남지 않는다
    expect(screens()).not.toHaveAttribute('data-snap')
    expect(intro()).not.toHaveAttribute('data-hop')
  })

  it('돌아온 뒤 포커스는 보이지 않는 인트로 제목에 있다: `[ 서가 보기 ]`나 앞표지 버튼이 아니다', async () => {
    await toPage()
    key('Escape')
    pass(SETTLE_MS)
    expect(document.activeElement).toBe(document.querySelector('#intro-title'))
    expect(document.querySelector('#intro-title')).toHaveAttribute('tabindex', '-1')
    pass(BOOK_WELCOME_RETURN_MS + 50)
    expect(document.activeElement).toBe(document.querySelector('#intro-title'))
  })

  it('돌아오는 동안의 입력은 듣지 않고, 끝나면 듣는다', async () => {
    await toPage()
    key('Escape')
    key('ArrowDown')
    pass(SETTLE_MS)
    key('ArrowDown')
    pass(BOOK_WELCOME_RETURN_MS - 100)
    key('ArrowDown')
    expect(screens().dataset.screen).toBe('intro')
    pass(150)
    key('ArrowDown')
    expect(screens().dataset.screen).toBe('feature')
  })

  it('브라우저의 뒤로 가기로 닫아도 같다', async () => {
    const { lastJuke, lastPage, book } = await toPage()
    await act(async () => {
      window.history.back()
      await new Promise((resolve) => setImmediate(resolve))
    })
    expect(window.location.hash).toBe('')
    expect(screens().dataset.screen).toBe('shelf')
    pass(SETTLE_MS)
    expect(screens().dataset.screen).toBe('intro')
    expect(lastPage()).toMatchObject({ open: false, jukebox: true })
    expect(lastJuke()).toMatchObject({ index: books.indexOf(book), lifted: true })
  })

  it('책 페이지 안에서 다른 권으로 넘긴 뒤 닫으면 보던 그 권이 뽑힌 책으로 돌아오고, 문장은 그 권의 것이다', async () => {
    const { lastJuke, lastPage, book } = await toPage()
    pass(1000)
    key('ArrowDown')
    pass(1000)
    key('ArrowDown')
    const turned = books[books.indexOf(book) + 2]
    expect(window.location.hash).toBe(bookHash(turned.no))
    pass(1000)
    key('Escape')
    pass(SETTLE_MS)
    expect(screens().dataset.screen).toBe('intro')
    expect(lastPage()).toMatchObject({ open: false, jukebox: true })
    expect(lastJuke()).toMatchObject({ index: books.indexOf(turned), lifted: true })
    expect(intro().dataset.book).toBe(String(turned.no))
    pass(jukeboxFlightMs())
    expect(intro().dataset.jukebox).toBe('hold')
    expect(card()!.querySelector('.juke__title')).toHaveTextContent(turned.title)
    expect(card()!.querySelector('.sr-only')).toHaveTextContent(quoteOf(turned.no))
  })

  it('날아가는 도중에 뒤로 가기로 닫히면 웰컴의 틀 그대로 바로 돌아온다(막히지 않는다)', async () => {
    const { lastJuke, lastPage } = await setup()
    const book = toHold(lastJuke)
    clickCover(book)
    pass(300)
    await act(async () => {
      window.history.back()
      await new Promise((resolve) => setImmediate(resolve))
    })
    expect(screens().dataset.screen).toBe('intro')
    expect(lastPage()).toMatchObject({ open: false, jukebox: true })
    expect(intro().dataset.jukebox).toBe('lift')
    // 책 페이지의 글은 나타난 적이 없다: 걷히는 글이 웰컴 위에 잠깐 끼지 않는다
    expect(bookPage()).toBeNull()
    pass(BOOK_WELCOME_RETURN_MS + 50)
    expect(screens()).not.toHaveAttribute('data-snap')
    expect(intro().dataset.jukebox).toBe('hold')
    key('ArrowDown')
    expect(screens().dataset.screen).toBe('feature')
  })
})

describe('지금대로인 길', () => {
  it('주소로 바로 연 책 페이지는 닫으면 서가다', async () => {
    window.history.replaceState(null, '', '#/book/7')
    const { lastPage } = await setup()
    expect(screens().dataset.screen).toBe('shelf')
    expect(lastPage()).toMatchObject({ open: true })
    expect(lastPage().jukebox).toBeFalsy()
    pass(1000)
    key('Escape')
    pass(3000)
    expect(screens().dataset.screen).toBe('shelf')
    expect(lastPage()).toMatchObject({ open: false })
    expect(lastPage().jukebox).toBeFalsy()
    expect(screens()).not.toHaveAttribute('data-snap')
  })

  it('전체 메뉴에서 다른 책을 고른 뒤 닫으면 서가다(연 곳을 잊는다)', async () => {
    const { lastPage, book } = await toPage()
    pass(1000)
    const other = books[(books.indexOf(book) + 5) % books.length]
    act(() => {
      fireEvent.click(document.querySelector('.menu-toggle')!)
    })
    act(() => {
      fireEvent.click(document.querySelector<HTMLElement>(`#site-menu [data-book="${other.no}"]`) ?? screen.getAllByRole('button', { name: new RegExp(other.title) })[0])
    })
    pass(3000)
    expect(window.location.hash).toBe(bookHash(other.no))
    key('Escape')
    pass(4000)
    expect(screens().dataset.screen).toBe('shelf')
    expect(lastPage().jukebox).toBeFalsy()
    expect(intro()).not.toHaveAttribute('data-jukebox')
  })
})

describe('날아가는 도중에 뒤로 가기로 돌아올 때의 글(2026-12-08 검수 지적)', () => {
  it('걷혔던 글이 다 찍힌 문장과 함께 통째로 되살아나지 않는다: 새로 놓여 문장은 비어 있고, 책이 놓인 뒤 처음부터 타이핑된다', async () => {
    const { lastJuke } = await setup()
    const book = toHold(lastJuke)
    // 문장이 다 찍힐 때까지 둔다
    pass(quoteChars(quoteOf(book.no)) * JUKEBOX.typeCharMs + 100)
    expect(card()!.querySelector('.juke__typed')!.textContent).toBe(quoteOf(book.no))
    clickCover(book)
    pass(500)
    const gone = card()!
    expect(gone).toHaveAttribute('data-out')
    await act(async () => {
      window.history.back()
      await new Promise((resolve) => setImmediate(resolve))
    })
    expect(intro().dataset.jukebox).toBe('lift')
    // 돌아오는 동안: 걷힌 글이 아니라 새로 놓인 글이고(등장의 박자로 다시 나온다), 문장은 한 글자도 없다
    expect(card()).not.toBe(gone)
    expect(document.querySelectorAll('.juke')).toHaveLength(1)
    expect(card()).not.toHaveAttribute('data-out')
    expect(card()!.querySelector('.juke__typed')!.textContent).toBe('')
    pass(BOOK_WELCOME_RETURN_MS - 100)
    expect(card()!.querySelector('.juke__typed')!.textContent).toBe('')
    // 책이 놓였다: 같은 문장이 처음부터
    pass(150)
    expect(intro().dataset.jukebox).toBe('hold')
    const typed = card()!.querySelector('.juke__typed')!.textContent!
    expect(typed.length).toBeGreaterThan(0)
    expect(typed.length).toBeLessThan(6)
    expect(card()!.querySelector('.sr-only')).toHaveTextContent(quoteOf(book.no))
  })
})
