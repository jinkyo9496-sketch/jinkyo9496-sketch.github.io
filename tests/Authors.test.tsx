import { readFileSync } from 'node:fs'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { Authors, AUTHORS_COPY, AUTHORS_HINT } from '../src/authors/Authors'
import { AUTHORS } from '../src/authors/layout'
import { TABBED_ATTR } from '../src/app/tabbing'
import { affiliations } from '../src/data/affiliations'
import { authorPhotos } from '../src/data/authorPhotos'
import { books } from '../src/data/books'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const strip = () => screen.getByRole('region', { name: '듣는 서가명강' })
const shown = () => within(strip()).getAllByRole('img')
const items = () => [...strip().querySelectorAll<HTMLElement>('.authors__item')]

/**
 * 저자 화면(2026-12-04 편집자 요청): 서가 아래에 문구(큰 문구 + 세 줄의 작은 문구)와 저자 사진 네 장이 놓이고 사진은 천천히 흐른다.
 * 포인터를 올리면 흐름이 멈추고, 그 사진이 커지며 옆의 사진을 살짝 밀어낸다. 사진 줄은 좌우로 끌거나 `<` `>`로 넘긴다.
 */
describe('Authors: 흐르는 저자 사진', () => {
  it('shows the four photos once to assistive tech, named by book and author, and repeats them as decoration', () => {
    render(<Authors active />)
    expect(authorPhotos.map((p) => p.no)).toEqual([45, 46, 47, 48])
    expect(shown()).toHaveLength(4)
    for (const photo of authorPhotos) {
      const book = books.find((b) => b.no === photo.no)!
      expect(within(strip()).getByRole('img', { name: `${book.no}권 ${book.title}, ${book.author}` })).toHaveAttribute('src', photo.src)
    }
    // 끊김 없이 돌게 한 벌을 더 그린다: 읽기 도구에는 한 번만
    expect(items()).toHaveLength(8)
    expect(items().filter((el) => el.getAttribute('aria-hidden') === 'true')).toHaveLength(4)
  })

  it('has the copy above the photos: the big title (the focus anchor) and a three-line lead, no label', () => {
    render(<Authors active />)
    const title = screen.getByRole('heading', { level: 1, name: AUTHORS_COPY.title })
    expect(AUTHORS_COPY.title).toBe('듣는 서가명강')
    expect(title).toHaveClass('authors__anchor')
    expect(title).toHaveAttribute('tabindex', '-1')
    expect(strip().querySelector('.authors__lead')).toHaveTextContent(/유튜브/)
    expect(strip().querySelectorAll('.authors__lead > span')).toHaveLength(3)
    expect(strip().querySelector('.authors__label')).toBeNull()
    // 작은 문구는 큰 문구의 오른쪽에 붙고, 작은 글자·좁은 행간으로 아래(큰 문구의 글줄)에 맞춘다
    const copyCss = readFileSync('src/authors/authors.css', 'utf8')
    expect(copyCss).toMatch(/\.authors__copy \{[^}]*display:\s*flex;[^}]*align-items:\s*last baseline;[^}]*justify-content:\s*flex-start/)
    // 큰 문구의 굵기: 2026-12-07 편집자 요청으로 400 → 500 → 600으로 두 번 올렸다
    expect(copyCss).toMatch(/\.authors__title \{[^}]*font-weight:\s*600;/)
    expect(copyCss).toMatch(/\.authors__lead \{[^}]*font-size:\s*clamp\(13px, 1\.05vw, 16px\);[^}]*line-height:\s*1\.45/)
  })

  it('lays a line from the book over the empty side of each photo, on a darkened patch (2026-12-04)', () => {
    render(<Authors active />)
    const quotes = items().map((el) => el.querySelector('.authors__quote'))
    expect(quotes.every(Boolean)).toBe(true)
    expect(authorPhotos.map((p) => p.side)).toEqual(['left', 'right', 'right', 'right'])
    authorPhotos.forEach((photo, i) => {
      // 줄바꿈은 편집자가 정한 대로: 줄마다 한 덩이
      expect([...quotes[i]!.querySelectorAll('.authors__lines > span')].map((el) => el.textContent!.trim())).toEqual([...photo.quote])
      expect(quotes[i]).toHaveAttribute('data-side', photo.side)
    })
    expect(authorPhotos.map((p) => p.quote)).toEqual([
      ['"독성 폐기물을 최빈국 저소득 국가에', '내버리는 것에 대한 경제학적 논리는', '흠잡을 데 없이 완벽하다"는 말이 있다.', '과연 그럴까?'],
      ['예로부터 리더들은', '겉으로는 공자와 맹자를 말하고', '뒤에서는 몰래 한비자를 읽었다.'],
      ['보통 외계인이라 하면', '지적 고등생명체를 떠올리지만,', '우리가 처음 접할 외계인은', '눈에 보이지 않는', '미생물일 가능성이 크다.'],
      ['CT 사진을 보고 병을 맞추는 건', '훈련된 비둘기도 가능하다.', 'AI가 정답을 알려주는 시대,', '인간의 일은 기계가 빠트린', '중간 과정을 채우는 일이다.'],
    ])
    // 작은 사진에서는 문장이 아래쪽으로 내려간다(옆 자리에는 다 들어가지 않는다)
    expect(readFileSync('src/authors/authors.css', 'utf8')).toMatch(/@container \(max-height: 299px\) \{\s*\.authors__quote,/)
    // 깔개와 글자색은 토큰으로
    const css = readFileSync('src/authors/authors.css', 'utf8')
    expect(css).toMatch(/\.authors__quote \{[^}]*background:\s*linear-gradient\(to right, var\(--photo-scrim\)/)
    expect(css).toMatch(/\.authors__quote\[data-side='right'\] \{[^}]*linear-gradient\(to left, var\(--photo-scrim\)/)
    expect(readFileSync('src/index.css', 'utf8')).toMatch(/--photo-scrim:\s*rgba\(17, 17, 17, 0\.\d+\)/)
  })

  it('credits the book and the author on the other side of each photo: title with the number as superscript, affiliation and name', () => {
    render(<Authors active />)
    const credits = items().slice(0, 4).map((el) => el.querySelector<HTMLElement>('.authors__credit')!)
    // 문장의 반대편
    expect(credits.map((el) => el.dataset.side)).toEqual(['right', 'left', 'left', 'left'])
    authorPhotos.forEach((photo, i) => {
      const book = books.find((b) => b.no === photo.no)!
      const title = credits[i].querySelector('.authors__book')!
      // 권수는 `No.` 없이 두 자리 숫자로 적는다(2026-12-04 편집자 요청)
      expect(title.querySelector('sup')!.textContent).toBe(String(book.no).padStart(2, '0'))
      expect(title.firstChild!.textContent).toBe(book.title)
      expect(credits[i].querySelector('.authors__by')).toHaveTextContent(`${affiliations[book.no]} ${book.author}`)
    })
    expect(credits[0].querySelector('.authors__by')).toHaveTextContent('환경대학원 교수 김부열')
    const css = readFileSync('src/authors/authors.css', 'utf8')
    // 자리는 사진마다 고른 높이(사람의 몸에 얹히지 않는 배경): 아래에 고정하지 않는다
    expect(credits.map((el) => el.style.getPropertyValue('--credit-top'))).toEqual(authorPhotos.map((p) => `${p.creditTop}%`))
    expect(css).toMatch(/\.authors__credit \{[^}]*top:\s*var\(--credit-top/)
    // 서체: 책과 저자 표기는 아스타 산스, 문구는 사이트 기본(Pretendard), 사진 위 문장은 고운 돋움
    expect(css).toMatch(/\.authors__credit \{[^}]*font-family:\s*'Asta Sans'/)
    expect(css).not.toMatch(/\.authors__copy \{[^}]*font-family/)
    expect(css).toMatch(/\.authors__quote \{[^}]*font-family:\s*'Gowun Dodum'/)
    // 사람에 닿는 사진만 폭을 좁혀 줄을 나눈다
    expect(credits.map((el) => el.style.getPropertyValue('--credit-w'))).toEqual(authorPhotos.map((p) => (p.creditWidth ? `${p.creditWidth}%` : '')))
    expect(credits.map((el) => el.style.getPropertyValue('--credit-x'))).toEqual(authorPhotos.map((p) => (p.creditInset ? `${p.creditInset}%` : '')))
    expect(css).toMatch(/\.authors__credit \{[^}]*left:\s*var\(--credit-x, 3%\)/)
    expect(css).toMatch(/\.authors__credit \{[^}]*max-width:\s*var\(--credit-w, 22%\)/)
    // 작은 문구는 큰 문구의 글자 아래 끝에 맞춘다(글줄 맞춤 + 글자 크기 차이의 8.1%만큼 내림: Pretendard)
    expect(css).toMatch(/\.authors__lead \{[^}]*translate:\s*0 calc\(\(var\(--title\) - 1em\) \* 0\.081\)/)
  })

  it('each photo is a link to that author\'s YouTube video, opened in a new window (2026-12-07)', () => {
    render(<Authors active />)
    // 편집자가 준 주소 그대로
    expect(authorPhotos.map((p) => p.video)).toEqual([
      'https://www.youtube.com/watch?v=fkbU3D9UIYE',
      'https://www.youtube.com/watch?v=68Cce8vDFgY',
      'https://www.youtube.com/watch?v=94WymgE8_mk&t=228s',
      'https://www.youtube.com/watch?v=6NF0NBKnbY8',
    ])
    const links = within(strip()).getAllByRole('link')
    expect(links).toHaveLength(4)
    authorPhotos.forEach((photo, i) => {
      const book = books.find((b) => b.no === photo.no)!
      expect(links[i]).toHaveAccessibleName(`${book.no}권 ${book.title}, ${book.author} 영상 보기(새 창)`)
      expect(links[i]).toHaveAttribute('href', photo.video)
      expect(links[i]).toHaveAttribute('target', '_blank')
      expect(links[i]).toHaveAttribute('rel', 'noopener noreferrer')
      expect(links[i].closest('.authors__item')).toBe(items()[i])
    })
    // 둘째 벌(장식)의 링크는 탭 순서에 들지 않는다
    const all = [...strip().querySelectorAll<HTMLAnchorElement>('.authors__link')]
    expect(all).toHaveLength(8)
    expect(all.slice(4).every((a) => a.tabIndex === -1)).toBe(true)
    // 사진 전체를 덮는다
    const css = readFileSync('src/authors/authors.css', 'utf8')
    expect(css).toMatch(/\.authors__link \{[^}]*position:\s*absolute;[^}]*inset:\s*0;/)
  })

  it('a click right after dragging the strip does not open the link; a plain click does', () => {
    render(<Authors active />)
    const track = strip().querySelector<HTMLElement>('.authors__track')!
    const link = strip().querySelector<HTMLAnchorElement>('.authors__link')!
    const clicked = () => {
      const e = new MouseEvent('click', { bubbles: true, cancelable: true })
      link.dispatchEvent(e)
      return e.defaultPrevented
    }
    fireEvent.pointerDown(link, { pointerId: 5, clientX: 400, clientY: 300, button: 0 })
    fireEvent.pointerMove(track, { pointerId: 5, clientX: 340, clientY: 300 })
    fireEvent.pointerUp(track, { pointerId: 5, clientX: 340, clientY: 300 })
    expect(clicked()).toBe(true)
    fireEvent.pointerDown(link, { pointerId: 6, clientX: 400, clientY: 300, button: 0 })
    fireEvent.pointerUp(link, { pointerId: 6, clientX: 401, clientY: 300 })
    expect(clicked()).toBe(false)
  })

  it('types a hint to the right of the mouse pointer once it rests on a photo; moving or leaving takes it away (2026-12-07)', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    render(<Authors active />)
    const hint = () => strip().querySelector<HTMLElement>('.authors__hint')
    const rest = () => act(() => void vi.advanceTimersByTime(AUTHORS.hintStillMs))
    expect(AUTHORS_HINT).toBe('강의 들으러 가기')
    fireEvent.pointerEnter(items()[1], { pointerType: 'mouse', clientX: 300, clientY: 200 })
    fireEvent.pointerMove(items()[1], { pointerType: 'mouse', clientX: 320, clientY: 210 })
    // 멈추기 전에는 없다
    act(() => void vi.advanceTimersByTime(AUTHORS.hintStillMs - 1))
    expect(hint()).toBeNull()
    act(() => void vi.advanceTimersByTime(1))
    // 포인터가 멈춘 자리에, 한 글자씩 차례로(장식: 링크의 이름이 같은 뜻을 전한다)
    expect(hint()).toHaveTextContent(AUTHORS_HINT)
    expect(hint()!.textContent).toBe(AUTHORS_HINT)
    expect(hint()).toHaveAttribute('aria-hidden', 'true')
    expect(hint()).toHaveAttribute('data-side', 'right')
    expect(hint()!.style.left).toBe('320px')
    expect(hint()!.style.top).toBe('210px')
    const letters = [...hint()!.children] as HTMLElement[]
    expect(letters).toHaveLength([...AUTHORS_HINT].length)
    expect(letters.map((el) => el.style.getPropertyValue('--i'))).toEqual(letters.map((_, i) => String(i)))
    expect(hint()!.style.getPropertyValue('--hint-step')).toBe(`${AUTHORS.hintCharMs}ms`)
    // 손떨림은 봐주고, 움직이면 거둔다. 다시 멈추면 그 자리에서 다시
    fireEvent.pointerMove(items()[1], { pointerType: 'mouse', clientX: 322, clientY: 211 })
    expect(hint()).not.toBeNull()
    fireEvent.pointerMove(items()[1], { pointerType: 'mouse', clientX: 400, clientY: 260 })
    expect(hint()).toBeNull()
    rest()
    expect(hint()!.style.left).toBe('400px')
    // 사진을 떠나면 없다
    fireEvent.pointerLeave(items()[1], { pointerType: 'mouse' })
    expect(hint()).toBeNull()
    // 터치에는 나오지 않는다
    fireEvent.pointerMove(items()[1], { pointerType: 'touch', clientX: 320, clientY: 210 })
    rest()
    expect(hint()).toBeNull()
    // 타이핑: 글자마다 차례로 늦춰 나타난다
    const css = readFileSync('src/authors/authors.css', 'utf8')
    expect(css).toMatch(/\.authors__hint > span \{[^}]*opacity:\s*0;[^}]*animation-delay:\s*calc\(var\(--i\) \* var\(--hint-step, 70ms\)\)/)
    expect(css).toMatch(/\.authors__hint \{[^}]*translate:\s*var\(--hint-gap, 14px\) -50%;[^}]*pointer-events:\s*none/)
    // 종이색의 약간 타원형 상자(2026-12-07 편집자 요청: 서가·책 페이지의 `.phint`와 같은 모양)
    const rule = css.slice(css.indexOf('.authors__hint {'))
    const box = rule.slice(0, rule.indexOf('}'))
    expect(box).toMatch(/padding:\s*7px 14px/)
    expect(box).toMatch(/border-radius:\s*999px/)
    expect(box).toMatch(/background:\s*var\(--shelf-paper\)/)
    expect(box).toMatch(/color:\s*var\(--shelf-ink\)/)
    expect(box).not.toMatch(/text-shadow/)
    // 상자까지 든 폭: "강의 들으러 가기"는 상자 포함 약 125px(브라우저 실측 124.6px)이고 거기에 여유를 더한다
    expect(AUTHORS.hintRoomPx).toBeGreaterThanOrEqual(144)
  })

  it('puts the hint on the left of the pointer when there is no room on the right, and takes it away on press', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    render(<Authors active />)
    const box = strip().querySelector<HTMLElement>('.authors__strip')!
    vi.spyOn(box, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 100, width: 500, height: 300, right: 500, bottom: 400, x: 0, y: 100, toJSON: () => ({}) })
    const hint = () => strip().querySelector<HTMLElement>('.authors__hint')
    const rest = () => act(() => void vi.advanceTimersByTime(AUTHORS.hintStillMs))
    fireEvent.pointerMove(items()[0], { pointerType: 'mouse', clientX: 500 - AUTHORS.hintGapPx - AUTHORS.hintRoomPx, clientY: 250 })
    rest()
    expect(hint()).toHaveAttribute('data-side', 'right')
    expect(hint()!.style.top).toBe('150px')
    fireEvent.pointerMove(items()[0], { pointerType: 'mouse', clientX: 450, clientY: 250 })
    rest()
    expect(hint()).toHaveAttribute('data-side', 'left')
    // 누르면 거둔다
    fireEvent.pointerDown(strip().querySelector('.authors__track')!, { pointerId: 9, clientX: 450, clientY: 250, button: 0 })
    expect(hint()).toBeNull()
    const css = readFileSync('src/authors/authors.css', 'utf8')
    expect(css).toMatch(/\.authors__hint\[data-side='left'\] \{[^}]*translate:\s*calc\(-100% - var\(--hint-gap, 14px\)\) -50%/)
  })

  it('stops flowing while a photo link has keyboard focus, and keeps the long strip from scrolling the page', () => {
    render(<Authors active />)
    const track = strip().querySelector<HTMLElement>('.authors__track')!
    const link = within(strip()).getAllByRole('link')[2]
    expect(track).toHaveAttribute('data-flowing')
    // 마우스로 눌러 온 포커스에는 멈추지 않는다
    fireEvent.focus(link)
    expect(track).toHaveAttribute('data-flowing')
    fireEvent.blur(link)
    // Tab으로 온 포커스
    document.documentElement.setAttribute(TABBED_ATTR, '')
    fireEvent.focus(link)
    expect(track).not.toHaveAttribute('data-flowing')
    fireEvent.blur(link)
    expect(track).toHaveAttribute('data-flowing')
    document.documentElement.removeAttribute(TABBED_ATTR)
    // 사진 줄은 스크롤 칸이 아닌 clip으로 자른다: 포커스가 화면 틀을 옆으로 밀지 않는다
    const css = readFileSync('src/authors/authors.css', 'utf8')
    expect(css).toMatch(/\.authors__strip \{[^}]*overflow-x:\s*clip;/)
  })

  it('has < > buttons over the strip, and no dial (2026-12-04)', () => {
    render(<Authors active />)
    expect(within(strip()).getByRole('button', { name: '이전 사진' })).toHaveClass('authors__prev')
    expect(within(strip()).getByRole('button', { name: '다음 사진' })).toHaveClass('authors__next')
    expect(within(strip()).queryByRole('navigation')).toBeNull()
  })

  it('dragging the strip sideways holds the flow until released; a short press is not a drag', () => {
    render(<Authors active />)
    const track = strip().querySelector<HTMLElement>('.authors__track')!
    fireEvent.pointerDown(track, { pointerId: 3, clientX: 400, clientY: 300, button: 0 })
    fireEvent.pointerMove(track, { pointerId: 3, clientX: 397, clientY: 300 })
    expect(track).not.toHaveAttribute('data-dragging')
    expect(track).toHaveAttribute('data-flowing')
    fireEvent.pointerMove(track, { pointerId: 3, clientX: 360, clientY: 302 })
    expect(track).toHaveAttribute('data-dragging')
    expect(track).not.toHaveAttribute('data-flowing')
    fireEvent.pointerUp(track, { pointerId: 3, clientX: 300, clientY: 302 })
    expect(track).not.toHaveAttribute('data-dragging')
    expect(track).toHaveAttribute('data-flowing')
  })

  it('flows while shown, and stops under the mouse pointer: the photo grows and pushes its neighbours', () => {
    render(<Authors active />)
    const track = strip().querySelector<HTMLElement>('.authors__track')!
    expect(track).toHaveAttribute('data-flowing')
    fireEvent.pointerEnter(items()[2], { pointerType: 'mouse' })
    expect(track).not.toHaveAttribute('data-flowing')
    expect(items().map((el) => el.dataset.push ?? '')).toEqual(['before', 'before', 'self', 'after', 'after', 'after', 'after', 'after'])
    fireEvent.pointerLeave(items()[2], { pointerType: 'mouse' })
    expect(track).toHaveAttribute('data-flowing')
    expect(items().every((el) => el.dataset.push === undefined)).toBe(true)
  })

  it('does not react to touch (there is no hover on a touch screen)', () => {
    render(<Authors active />)
    fireEvent.pointerEnter(items()[1], { pointerType: 'touch' })
    expect(strip().querySelector('.authors__track')).toHaveAttribute('data-flowing')
    expect(items()[1].dataset.push).toBeUndefined()
  })

  it('rests while the screen is not shown, and lets go of the hover', () => {
    const { rerender } = render(<Authors active />)
    fireEvent.pointerEnter(items()[1], { pointerType: 'mouse' })
    rerender(<Authors active={false} />)
    expect(strip().querySelector('.authors__track')).not.toHaveAttribute('data-flowing')
    expect(items()[1].dataset.push).toBeUndefined()
  })
})

