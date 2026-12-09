import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TABBED_ATTR } from '../src/app/tabbing'
import { POINTER_HINT, SHELF_HINT } from '../src/chrome/PointerHint'
import { affiliations } from '../src/data/affiliations'
import { blurbs } from '../src/data/blurbs'
import { editorNotes } from '../src/data/editorNotes'
import { books, volumeNo } from '../src/data/books'
import { lectureThumbFallbackSrc, lectureThumbSrc, lectureVideoFor, lectureVideoSrc } from '../src/data/lectureVideos'
import { quotes } from '../src/data/quotes'
import { Intro } from '../src/intro/Intro'
import { JUKEBOX, jukeboxLayoutFor, jukeboxPlayerBox, jukeboxTypeMs, quoteChars } from '../src/intro/jukebox'
import { JUKEBOX_NOTE, jukeboxNoteSize, jukeboxTextVars } from '../src/intro/jukeboxText'
import type { JukeboxView } from '../src/intro/useJukebox'

// 썸네일의 밝기: jsdom에는 캔버스가 없어 실제로 잴 수 없다. 잰 값을 테스트가 정한다
const thumbTone = vi.hoisted(() => ({ value: null as null | 'dark' | 'light' }))
vi.mock('../src/intro/thumbTone', async (load) => ({
  ...(await load<typeof import('../src/intro/thumbTone')>()),
  thumbToneOf: () => thumbTone.value,
}))

/** 웰컴의 주크박스(슬라이스 5·6·7): 뽑힌 책의 글과 영상, 누르기, 멈춤 알림 */

const LAYOUT = jukeboxLayoutFor({ width: 1440, height: 900, peek: 70.8, coverAspect: books[0].coverAspect, lockupWidth: 552, lockupHeight: 259 })
const NO = 15
const BOOK = books.find((b) => b.no === NO)!

const view = (over: Partial<JukeboxView> = {}): JukeboxView => ({
  on: true,
  phase: 'hold',
  picked: { no: NO, index: books.indexOf(BOOK) },
  tinted: NO,
  away: true,
  shift: { x: -400, y: -240, scale: 0.62 },
  layout: LAYOUT,
  ...over,
})
const viewOf = (no: number, over: Partial<JukeboxView> = {}) => view({ picked: { no, index: books.findIndex((b) => b.no === no) }, tinted: no, ...over })

const q = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)
const px = (el: HTMLElement, prop: string) => parseFloat(el.style.getPropertyValue(prop))
const coverButton = () => screen.getByRole('button', { name: `${NO}권 ${BOOK.title} 자세히 보기` })
const videoButton = () => screen.getByRole('button', { name: `${BOOK.author} 강의 영상 재생` })

afterEach(() => {
  document.documentElement.removeAttribute(TABBED_ATTR)
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('주크박스의 글: 언제 놓이는가', () => {
  it('주크박스가 없으면(넣지 않는 환경) 글도 영상도 없다: 지금의 웰컴 그대로', () => {
    render(<Intro onOpenShelf={() => {}} />)
    expect(q('.juke')).toBeNull()
    expect(screen.getAllByRole('button')).toHaveLength(1)
  })

  it('줄이 도는 동안과 쉬는 동안에는 없다', () => {
    const { rerender } = render(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'spin' })} />)
    expect(q('.juke')).toBeNull()
    rerender(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'idle', picked: null, tinted: null })} />)
    expect(q('.juke')).toBeNull()
  })

  it('책이 올라오면 놓이고 머무는 동안 남는다', () => {
    const { rerender } = render(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'lift' })} />)
    const card = q('.juke')!
    expect(card).not.toHaveAttribute('data-out')
    rerender(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'hold' })} />)
    expect(q('.juke')).toBe(card)
  })

  it('책이 내려가기 시작하면 걷힌다: 걷히는 동안에는 누를 수도 읽을 수도 없다', () => {
    const { rerender } = render(<Intro onOpenShelf={() => {}} jukebox={view()} />)
    rerender(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'drop' })} />)
    expect(q('.juke')).toHaveAttribute('data-out')
    expect(q('.juke')).toHaveAttribute('inert')
    rerender(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'spin', picked: { no: 20, index: 19 } })} />)
    expect(q('.juke')).toBeNull()
  })

  it('배치를 잴 수 없으면 놓지 않는다', () => {
    render(<Intro onOpenShelf={() => {}} jukebox={view({ layout: null })} />)
    expect(q('.juke')).toBeNull()
  })

  it('저절로 바뀌는 글이라 읽기 도구에 알리지 않는다(aria-live 없음)', () => {
    render(<Intro onOpenShelf={() => {}} jukebox={view()} />)
    expect(document.querySelector('.juke [aria-live], .juke[aria-live], .juke [role="status"]')).toBeNull()
  })

  it('등장의 박자를 CSS에 넘긴다', () => {
    render(<Intro onOpenShelf={() => {}} jukebox={view()} />)
    const card = q('.juke')!
    for (const [name, value] of Object.entries(jukeboxTextVars())) expect(card.style.getPropertyValue(name)).toBe(value)
  })
})

describe('주크박스의 글: 도서명', () => {
  it('도서명 뒤에 위첨자 권 번호(두 자리)가 붙고, 오른쪽 끝이 앞표지의 오른쪽 선에 맞는다', () => {
    render(<Intro onOpenShelf={() => {}} jukebox={view()} />)
    const title = q('.juke__title')!
    expect(title).toHaveTextContent(`${BOOK.title}${volumeNo(NO)}`)
    const sup = title.querySelector('sup')!
    expect(sup).toHaveTextContent(volumeNo(NO))
    expect(sup).toHaveAttribute('aria-hidden', 'true')
    // 오른쪽 끝 = titleRight: 화면 오른쪽에서 여백 + 돌린 글 한 줄 + 간격만큼
    expect(px(title, 'right')).toBeCloseTo(LAYOUT.edge + LAYOUT.sideW + LAYOUT.coverGap, 0)
    expect(px(title, 'top')).toBeCloseTo(LAYOUT.textTop, 0)
    expect(px(title, 'font-size')).toBeCloseTo(LAYOUT.titleSize, 0)
  })

  it('쓸 수 있는 폭을 넘으면 넘지 않게 글자를 줄인다', () => {
    const need = LAYOUT.titleRoom * 2
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('juke__title') ? need : 0
    })
    render(<Intro onOpenShelf={() => {}} jukebox={view()} />)
    expect(px(q('.juke__title')!, 'font-size')).toBeCloseTo(LAYOUT.titleSize / 2, 0)
  })
})

describe('주크박스의 글: 돌린 글', () => {
  it('부제 뒤에 소속과 저자가 이어진다. "지음"은 없다', () => {
    render(<Intro onOpenShelf={() => {}} jukebox={view()} />)
    const side = q('.juke__side')!
    expect(side.querySelector('.juke__sub')).toHaveTextContent(blurbs[NO].subtitle)
    expect(side.querySelector('.juke__by')).toHaveTextContent(`${affiliations[NO]} ${BOOK.author}`)
    expect(side).not.toHaveTextContent('지음')
    expect(px(side, 'right')).toBeCloseTo(LAYOUT.edge, 0)
    expect(px(side, 'top')).toBeCloseTo(LAYOUT.textTop, 0)
    expect(px(side, 'font-size')).toBeCloseTo(LAYOUT.subSize, 0)
  })

  it('부제가 없는 권은 소속과 저자만', () => {
    render(<Intro onOpenShelf={() => {}} jukebox={view()} blurbs={{}} />)
    expect(q('.juke__sub')).toBeNull()
    expect(q('.juke__by')).toHaveTextContent(BOOK.author)
  })
})

describe('주크박스의 글: 한 줄 문장', () => {
  const mine = quotes.filter((item) => item.no === NO)

  it('그 책의 문장 하나를 무작위로 골라 문장 상자에 따옴표 없이 놓는다', () => {
    render(<Intro onOpenShelf={() => {}} jukebox={view()} random={() => 0.999} />)
    const quote = q('.juke__quote')!
    expect(quote).toHaveTextContent(mine.at(-1)!.text)
    // 화면의 글(타이핑된 글자 + 아직 나오지 않은 글자)은 문장 그대로다: 편집자가 정한 줄마다 줄바꿈 문자(2026-12-09)
    expect(q('.juke__quote-text')!.textContent).toBe(mine.at(-1)!.lines!.join('\n'))
    expect(px(quote, 'left')).toBeCloseTo(LAYOUT.quote.left, 0)
    expect(px(quote, 'top')).toBeCloseTo(LAYOUT.quote.top, 0)
    expect(px(quote, 'width')).toBeCloseTo(LAYOUT.quote.width, 0)
    expect(px(quote, 'height')).toBeCloseTo(LAYOUT.quote.height, 0)
    expect(px(q('.juke__quote-text')!, 'font-size')).toBeCloseTo(LAYOUT.quoteSize, 0)
  })

  it('머무는 동안 다시 그려져도 문장이 바뀌지 않는다', () => {
    const values = [0, 0.999]
    let i = 0
    const random = () => values[i++ % values.length]
    const { rerender } = render(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'lift' })} random={random} />)
    const first = q('.juke__quote-text')!.textContent
    rerender(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'hold' })} random={random} />)
    expect(q('.juke__quote-text')!.textContent).toBe(first)
  })

  it('주크박스가 고른 문장(view.quote)이 있으면 그 문장을 놓는다(머무는 시간을 그 문장의 길이로 잰다)', () => {
    render(<Intro onOpenShelf={() => {}} jukebox={view({ quote: mine[1].text })} random={() => 0} />)
    expect(q('.juke__quote-text')!.textContent).toBe(mine[1].text)
  })

  it('문장이 없으면(null) 문장 자리가 없다', () => {
    render(<Intro onOpenShelf={() => {}} jukebox={view({ quote: null })} />)
    expect(q('.juke__quote')).toBeNull()
  })

  it('상자 높이를 넘으면 넘지 않을 때까지 5%씩 줄인다', () => {
    // 글자 크기에 비례하는 높이: 처음 크기에서는 상자의 1.2배
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      if (!this.classList.contains('juke__quote-text')) return 0
      return (parseFloat(this.style.fontSize) / LAYOUT.quoteSize) * LAYOUT.quote.height * 1.2
    })
    render(<Intro onOpenShelf={() => {}} jukebox={view()} />)
    // 0.95⁴ ≈ 0.8145 < 1/1.2 ≈ 0.8333 < 0.95³
    expect(px(q('.juke__quote-text')!, 'font-size')).toBeCloseTo(LAYOUT.quoteSize * 0.95 ** 4, 1)
  })
})