describe('App: 저자 화면', () => {
  const onScreen = () => document.querySelector<HTMLElement>('.screens')!.dataset.screen
  const slot = () => document.querySelector<HTMLElement>('[data-screen-name="authors"]')!

  it('sits below the shelf (the fields view is an overlay on the shelf since 2026-12-08), hidden from input until shown', () => {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    render(<App renderer="css" initial={{ screen: 'shelf', index: 4 }} />)
    const names = [...document.querySelectorAll('.screens > .screen')].map((el) => el.getAttribute('data-screen-name'))
    // 2026-12-08: 문장 카드 자리는 없어졌다(사이트 소개는 저자 자리 안에 놓인다)
    expect(names).toEqual(['intro', 'feature', 'shelf', 'authors', 'fields'])
    expect(slot()).toHaveAttribute('inert')
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(onScreen()).toBe('authors')
    expect(slot()).not.toHaveAttribute('inert')
    expect(slot().querySelector('.authors__track')).toHaveAttribute('data-flowing')
    // 서가는 조작에서 빠지고, 권수 다이얼은 CSS가 거둔다. 보던 책은 그대로다(책등으로 꽂힐 뿐: tests/lineup.test.ts)
    expect(document.querySelector('[data-screen-name="shelf"]')).toHaveAttribute('inert')
    expect(document.querySelector('.shelf [aria-current="true"]')).toHaveAccessibleName(/^5권/)
  })

  it('swiping anywhere below the header moves on from the authors screen (the shelf above the strip is inert)', () => {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    render(<App renderer="css" initial={{ screen: 'authors', index: 4 }} />)
    // 사진 줄 밖(남은 책 자리·빈 자리)을 누르면 서가는 inert라 눌린 것이 화면 틀 `.screens`다
    const frame = document.querySelector<HTMLElement>('.screens')!
    const swipe = (from: number, to: number) => {
      fireEvent.pointerDown(frame, { clientX: 180, clientY: from, button: 0, pointerId: 1 })
      fireEvent.pointerMove(frame, { clientX: 184, clientY: to, pointerId: 1 })
      fireEvent.pointerUp(frame, { clientX: 184, clientY: to, pointerId: 1 })
    }
    swipe(500, 400)
    // 2026-12-08: 저자 화면 아래는 사이트 소개다(학제별 분류는 서가 화면의 분류로 보기가 됐고, 문장 카드는 없어졌다)
    expect(onScreen()).toBe('about')
  })

  it('swiping down on the authors screen frame goes back to the shelf; the frame is not a swipe area on other screens', () => {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    render(<App renderer="css" initial={{ screen: 'authors', index: 4 }} />)
    const frame = document.querySelector<HTMLElement>('.screens')!
    const swipe = (from: number, to: number) => {
      fireEvent.pointerDown(frame, { clientX: 180, clientY: from, button: 0, pointerId: 1 })
      fireEvent.pointerMove(frame, { clientX: 184, clientY: to, pointerId: 1 })
      fireEvent.pointerUp(frame, { clientX: 184, clientY: to, pointerId: 1 })
    }
    swipe(300, 400)
    expect(onScreen()).toBe('shelf')
    // 서가에서는 화면 틀 자체(헤더·하단 바 자리)를 끄는 것으로 화면이 넘어가지 않는다
    swipe(400, 300)
    expect(onScreen()).toBe('shelf')
  })

  it('stacks three places (2026-12-08: the fields view lies over the shelf, the about strip sits inside the authors place), and lifts the shelf by the measured amount on the authors screen', () => {
    const css = readFileSync('src/index.css', 'utf8')
    expect(css).toMatch(/\.screens \{[^}]*height:\s*300%/)
    expect(css).toMatch(/\.screen \{\s*height:\s*calc\(100% \/ 3\)/)
    expect(css).toMatch(/\.screens\[data-screen='authors'\] \{\s*transform:\s*translate3d\(0, calc\(-100% \/ 3 - var\(--authors-shift, 50vh\)\), 0\)/)
    // 사이트 소개(2026-12-08)는 저자 화면보다 --about-lift만큼 더 올라간다
    expect(css).toMatch(/\.screens\[data-screen='about'\] \{\s*transform:\s*translate3d\(0, calc\(-100% \/ 3 - var\(--authors-shift, 50vh\) - var\(--about-lift, 160px\)\), 0\)/)
    // 분류로 보기는 서가와 같은 자리다: 화면 틀이 움직이지 않는다
    expect(css).toMatch(/\.screens\[data-screen='shelf'\],\s*\.screens\[data-screen='fields'\] \{\s*transform:\s*translate3d\(0, calc\(-100% \/ 3\), 0\)/)
    expect(css).toMatch(/\.screens > \.screen--fields \{[^}]*position:\s*absolute;[^}]*top:\s*calc\(100% \/ 3\)/)
    // 저자 화면에서는 권수 다이얼(하단 바)이 사라진다
    expect(css).toMatch(/\.screens\[data-screen='authors'\] \.screen--shelf > \.bar,\s*\.screens\[data-screen='about'\] \.screen--shelf > \.bar \{[^}]*opacity:\s*0/)
  })
})

describe('저자 화면: 암전(2026-12-07)', () => {
  it('이 화면에 도착하면 화면 전체(헤더·서가 자리·저자 칸)가 먹색이 되고 헤더의 로고는 종이색 그림이 된다', () => {
    const { container } = render(<App renderer="css" initial={{ screen: 'authors', index: 4 }} />)
    const app = container.querySelector('.app') as HTMLElement
    expect(app).toHaveAttribute('data-dark')
    expect(app.style.getPropertyValue('--page-bg')).toBe('var(--dusk)')
    expect(app.style.getPropertyValue('--page-fg')).toBe('var(--shelf-paper)')
    expect(container.querySelector('.header .logo')).toHaveAttribute('data-tone', 'paper')
  })

  it('다른 화면에서는 어둡게 하지 않는다', () => {
    const { container } = render(<App renderer="css" initial={{ screen: 'shelf', index: 4 }} />)
    const app = container.querySelector('.app') as HTMLElement
    expect(app).not.toHaveAttribute('data-dark')
    expect(app.style.getPropertyValue('--page-bg')).not.toBe('var(--dusk)')
  })

  it('화면이 다 내려올 즈음부터 천천히 어두워지고, 저자 칸은 바탕을 따로 칠하지 않는다(색은 토큰만)', () => {
    const index = readFileSync('src/index.css', 'utf8')
    expect(index).toMatch(/--dim-ms:\s*600ms;[^}]*--dim-delay:\s*500ms;/)
    expect(index).toMatch(/\.app\[data-dark\] \{[^}]*transition-duration:\s*var\(--dim-ms\);[^}]*transition-delay:\s*var\(--dim-delay\);/)
    // 헤더의 로고도 바탕과 같은 박자로 바뀐다(먼저 희어지면 밝은 헤더 위에서 사라진다)
    expect(readFileSync('src/chrome/chrome.css', 'utf8')).toMatch(
      /\.app\[data-dark\] \.logo__pair > \.logo__img \{[^}]*transition:\s*opacity var\(--dim-ms\) var\(--ease-shelf\) var\(--dim-delay\);/,
    )
    // CSS 서가의 책 옆면 그늘은 글자색을 따라 희어지지 않는다(바탕과 무관한 먹)
    const shelf = readFileSync('src/shelf/shelf.css', 'utf8')
    expect(shelf).not.toMatch(/linear-gradient\([^;]*var\(--ink\)/)
    expect(shelf.match(/rgba\(17, 17, 17, 0\.7\), var\(--shelf-ink\)\)/g)).toHaveLength(2)
    const css = readFileSync('src/authors/authors.css', 'utf8')
    // 저자 칸만 덮던 막과 경계의 그라데이션은 없앴다(서가와 색 차이가 나서 어색하다는 편집자 의견)
    expect(css).not.toMatch(/\.authors::before/)
    expect(css).not.toMatch(/--dim-rise/)
    // 문구: 큰 문구는 종이색, 작은 문구는 밝은 회색. 바탕과 같은 박자로(사이트 소개에서도 그대로. 2026-12-08)
    expect(css).toMatch(/\.screens\[data-screen='authors'\] \.authors__copy,\s*\.screens\[data-screen='about'\] \.authors__copy \{[^}]*color:\s*var\(--shelf-paper\);[^}]*var\(--dim-ms\)[^}]*var\(--dim-delay\)/)
    expect(css).toMatch(/\.screens\[data-screen='authors'\] \.authors__lead,\s*\.screens\[data-screen='about'\] \.authors__lead \{[^}]*color:\s*var\(--shelf-ink-faint\);/)
  })
})

describe('저자 화면: 사진의 높이(2026-12-08 되돌림)', () => {
  it('사진 줄은 문구 아래에 남는 높이를 다 쓴다(1/5·1/10 줄였던 것은 편집자 요청으로 되돌렸다)', () => {
    const css = readFileSync('src/authors/authors.css', 'utf8')
    expect(css).toMatch(/\.authors__strip \{[^}]*flex:\s*1 1 0;/)
    expect(css).not.toMatch(/--authors-photo/)
    expect(css).not.toMatch(/margin-block:\s*auto/)
  })
})

describe('저자 화면: 사진의 모서리(2026-12-04)', () => {
  it('흐르는 사진의 모서리를 살짝 다듬는다: 토큰 --corner(편집자 요청의 예외)', () => {
    const css = readFileSync('src/authors/authors.css', 'utf8')
    expect(css).toMatch(/\.authors__item \{[^}]*overflow: hidden;[^}]*border-radius: var\(--corner\);/)
    expect(readFileSync('src/index.css', 'utf8')).toMatch(/--corner: 6px;/)
  })
})