describe('주크박스의 글: 문장의 타이핑(2026-12-07 편집자 조정)', () => {
  const TEXT = quotes.filter((item) => item.no === NO)[0].text
  const CHARS = [...TEXT]
  const typed = () => q('.juke__typed')!.textContent
  const untyped = () => q('.juke__untyped')!.textContent
  const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms))

  it('책이 놓이기 전(올라오는 중)에는 한 글자도 나오지 않는다: 문장 전체가 자리만 차지한다', () => {
    vi.useFakeTimers()
    render(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'lift', quote: TEXT })} />)
    expect(typed()).toBe('')
    expect(untyped()).toBe(TEXT)
    pass(JUKEBOX.liftMs * 3)
    expect(typed()).toBe('')
  })

  it('책이 놓이면 한 글자씩 나온다: 간격은 JUKEBOX.typeCharMs', () => {
    vi.useFakeTimers()
    const { rerender } = render(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'lift', quote: TEXT })} />)
    rerender(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'hold', quote: TEXT })} />)
    expect(typed()).toBe(CHARS[0])
    pass(JUKEBOX.typeCharMs)
    expect(typed()).toBe(CHARS.slice(0, 2).join(''))
    pass(JUKEBOX.typeCharMs * 3)
    expect(typed()).toBe(CHARS.slice(0, 5).join(''))
    expect(untyped()).toBe(CHARS.slice(5).join(''))
  })

  it('타이핑 중에도 글 전체는 문장 그대로다: 자리를 먼저 잡고 글자만 드러낸다(줄바꿈이 흔들리지 않는다)', () => {
    vi.useFakeTimers()
    render(<Intro onOpenShelf={() => {}} jukebox={view({ quote: TEXT })} />)
    for (let i = 0; i < 6; i++) {
      expect(q('.juke__quote-text')!.textContent).toBe(TEXT)
      pass(JUKEBOX.typeCharMs * 2)
    }
  })

  it('글자 수 × 간격이 지나면 다 나와 있고, 그 뒤로는 그대로다', () => {
    vi.useFakeTimers()
    render(<Intro onOpenShelf={() => {}} jukebox={view({ quote: TEXT })} />)
    pass(jukeboxTypeMs(quoteChars(TEXT)) - JUKEBOX.typeCharMs * 2)
    expect(untyped()).not.toBe('')
    pass(JUKEBOX.typeCharMs * 2)
    expect(typed()).toBe(TEXT)
    expect(untyped()).toBe('')
    pass(5000)
    expect(typed()).toBe(TEXT)
  })

  it('걷히는 동안(책이 내려간다)에도 나온 글자는 그대로다', () => {
    vi.useFakeTimers()
    const { rerender } = render(<Intro onOpenShelf={() => {}} jukebox={view({ quote: TEXT })} />)
    pass(jukeboxTypeMs(quoteChars(TEXT)))
    rerender(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'drop', quote: TEXT })} />)
    expect(typed()).toBe(TEXT)
  })

  it('읽기 도구에는 문장 전체가 한 번만 읽힌다: 타이핑되는 글은 장식이고 보이지 않는 글 하나가 문장을 전한다', () => {
    vi.useFakeTimers()
    render(<Intro onOpenShelf={() => {}} jukebox={view({ quote: TEXT })} />)
    const quote = q('.juke__quote')!
    expect(q('.juke__quote-text')).toHaveAttribute('aria-hidden', 'true')
    const spoken = quote.querySelectorAll('.sr-only')
    expect(spoken).toHaveLength(1)
    expect(spoken[0].textContent).toBe(TEXT)
    expect(spoken[0].closest('[aria-hidden]')).toBeNull()
    pass(JUKEBOX.typeCharMs * 5)
    expect(quote.querySelectorAll('.sr-only')[0].textContent).toBe(TEXT)
    expect(quote.querySelector('[aria-live]')).toBeNull()
  })
})

describe('주크박스의 글: 편집자의 한 마디(2026-12-07 편집자 조정)', () => {
  const NOTE = editorNotes[NO].join(' ')

  it('문장 아래, 영상과 같은 높이의 상자에 이름표와 그 책의 편집자의 한 마디를 한 문단으로 놓는다', () => {
    render(<Intro onOpenShelf={() => {}} jukebox={view()} />)
    const note = q('.juke__note')!
    expect(px(note, 'left')).toBeCloseTo(LAYOUT.note.left, 0)
    expect(px(note, 'top')).toBeCloseTo(LAYOUT.note.top, 0)
    expect(px(note, 'width')).toBeCloseTo(LAYOUT.note.width, 0)
    expect(px(note, 'height')).toBeCloseTo(LAYOUT.note.height, 0)
    expect(note.querySelector('.juke__note-label')!.textContent).toBe(JUKEBOX_NOTE.label)
    expect(note.querySelector('.juke__note-label')!.textContent).toBe('편집자의 한 마디')
    expect(note.querySelector('.juke__note-text')!.textContent).toBe(NOTE)
    // 왼쪽은 문장과 같은 선이다
    expect(px(note, 'left')).toBeCloseTo(px(q('.juke__quote')!, 'left'), 5)
  })

  it('글자 크기는 상자에 들게 계산한 값이다(jukeboxNoteSize)', () => {
    render(<Intro onOpenShelf={() => {}} jukebox={view()} />)
    expect(px(q('.juke__note')!, 'font-size')).toBeCloseTo(jukeboxNoteSize(NOTE, LAYOUT.note, 1440), 1)
  })

  it.each([23, 25, 39, 43])('영상이 없는 %i권에서도 같은 자리에 놓인다', (no) => {
    render(<Intro onOpenShelf={() => {}} jukebox={viewOf(no)} />)
    const note = q('.juke__note')!
    expect(px(note, 'left')).toBeCloseTo(LAYOUT.note.left, 0)
    expect(px(note, 'top')).toBeCloseTo(LAYOUT.note.top, 0)
    expect(note.querySelector('.juke__note-text')!.textContent).toBe(editorNotes[no].join(' '))
  })

  it('책이 올라오는 동안부터 놓여 있다(도서명·부제와 함께 나타난다: 박자는 CSS)', () => {
    render(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'lift' })} />)
    expect(q('.juke__note-text')!.textContent).toBe(NOTE)
  })
})

describe('주크박스의 글: 누르면 책 페이지로', () => {
  it('앞표지 상자 위의 보이지 않는 버튼을 누르면 그 책을 연다', () => {
    const onOpenBook = vi.fn()
    render(<Intro onOpenShelf={() => {}} jukebox={view()} onOpenBook={onOpenBook} />)
    const cover = coverButton()
    expect(px(cover, 'left')).toBeCloseTo(LAYOUT.cover.left, 0)
    expect(px(cover, 'top')).toBeCloseTo(LAYOUT.cover.top, 0)
    expect(px(cover, 'width')).toBeCloseTo(LAYOUT.cover.width, 0)
    expect(px(cover, 'height')).toBeCloseTo(LAYOUT.cover.height, 0)
    fireEvent.click(cover)
    expect(onOpenBook).toHaveBeenCalledWith(NO)
  })

  it('도서명을 눌러도 그 책을 연다', () => {
    const onOpenBook = vi.fn()
    render(<Intro onOpenShelf={() => {}} jukebox={view()} onOpenBook={onOpenBook} />)
    fireEvent.click(q('.juke__title')!)
    expect(onOpenBook).toHaveBeenCalledWith(NO)
  })
})

describe('주크박스의 영상', () => {
  const id = lectureVideoFor(NO)!

  it('왼쪽 아래 영상 상자에 썸네일과 재생 표시가 놓인다. 저절로 틀지 않는다', () => {
    render(<Intro onOpenShelf={() => {}} jukebox={view()} />)
    const button = videoButton()
    expect(button).toHaveClass('juke__video')
    expect(px(button, 'left')).toBeCloseTo(LAYOUT.video.left, 0)
    expect(px(button, 'top')).toBeCloseTo(LAYOUT.video.top, 0)
    expect(px(button, 'width')).toBeCloseTo(LAYOUT.video.width, 0)
    expect(px(button, 'height')).toBeCloseTo(LAYOUT.video.height, 0)
    const thumb = button.querySelector('img')!
    expect(thumb).toHaveAttribute('src', lectureThumbSrc(id))
    expect(thumb).toHaveAttribute('alt', '')
    expect(button.querySelector('.juke__play')).toHaveAttribute('aria-hidden', 'true')
    expect(q('.juke iframe')).toBeNull()
  })

  it('썸네일을 받지 못하면 작은 그림으로 한 번 바꾼다', () => {
    render(<Intro onOpenShelf={() => {}} jukebox={view()} />)
    const thumb = videoButton().querySelector('img')!
    fireEvent.error(thumb)
    expect(thumb).toHaveAttribute('src', lectureThumbFallbackSrc(id))
    fireEvent.error(thumb)
    expect(thumb).toHaveAttribute('src', lectureThumbFallbackSrc(id))
  })

  it('재생 표시(▶)의 색은 썸네일의 밝기로 정한다(2026-12-08 편집자 요청): 어두운 그림 dark(흰 ▶), 밝은 그림 light(어두운 ▶)', () => {
    thumbTone.value = 'light'
    render(<Intro onOpenShelf={() => {}} jukebox={view()} />)
    const button = videoButton()
    const thumb = button.querySelector('img')!
    // 그림의 픽셀을 읽으려면 다른 출처(i.ytimg.com)의 그림을 CORS로 받아야 한다
    expect(thumb).toHaveAttribute('crossorigin', 'anonymous')
    // 그림이 오기 전에는 정하지 않는다
    expect(button).not.toHaveAttribute('data-tone')
    fireEvent.load(thumb)
    expect(button).toHaveAttribute('data-tone', 'light')
    // 대체 그림으로 바뀌면 그 그림으로 다시 잰다
    thumbTone.value = 'dark'
    fireEvent.error(thumb)
    fireEvent.load(thumb)
    expect(button).toHaveAttribute('data-tone', 'dark')
    thumbTone.value = null
  })

  it('밝기를 잴 수 없으면(캔버스 없음·막힘) 정하지 않는다: CSS의 기본(흰 ▶)', () => {
    thumbTone.value = null
    render(<Intro onOpenShelf={() => {}} jukebox={view()} />)
    fireEvent.load(videoButton().querySelector('img')!)
    expect(videoButton()).not.toHaveAttribute('data-tone')
  })

  it.each([23, 25, 39, 43])('영상이 없는 %i권에는 영상 자리가 나오지 않는다', (no) => {
    render(<Intro onOpenShelf={() => {}} jukebox={viewOf(no)} />)
    expect(q('.juke')).not.toBeNull()
    expect(q('.juke__video')).toBeNull()
  })

  it('누르면 그 자리에서 튼다: 유튜브 플레이어와 영상 닫기 버튼이 생긴다', () => {
    render(<Intro onOpenShelf={() => {}} jukebox={view()} />)
    fireEvent.click(videoButton())
    const frame = q<HTMLIFrameElement>('.juke__video iframe')!
    expect(frame).toHaveAttribute('src', lectureVideoSrc(id))
    expect(frame).toHaveAttribute('title', `${BOOK.author} 강의 영상`)
    expect(frame.getAttribute('allow')).toContain('autoplay')
    expect(frame).toHaveAttribute('allowfullscreen')
    expect(frame).toHaveAttribute('referrerpolicy', 'strict-origin-when-cross-origin')
    expect(screen.queryByRole('button', { name: `${BOOK.author} 강의 영상 재생` })).toBeNull()
    // 플레이어 상자: 영상 상자의 왼쪽 아래에 맞추고 폭을 16px의 배수로 내림한다(정확한 16:9)
    const box = q('.juke__video')!
    const player = jukeboxPlayerBox(LAYOUT.video)
    expect(px(box, 'left')).toBeCloseTo(player.left, 0)
    expect(px(box, 'top')).toBeCloseTo(player.top, 0)
    expect(px(box, 'width')).toBe(player.width)
    expect(px(box, 'height')).toBe(player.height)
    // 닫기 버튼: 영상의 왼쪽 위 바깥. 키보드가 바로 닿게 포커스가 온다
    const close = screen.getByRole('button', { name: '영상 닫기' })
    // 대괄호·상자 없는 글자 버튼(2026-12-07 편집자 요청)
    expect(close).not.toHaveClass('bracket')
    expect(close.textContent).toBe('영상 닫기')
    expect(px(close, 'left')).toBeCloseTo(LAYOUT.video.left, 0)
    expect(px(close, 'top')).toBeCloseTo(LAYOUT.video.top, 0)
    expect(close).toHaveFocus()
  })

  it('영상 닫기를 누르면 플레이어를 없애고 썸네일로 돌아온다', () => {
    render(<Intro onOpenShelf={() => {}} jukebox={view()} />)
    fireEvent.click(videoButton())
    fireEvent.click(screen.getByRole('button', { name: '영상 닫기' }))
    expect(q('.juke iframe')).toBeNull()
    expect(screen.queryByRole('button', { name: '영상 닫기' })).toBeNull()
    expect(videoButton()).toHaveFocus()
  })

  it('트는 중에 웰컴을 떠나면(주크박스가 꺼지면) 영상을 없앤다', () => {
    const { rerender } = render(<Intro onOpenShelf={() => {}} jukebox={view()} />)
    fireEvent.click(videoButton())
    rerender(<Intro onOpenShelf={() => {}} jukebox={view({ on: false, phase: 'idle', picked: null, tinted: null })} />)
    expect(document.querySelector('iframe')).toBeNull()
    expect(q('.juke')).toBeNull()
  })
})

describe('주크박스의 멈춤 알림(Q13)', () => {
  const held = (onHold: ReturnType<typeof vi.fn>) => onHold.mock.calls.at(-1)?.[0]

  it.each([
    ['앞표지', () => coverButton()],
    ['도서명', () => q('.juke__title')!],
    ['문장', () => q('.juke__quote-text')!],
    ['편집자의 한 마디', () => q('.juke__note-body')!],
    ['영상', () => videoButton()],
  ])('포인터가 %s 위에 있는 동안 잡고, 벗어나면 놓는다', (_name, target) => {
    const onHold = vi.fn()
    render(<Intro onOpenShelf={() => {}} jukebox={view()} onJukeboxHold={onHold} />)
    expect(held(onHold)).not.toBe(true)
    fireEvent.pointerEnter(target())
    expect(held(onHold)).toBe(true)
    fireEvent.pointerLeave(target())
    expect(held(onHold)).toBe(false)
  })

  it('키보드 포커스가 앞표지 버튼·영상에 있는 동안 잡고, 나가면 놓는다', () => {
    const onHold = vi.fn()
    render(<Intro onOpenShelf={() => {}} jukebox={view()} onJukeboxHold={onHold} />)
    document.documentElement.setAttribute(TABBED_ATTR, '')
    act(() => coverButton().focus())
    expect(held(onHold)).toBe(true)
    // 안에서 옮겨 가는 동안에는 놓지 않는다
    act(() => videoButton().focus())
    expect(held(onHold)).toBe(true)
    act(() => screen.getByRole('button', { name: '서가 보기' }).focus())
    expect(held(onHold)).toBe(false)
  })

  it('마우스로 눌러 생긴 포커스로는 잡지 않는다', () => {
    const onHold = vi.fn()
    render(<Intro onOpenShelf={() => {}} jukebox={view()} onJukeboxHold={onHold} />)
    act(() => videoButton().focus())
    expect(held(onHold)).not.toBe(true)
  })

  it('영상을 트는 동안 잡고, 닫으면 놓는다', () => {
    const onHold = vi.fn()
    render(<Intro onOpenShelf={() => {}} jukebox={view()} onJukeboxHold={onHold} />)
    fireEvent.pointerEnter(videoButton())
    fireEvent.click(videoButton())
    expect(held(onHold)).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: '영상 닫기' }))
    expect(held(onHold)).toBe(false)
  })

  it('잡은 채로 글이 사라지면(웰컴을 떠났다) 놓았다고 알린다', () => {
    const onHold = vi.fn()
    const { rerender } = render(<Intro onOpenShelf={() => {}} jukebox={view()} onJukeboxHold={onHold} />)
    fireEvent.pointerEnter(coverButton())
    expect(held(onHold)).toBe(true)
    rerender(<Intro onOpenShelf={() => {}} jukebox={view({ on: false, phase: 'idle', picked: null })} onJukeboxHold={onHold} />)
    expect(held(onHold)).toBe(false)
  })
})

describe('창 크기가 바뀌면', () => {
  it('글과 영상의 자리가 새 배치를 따른다', () => {
    const { rerender } = render(<Intro onOpenShelf={() => {}} jukebox={view()} />)
    const small = jukeboxLayoutFor({ width: 1100, height: 700, peek: 55, coverAspect: books[0].coverAspect, lockupWidth: 552, lockupHeight: 259 })
    rerender(<Intro onOpenShelf={() => {}} jukebox={view({ layout: small })} />)
    expect(px(coverButton(), 'left')).toBeCloseTo(small.cover.left, 0)
    expect(px(videoButton(), 'width')).toBeCloseTo(small.video.width, 0)
    expect(px(q('.juke__quote')!, 'left')).toBeCloseTo(small.quote.left, 0)
    expect(px(q('.juke__note')!, 'top')).toBeCloseTo(small.note.top, 0)
    expect(px(q('.juke__note')!, 'width')).toBeCloseTo(small.note.width, 0)
    expect(px(q('.juke__title')!, 'font-size')).toBeCloseTo(small.titleSize, 0)
    expect(px(q('.juke__quote-text')!, 'font-size')).toBeCloseTo(small.quoteSize, 0)
    expect(px(q('.juke__side')!, 'font-size')).toBeCloseTo(small.subSize, 0)
  })
})

describe('주크박스의 글: 앞표지 위에서 포인터가 멈추면 "자세히 보기"(서가의 정면 책과 같다. 2026-12-07 편집자 요청)', () => {
  const hint = () => document.querySelector<HTMLElement>('.phint')
  const rest = () => act(() => void vi.advanceTimersByTime(POINTER_HINT.stillMs))
  const cover = () => document.querySelector<HTMLElement>('.juke__cover')!

  it('책이 놓인 뒤 앞표지 위에서 마우스가 멈추면 포인터 옆에 글이 나오고, 떠나거나 누르면 거둔다. 손가락으로는 나오지 않는다', () => {
    vi.useFakeTimers()
    try {
      render(<Intro onOpenShelf={() => {}} jukebox={view()} />)
      fireEvent.pointerMove(cover(), { pointerType: 'mouse', clientX: 900, clientY: 400 })
      expect(hint()).toBeNull()
      rest()
      expect(hint()!.textContent).toBe(SHELF_HINT)
      expect(hint()!.style.left).toBe('900px')
      expect(hint()!.style.top).toBe('400px')
      fireEvent.pointerLeave(cover(), { pointerType: 'mouse' })
      expect(hint()).toBeNull()
      fireEvent.pointerMove(cover(), { pointerType: 'mouse', clientX: 910, clientY: 410 })
      rest()
      expect(hint()).not.toBeNull()
      fireEvent.pointerDown(cover(), { pointerType: 'mouse' })
      expect(hint()).toBeNull()
      fireEvent.pointerMove(cover(), { pointerType: 'touch', clientX: 910, clientY: 410 })
      rest()
      expect(hint()).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('책이 내려가기 시작하거나 글이 걷히면 나와 있던 글을 거둔다', () => {
    vi.useFakeTimers()
    try {
      const { rerender } = render(<Intro onOpenShelf={() => {}} jukebox={view()} />)
      fireEvent.pointerMove(cover(), { pointerType: 'mouse', clientX: 900, clientY: 400 })
      rest()
      expect(hint()).not.toBeNull()
      rerender(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'drop' })} />)
      expect(hint()).toBeNull()
      // 다시 올라온 뒤 나온 글은 주크박스가 꺼지면(글이 통째로 사라지면) 함께 사라진다
      rerender(<Intro onOpenShelf={() => {}} jukebox={view()} />)
      fireEvent.pointerMove(cover(), { pointerType: 'mouse', clientX: 900, clientY: 400 })
      rest()
      expect(hint()).not.toBeNull()
      rerender(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'idle', picked: null, tinted: null })} />)
      expect(hint()).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('책 페이지로 날아가던 책이 도중에 돌아온다(브라우저의 뒤로 가기. 2026-12-08 검수 지적)', () => {
  it('걷혔던 글을 그대로 되살리지 않는다: 새로 놓여 등장의 박자로 다시 나오고, 문장은 비어 있다가 책이 놓인 뒤 처음부터 타이핑된다', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    const { rerender } = render(<Intro onOpenShelf={() => {}} jukebox={view()} />)
    const total = quoteChars(q('.juke__quote-text')!.textContent)
    act(() => vi.advanceTimersByTime(jukeboxTypeMs(total) + 100))
    expect(q('.juke__typed')!.textContent).toHaveLength(total)
    // 앞표지를 눌러 날아간다: 글이 걷힌다
    rerender(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'leave' })} hop="out" />)
    const gone = q('.juke')!
    expect(gone).toHaveAttribute('data-out')
    // 도중에 돌아온다: 같은 책이 다시 올라오는 중(lift)이다
    rerender(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'lift' })} hop="in" />)
    const back = q('.juke')!
    expect(back).not.toBe(gone)
    expect(back).not.toHaveAttribute('data-out')
    expect(document.querySelectorAll('.juke')).toHaveLength(1)
    expect(q('.juke__typed')!.textContent).toBe('')
    act(() => vi.advanceTimersByTime(600))
    expect(q('.juke__typed')!.textContent).toBe('')
    // 책이 놓였다: 처음부터
    rerender(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'hold' })} />)
    expect(q('.juke')).toBe(back)
    expect(q('.juke__typed')!.textContent).toHaveLength(1)
    act(() => vi.advanceTimersByTime(JUKEBOX.typeCharMs * 2))
    expect(q('.juke__typed')!.textContent).toHaveLength(3)
  })

  it('평소의 흐름(올라오는 중 → 머무는 중 → 내려가는 중)에서는 글이 새로 놓이지 않는다', () => {
    const { rerender } = render(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'lift' })} />)
    const first = q('.juke')!
    rerender(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'hold' })} />)
    rerender(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'drop' })} />)
    expect(q('.juke')).toBe(first)
  })
})

describe('주크박스의 조작부: 일시정지 · 다음 (2026-12-08 편집자 요청)', () => {
  const nextButton = () => screen.getByRole('button', { name: '다음 책' })
  const pauseButton = () => screen.getByRole('button', { name: '일시정지' })
  /** 문장이 다 타이핑될 때까지 보낸다: 조작부는 그 뒤에 나타난다 */
  const typeAll = () => act(() => vi.advanceTimersByTime(20000))
  const draw = (ui: Parameters<typeof render>[0]) => {
    const result = render(ui)
    typeAll()
    return result
  }
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  })

  it('문장이 다 타이핑된 뒤에 나타난다(2026-12-08 3차 편집자 요청): 그 전에는 보이지도 눌리지도 않는다(data-on 없음 · inert)', () => {
    const { rerender } = render(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'lift' })} />)
    const row = q('.juke__controls')!
    expect(row).not.toHaveAttribute('data-on')
    expect(row).toHaveAttribute('inert')
    // 책이 놓여 타이핑이 도는 동안에도 아직이다
    rerender(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'hold' })} />)
    act(() => vi.advanceTimersByTime(JUKEBOX.typeCharMs * 2))
    expect(q('.juke__untyped')!.textContent).not.toBe('')
    expect(row).not.toHaveAttribute('data-on')
    expect(row).toHaveAttribute('inert')
    // 마지막 글자가 찍히면 나타난다
    typeAll()
    expect(q('.juke__untyped')!.textContent).toBe('')
    expect(row).toHaveAttribute('data-on')
    expect(row).not.toHaveAttribute('inert')
  })

  it('문장의 시작선에서, 편집자의 한 마디의 윗선 바로 위에 버튼 둘이 나란히 놓인다(자리는 배치의 controls)', () => {
    draw(<Intro onOpenShelf={() => {}} jukebox={view()} />)
    const row = q('.juke__controls')!
    expect(row).toHaveAttribute('role', 'group')
    expect(row).toHaveAccessibleName('책 넘기기')
    expect(px(row, 'left')).toBeCloseTo(LAYOUT.controls.left, 0)
    expect(px(row, 'top')).toBeCloseTo(LAYOUT.controls.top, 0)
    expect(px(row, 'height')).toBeCloseTo(LAYOUT.controls.height, 0)
    expect([...row.querySelectorAll('button')]).toEqual([pauseButton(), nextButton()])
    for (const button of row.querySelectorAll('button')) expect(button).toHaveAttribute('type', 'button')
    // 일시정지는 그림만(CSS가 그린다), 다음은 글자 `다음`(대괄호 없음. 읽기 도구용 이름은 "다음 책")
    expect(pauseButton().textContent).toBe('')
    expect(nextButton().textContent).toBe('다음')
    // 이전 책 버튼(◀)은 없다
    expect(screen.queryByRole('button', { name: '이전 책' })).toBeNull()
  })

  it('탭 순서는 읽는 순서다: 앞표지 버튼 → 일시정지 → 다음 → 영상', () => {
    draw(<Intro onOpenShelf={() => {}} jukebox={view()} />)
    const order = [...q('.juke')!.querySelectorAll('button')]
    expect(order).toEqual([coverButton(), pauseButton(), nextButton(), videoButton()])
  })

  it('영상이 없는 권에도 같은 자리에 놓인다', () => {
    const bare = books.find((b) => lectureVideoFor(b.no) === null)!
    draw(<Intro onOpenShelf={() => {}} jukebox={viewOf(bare.no)} />)
    expect(px(q('.juke__controls')!, 'top')).toBeCloseTo(LAYOUT.controls.top, 0)
  })

  it('`다음`을 누르면 다음 책으로 넘기라고 알린다', () => {
    const onSkip = vi.fn()
    draw(<Intro onOpenShelf={() => {}} jukebox={view()} onJukeboxSkip={onSkip} />)
    fireEvent.click(nextButton())
    expect(onSkip).toHaveBeenCalledTimes(1)
  })

  it('일시정지: 누르면 알리고, 멈춘 동안에는 그림이 재생 삼각형으로 바뀌며(data-paused) 이름이 "다시 재생"이다. 다시 누르면 풀라고 알린다', () => {
    const onPause = vi.fn()
    const { rerender } = draw(<Intro onOpenShelf={() => {}} jukebox={view()} onJukeboxPause={onPause} />)
    const button = pauseButton()
    expect(button).not.toHaveAttribute('data-paused')
    fireEvent.click(button)
    expect(onPause).toHaveBeenCalledTimes(1)
    rerender(<Intro onOpenShelf={() => {}} jukebox={view({ paused: true })} onJukeboxPause={onPause} />)
    expect(screen.getByRole('button', { name: '다시 재생' })).toBe(button)
    expect(button).toHaveAttribute('data-paused')
    expect(button).toHaveClass('juke__pause')
    // 이름이 바뀌는 방식이라 aria-pressed는 쓰지 않는다(둘을 겹치지 않는다)
    expect(button).not.toHaveAttribute('aria-pressed')
    fireEvent.click(button)
    expect(onPause).toHaveBeenCalledTimes(2)
  })

  it('포인터가 조작부 위에 있는 동안 잡고(올려 둔 채로는 넘어가지 않는다), 벗어나면 놓는다', () => {
    const onHold = vi.fn()
    draw(<Intro onOpenShelf={() => {}} jukebox={view()} onJukeboxHold={onHold} />)
    fireEvent.pointerEnter(q('.juke__controls')!)
    expect(onHold).toHaveBeenLastCalledWith(true)
    fireEvent.pointerLeave(q('.juke__controls')!)
    expect(onHold).toHaveBeenLastCalledWith(false)
  })

  it('키보드 포커스가 조작부의 버튼에 있는 동안에도 잡는다', () => {
    const onHold = vi.fn()
    draw(<Intro onOpenShelf={() => {}} jukebox={view()} onJukeboxHold={onHold} />)
    document.documentElement.setAttribute(TABBED_ATTR, '')
    act(() => nextButton().focus())
    expect(onHold).toHaveBeenLastCalledWith(true)
    act(() => nextButton().blur())
    expect(onHold).toHaveBeenLastCalledWith(false)
  })

  it('걷히는 동안에는 누를 수 없고(inert), 저절로 바뀌는 화면이라 알림(aria-live)도 없다', () => {
    draw(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'drop' })} />)
    expect(q('.juke')).toHaveAttribute('inert')
    expect(q('.juke')!.querySelector('[aria-live], [role="status"]')).toBeNull()
  })

  it('키보드로 `다음`을 눌러 넘겼으면 다음에 올라온 책의 `다음`으로 포커스가 이어진다(걷힌 글과 함께 포커스를 잃지 않는다)', () => {
    const other = books.find((b) => b.no === NO + 4)!
    document.documentElement.setAttribute(TABBED_ATTR, '')
    const { rerender } = draw(<Intro onOpenShelf={() => {}} jukebox={view()} onJukeboxSkip={() => {}} />)
    act(() => nextButton().focus())
    fireEvent.click(nextButton())
    rerender(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'drop' })} onJukeboxSkip={() => {}} />)
    rerender(<Intro onOpenShelf={() => {}} jukebox={viewOf(other.no, { phase: 'spin' })} onJukeboxSkip={() => {}} />)
    rerender(<Intro onOpenShelf={() => {}} jukebox={viewOf(other.no, { phase: 'lift' })} onJukeboxSkip={() => {}} />)
    // 버튼은 문장이 다 찍힌 뒤에 나타난다: 그때 포커스를 옮긴다
    expect(nextButton()).not.toHaveFocus()
    rerender(<Intro onOpenShelf={() => {}} jukebox={viewOf(other.no, { phase: 'hold' })} onJukeboxSkip={() => {}} />)
    typeAll()
    expect(nextButton()).toHaveFocus()
    expect(q('.juke__title')).toHaveTextContent(other.title)
  })

  it('키보드로 넘긴 뒤 타이핑되는 동안 포커스를 다른 곳(앞표지)으로 옮겼으면, 버튼이 나타나도 그 포커스를 빼앗지 않는다', () => {
    const other = books.find((b) => b.no === NO + 4)!
    document.documentElement.setAttribute(TABBED_ATTR, '')
    const { rerender } = draw(<Intro onOpenShelf={() => {}} jukebox={view()} onJukeboxSkip={() => {}} />)
    act(() => nextButton().focus())
    fireEvent.click(nextButton())
    rerender(<Intro onOpenShelf={() => {}} jukebox={view({ phase: 'drop' })} onJukeboxSkip={() => {}} />)
    rerender(<Intro onOpenShelf={() => {}} jukebox={viewOf(other.no, { phase: 'spin' })} onJukeboxSkip={() => {}} />)
    rerender(<Intro onOpenShelf={() => {}} jukebox={viewOf(other.no, { phase: 'hold' })} onJukeboxSkip={() => {}} />)
    const cover = q<HTMLElement>('.juke__cover')!
    act(() => cover.focus())
    typeAll()
    expect(q('.juke__controls')).toHaveAttribute('data-on')
    expect(cover).toHaveFocus()
  })

  it('마우스로 눌러 넘겼으면 포커스를 옮기지 않는다. 넘어가지 않을 누름(올라오는 중)도 적어 두지 않는다', () => {
    const other = books.find((b) => b.no === NO + 4)!
    const { rerender } = draw(<Intro onOpenShelf={() => {}} jukebox={view()} onJukeboxSkip={() => {}} />)
    fireEvent.click(nextButton())
    rerender(<Intro onOpenShelf={() => {}} jukebox={viewOf(other.no, { phase: 'spin' })} onJukeboxSkip={() => {}} />)
    rerender(<Intro onOpenShelf={() => {}} jukebox={viewOf(other.no, { phase: 'hold' })} onJukeboxSkip={() => {}} />)
    typeAll()
    expect(nextButton()).not.toHaveFocus()
    // 키보드로 눌렀어도 올라오는 중이면 넘어가지 않는다: 나중에 저절로 올라온 책이 포커스를 가져가지 않는다
    rerender(<Intro onOpenShelf={() => {}} jukebox={viewOf(other.no, { phase: 'spin' })} onJukeboxSkip={() => {}} />)
    rerender(<Intro onOpenShelf={() => {}} jukebox={viewOf(other.no, { phase: 'lift' })} onJukeboxSkip={() => {}} />)
    document.documentElement.setAttribute(TABBED_ATTR, '')
    act(() => nextButton().focus())
    fireEvent.click(nextButton())
    act(() => nextButton().blur())
    rerender(<Intro onOpenShelf={() => {}} jukebox={viewOf(NO, { phase: 'spin' })} onJukeboxSkip={() => {}} />)
    rerender(<Intro onOpenShelf={() => {}} jukebox={viewOf(NO, { phase: 'hold' })} onJukeboxSkip={() => {}} />)
    typeAll()
    expect(nextButton()).not.toHaveFocus()
  })
})
