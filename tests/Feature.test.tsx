import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { POINTER_HINT, SHELF_HINT } from '../src/chrome/PointerHint'
import { affiliations } from '../src/data/affiliations'
import { blurbs } from '../src/data/blurbs'
import { books } from '../src/data/books'
import { contrastRatio } from '../src/data/colorMath'
import { editorNotes } from '../src/data/editorNotes'
import {
  FEATURE_BOOK_NO,
  FEATURE_BUBBLES,
  FEATURE_CLAIM,
  FEATURE_CLAIM_SPOT,
  FEATURE_MEDIA,
  FEATURE_PITCH,
  Feature,
  featureVideoSrc,
} from '../src/feature/Feature'
import { FEATURE_STEPS, featureCssVars, type FeatureStep } from '../src/feature/timeline'

/** 편집자가 직접 쓴 글: 한 글자도 고치지 않는다 */
const EDITOR_NOTE =
  'LLM이 그럴듯하게 대답한다는 건, 인간이 사고하고 말하는 과정이 이미 밝혀졌다는 뜻일까요? 생각의 탄생이라는 게 도대체 언제 어떻게 일어나는지 비밀이 이미 풀린 걸까요? 이런 이야기에 가슴이 뛰는 사람이라면 분명 재미있게 읽을 겁니다.'

/** 편집자가 준 책 소개 문구(신간 소개 전용): 한 글자도 고치지 않는다 */
const PITCH =
  "'내가 이해 못해도 어쨌든 정답이긴 한' 결과를 내주는 기계와 함께하는 우리의 삶은 앞으로 어떻게 달라지게 될까? 한 권으로 살피는 인공지능 인식론의 최전선."

afterEach(() => vi.restoreAllMocks())

const setup = (step: FeatureStep = 'video', props: Partial<Parameters<typeof Feature>[0]> = {}) => {
  const onOpenShelf = vi.fn()
  const view = render(<Feature step={step} active onOpenShelf={onOpenShelf} {...props} />)
  const region = screen.getByRole('region', { name: '신간 소개' })
  const part = (selector: string) => region.querySelector<HTMLElement>(selector)!
  return { ...view, onOpenShelf, region, part }
}

describe('Feature: 신간 소개의 글', () => {
  const book = books.find((b) => b.no === 48)!

  it('48권을 소개한다', () => {
    expect(FEATURE_BOOK_NO).toBe(48)
    expect(book.title).toBe('AI는 어떻게 생각하는가')
  })

  it('말풍선 셋과 큰 문구는 편집자가 준 문구와 줄바꿈 그대로다', () => {
    expect(FEATURE_BUBBLES).toEqual([
      ['AI는 어떻게 인간처럼', '이해하고 대답하는 걸까?'],
      ['AI가 말하는 원리를 알면', '생각의 탄생을 알 수 있을까?'],
      ['최전선 AI 연구자들이', '플라톤 철학을 주목하고 있다?'],
    ])
    expect(FEATURE_CLAIM).toEqual(['우리는 생각의 탄생을 목격한', '첫 세대가 될 것이다!'])
    const { region } = setup()
    const bubbles = [...region.querySelectorAll<HTMLElement>('.feature__bubble')]
    expect(bubbles).toHaveLength(3)
    bubbles.forEach((bubble, i) => {
      expect(bubble.tagName).toBe('P')
      // 두 줄이고, 읽을 때는 한 문장이다
      expect([...bubble.querySelectorAll('.feature__line')].map((l) => l.textContent)).toEqual(FEATURE_BUBBLES[i])
      expect(bubble.textContent).toBe(FEATURE_BUBBLES[i].join(' '))
      // 위에서부터 차례로 생겨나는 순서를 CSS에 넘긴다
      expect(bubble.style.getPropertyValue('--i')).toBe(String(i))
    })
    const claim = region.querySelector<HTMLElement>('.feature__claim')!
    expect(claim.tagName).toBe('P')
    expect(claim.textContent).toBe(FEATURE_CLAIM.join(' '))
    expect([...claim.querySelectorAll('.feature__line')]).toHaveLength(2)
  })

  it('도서명은 제목 요소이고(키보드로 왔을 때 포커스를 받는다) 그 옆에 48, 아래로 부제·저자·소속이 데이터에서 온다', () => {
    const { region } = setup()
    const title = within(region).getByRole('heading', { level: 1, name: 'AI는 어떻게 생각하는가' })
    expect(title).toHaveClass('feature__title')
    expect(title).toHaveAttribute('tabindex', '-1')
    expect(title.textContent).toBe(book.title)
    const no = region.querySelector('.feature__no')!
    expect(no.tagName).toBe('SUP')
    expect(no.textContent).toBe('48')
    // 제목과 번호는 한 묶음이다(번호가 제목의 우상단에 붙는다)
    expect(title.parentElement).toContainElement(no as HTMLElement)
    expect(region.querySelector('.feature__subtitle')!.textContent).toBe(blurbs[48].subtitle)
    expect(blurbs[48].subtitle).toBe('사유하는 기계가 밝혀낸 인간 지성의 기원')
    expect(region.querySelector('.feature__author')!.textContent).toBe('박상민 지음')
    expect(region.querySelector('.feature__affiliation')!.textContent).toBe(affiliations[48])
    expect(affiliations[48]).toBe('의과대학 가정의학과 교수')
  })

  it('저자 아래·편집자의 한 마디 위에 책 소개 문구 한 문단이 있다: 신간 소개 전용 상수에서 읽는다(책 페이지의 blurbs를 고쳐도 따라 바뀌지 않는다)', () => {
    expect(FEATURE_PITCH).toBe(PITCH)
    const { region } = setup()
    const pitch = region.querySelector<HTMLElement>('.feature__pitch')!
    expect(pitch.tagName).toBe('P')
    expect(pitch.textContent).toBe(PITCH)
    const meta = region.querySelector('.feature__meta')!
    const note = region.querySelector('.feature__note')!
    expect(meta.compareDocumentPosition(pitch) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(pitch.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('편집자의 한 마디는 편집자가 쓴 글 그대로이고 책 페이지와 같은 데이터(editorNotes[48])에서 읽는다', () => {
    expect(editorNotes[48].join(' ')).toBe(EDITOR_NOTE)
    const { region } = setup()
    const note = region.querySelector<HTMLElement>('.feature__note')!
    expect(within(note).getByRole('heading', { level: 2, name: '편집자의 한 마디' })).toBeInTheDocument()
    expect(note.querySelector('.feature__note-text')!.textContent).toBe(EDITOR_NOTE)
  })

  it('읽는 순서: 말풍선 셋 → 큰 문구 → 도서명 → 부제 → 저자 → 소개 문구 → 한 마디. 어느 단계에서든 글은 한 번씩만 있다', () => {
    for (const step of FEATURE_STEPS) {
      const { region, unmount } = setup(step)
      const text = region.textContent!
      const order = [
        ...FEATURE_BUBBLES.map((b) => b.join(' ')),
        FEATURE_CLAIM.join(' '),
        book.title,
        '48',
        blurbs[48].subtitle,
        '박상민 지음',
        affiliations[48],
        PITCH,
        '편집자의 한 마디',
        EDITOR_NOTE,
      ]
      let from = 0
      for (const piece of order) {
        const at = text.indexOf(piece, from)
        expect(at, `${step}: ${piece}`).toBeGreaterThanOrEqual(from)
        expect(text.indexOf(piece, at + piece.length), `${step}: ${piece} 두 번`).toBe(-1)
        from = at + piece.length
      }
      // 사라진 글도 읽기 도구에서 숨기지 않는다(DOM에 한 번 있고 그대로 읽힌다)
      expect(region.querySelector('.feature__bubbles')).not.toHaveAttribute('aria-hidden')
      expect(region.querySelector('.feature__claim')).not.toHaveAttribute('aria-hidden')
      unmount()
    }
  })

  it('목업 그림은 준비해 둔 파일이고 크기를 적어 둔다(자리가 튀지 않게). 이름은 제목이 이미 읽으므로 비운다', () => {
    const { region } = setup()
    const mockup = region.querySelector<HTMLImageElement>('img.feature__mockup')!
    expect(FEATURE_MEDIA.mockup).toBe('/feature/48_mockup.webp')
    expect(mockup).toHaveAttribute('src', '/feature/48_mockup.webp')
    expect(mockup).toHaveAttribute('width', '816')
    expect(mockup).toHaveAttribute('height', '1200')
    expect(mockup).toHaveAttribute('alt', '')
  })
})

describe('Feature: 단계마다의 모습', () => {
  const states = (step: FeatureStep) => {
    const { part, region, unmount } = setup(step)
    const result = {
      step: region.dataset.step,
      bubbles: part('.feature__bubbles').dataset.state,
      claim: part('.feature__claim').dataset.state,
      mockup: part('.feature__book').hasAttribute('data-on'),
      info: part('.feature__info').hasAttribute('data-on'),
      pitch: part('.feature__pitch').hasAttribute('data-on'),
      note: part('.feature__note').hasAttribute('data-on'),
      video: part('.feature__video').hasAttribute('data-on'),
    }
    unmount()
    return result
  }

  it('idle: 아직 아무것도 없다', () => {
    expect(states('idle')).toEqual({
      step: 'idle',
      bubbles: 'off',
      claim: 'off',
      mockup: false,
      info: false,
      pitch: false,
      note: false,
      video: false,
    })
  })

  it('bubbles: 말풍선이 생겨난다', () => {
    expect(states('bubbles')).toMatchObject({ bubbles: 'in', claim: 'off', mockup: false })
  })

  it('claim: 큰 문구가 올라오고 말풍선은 위로 밀려 나간다', () => {
    expect(states('claim')).toMatchObject({ bubbles: 'out', claim: 'in', mockup: false })
  })

  it('mockup: 큰 문구가 물러나고 목업이 혼자 가운데 뜬다', () => {
    expect(states('mockup')).toMatchObject({ bubbles: 'out', claim: 'out', mockup: true, info: false, note: false, video: false })
  })

  it('info → pitch → note → video: 책 정보, 소개 문구, 편집자의 한 마디, 영상이 차례로 붙는다', () => {
    expect(states('info')).toMatchObject({ mockup: true, info: true, pitch: false, note: false, video: false })
    expect(states('pitch')).toMatchObject({ mockup: true, info: true, pitch: true, note: false, video: false })
    expect(states('note')).toMatchObject({ mockup: true, info: true, pitch: true, note: true, video: false })
    expect(states('video')).toEqual({
      step: 'video',
      bubbles: 'out',
      claim: 'out',
      mockup: true,
      info: true,
      pitch: true,
      note: true,
      video: true,
    })
  })

  it('서가에서 올라왔을 때(instant)는 전환 없이 그 모습으로 놓는다', () => {
    const first = setup('video', { instant: true })
    expect(first.region).toHaveAttribute('data-instant')
    first.unmount()
    expect(setup('video').region).not.toHaveAttribute('data-instant')
  })

  it('박자는 timeline에서 받아 CSS 변수로 넣는다', () => {
    const { region } = setup()
    for (const [name, value] of Object.entries(featureCssVars())) expect(region.style.getPropertyValue(name)).toBe(value)
  })

  it('아래에 비치는 책 자리를 누르면 서가로 간다(장식이라 읽기 도구에는 없다)', () => {
    const { part, onOpenShelf } = setup()
    const peek = part('.feature__peek')
    expect(peek).toHaveAttribute('aria-hidden', 'true')
    expect(peek).toBeEmptyDOMElement()
    fireEvent.click(peek)
    expect(onOpenShelf).toHaveBeenCalledTimes(1)
  })
})

describe('Feature: 영상(유튜브. 2026-12-04)', () => {
  const frame = (region: HTMLElement) => region.querySelector<HTMLIFrameElement>('iframe')
  const ORIGIN = 'https://www.youtube-nocookie.com'
  /** 유튜브 플레이어에 보낸 조작 명령(postMessage)의 이름들 */
  const commandsTo = (f: HTMLIFrameElement) => {
    const spy = vi.spyOn(f.contentWindow!, 'postMessage').mockImplementation(() => {})
    return () =>
      spy.mock.calls.map((call) => {
        const [message, origin] = call as unknown as [string, string]
        return origin === ORIGIN ? (JSON.parse(message) as { func: string }).func : 'wrong-origin'
      })
  }

  it('영상 자리가 나타나기 전에는 영상이 없다(유튜브에서 아무것도 받지 않는다)', () => {
    for (const step of FEATURE_STEPS.filter((s) => s !== 'video')) {
      const { region, unmount } = setup(step)
      expect(frame(region), step).toBeNull()
      expect(region.innerHTML).not.toContain('youtube')
      unmount()
    }
  })

  it('신간 소개에 들어온 적이 없으면(다른 화면에 있다) 마지막 단계여도 영상이 없다', () => {
    const { region } = setup('video', { active: false })
    expect(frame(region)).toBeNull()
  })

  it('영상 단계가 되면 편집자가 준 유튜브 영상을 소리 없이 자동 재생한다: 쿠키 없는 주소 · 읽히는 이름 · 전체 화면 허용', () => {
    const { region, rerender } = setup('note')
    rerender(<Feature step="video" active onOpenShelf={() => {}} />)
    const f = frame(region)!
    expect(FEATURE_MEDIA.youtubeId).toBe('6NF0NBKnbY8')
    expect(f).toHaveAttribute('src', featureVideoSrc(FEATURE_MEDIA.youtubeId))
    const url = new URL(f.getAttribute('src')!)
    expect(url.origin).toBe(ORIGIN)
    expect(url.pathname).toBe('/embed/6NF0NBKnbY8')
    expect(Object.fromEntries(url.searchParams)).toEqual({ autoplay: '1', mute: '1', playsinline: '1', rel: '0', enablejsapi: '1' })
    expect(f).toHaveAttribute('title', 'AI는 어떻게 생각하는가 소개 영상')
    expect(f.getAttribute('allow')).toContain('autoplay')
    expect(f).toHaveAttribute('allowfullscreen')
  })

  it('신간 소개를 떠나면 멈추고, 돌아오면 다시 재생한다(영상은 그대로 남아 다시 받지 않는다)', () => {
    const { region, rerender } = setup('video')
    const first = frame(region)!
    const sent = commandsTo(first)
    // 처음에는 주소의 autoplay가 재생한다: 명령을 보내지 않는다
    expect(sent()).toEqual([])
    rerender(<Feature step="video" active={false} onOpenShelf={() => {}} />)
    expect(sent()).toEqual(['pauseVideo'])
    expect(frame(region)).toBe(first)
    rerender(<Feature step="video" active onOpenShelf={() => {}} />)
    expect(sent()).toEqual(['pauseVideo', 'playVideo'])
    // 웰컴으로 올라가 처음으로 돌아갔을 때도 멈춘다
    rerender(<Feature step="idle" active={false} onOpenShelf={() => {}} />)
    expect(sent()).toEqual(['pauseVideo', 'playVideo', 'pauseVideo'])
  })

  it('유튜브의 자막은 끈다(영상에 자막이 이미 들어 있다): 플레이어가 준비됐다고 알리면 자막 모듈을 내린다', () => {
    const { region } = setup('video')
    const f = frame(region)!
    const post = vi.spyOn(f.contentWindow!, 'postMessage').mockImplementation(() => {})
    const sent = () => post.mock.calls.map((call) => JSON.parse((call as unknown as [string])[0]) as { event: string; func?: string; args?: unknown[] })
    const tell = (data: unknown, init: MessageEventInit = {}) =>
      fireEvent(window, new MessageEvent('message', { origin: ORIGIN, source: f.contentWindow, data: JSON.stringify(data), ...init }))
    // 플레이어가 뜨면 소식을 듣겠다고 알린다
    fireEvent.load(f)
    expect(sent()).toEqual([expect.objectContaining({ event: 'listening' })])
    // 다른 곳에서 온 메시지·알 수 없는 메시지는 듣지 않는다
    tell({ event: 'onReady' }, { origin: 'https://example.com' })
    tell({ event: 'onReady' }, { source: window })
    fireEvent(window, new MessageEvent('message', { origin: ORIGIN, source: f.contentWindow, data: '글자' }))
    tell({ event: 'infoDelivery', info: { currentTime: 3 } })
    expect(sent()).toHaveLength(1)
    // 준비됐다 · 재생이 시작됐다: 자막을 내린다
    tell({ event: 'onReady' })
    tell({ event: 'infoDelivery', info: { playerState: 1 } })
    expect(sent().slice(1)).toEqual([
      { event: 'command', func: 'unloadModule', args: ['captions'] },
      { event: 'command', func: 'unloadModule', args: ['captions'] },
    ])
    expect(post.mock.calls.every((call) => (call as unknown as [string, string])[1] === ORIGIN)).toBe(true)
  })

  it('Tab으로 영상에 들어가면 영상 자리에 포커스 링을 그린다(다른 출처의 iframe은 :focus가 걸리지 않아 직접 표시한다)', () => {
    const { region } = setup('video')
    const f = frame(region)!
    const video = region.querySelector<HTMLElement>('.feature__video')!
    // 마우스로 영상을 눌렀을 때(Tab 없이 포커스가 넘어감)는 그리지 않는다
    f.focus()
    fireEvent.blur(window)
    expect(video.hasAttribute('data-focus')).toBe(false)
    fireEvent.focus(window)
    // Tab으로 들어갔다
    fireEvent.keyDown(window, { key: 'Tab' })
    fireEvent.blur(window)
    expect(video.hasAttribute('data-focus')).toBe(true)
    // 포커스가 이 문서로 돌아왔다
    fireEvent.focus(window)
    expect(video.hasAttribute('data-focus')).toBe(false)
    // Tab을 눌렀어도 포커스가 영상이 아닌 곳(다른 창)으로 갔으면 그리지 않는다
    region.querySelector<HTMLElement>('.feature__open')!.focus()
    expect(document.activeElement).not.toBe(f)
    fireEvent.keyDown(window, { key: 'Tab' })
    fireEvent.blur(window)
    expect(video.hasAttribute('data-focus')).toBe(false)
    // 링은 잘리지 않는 영상 자리에 그린다(걸리지 않는 iframe:focus-visible 규칙은 두지 않는다)
    const css = readFileSync(join(__dirname, '../src/feature/feature.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css).toMatch(/\.feature__video\[data-focus\] \{[^}]*outline: 2px solid var\(--ink\);[^}]*outline-offset: 3px/)
    expect(css).not.toMatch(/iframe:focus/)
  })

  it('유튜브 임베드는 보낸 곳을 알려야 재생된다: referrerpolicy를 둔다', () => {
    const { region } = setup('video')
    expect(frame(region)!.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin')
  })

  it('영상 자리가 닫혀 있는 동안에는 남아 있는 영상에 포커스가 가지 않는다(웰컴에 갔다 다시 내려와 처음부터 도는 동안)', () => {
    const { region, rerender } = setup('video')
    const slot = region.querySelector<HTMLElement>('.feature__video')!
    expect(slot).not.toHaveAttribute('inert')
    // 웰컴으로 올라갔다 다시 내려왔다: 영상은 DOM에 남아 있지만 자리는 아직 닫혀 있다
    rerender(<Feature step="idle" active={false} onOpenShelf={() => {}} />)
    rerender(<Feature step="bubbles" active onOpenShelf={() => {}} />)
    expect(frame(region)).not.toBeNull()
    expect(slot).toHaveAttribute('inert')
    // 영상 단계에 닿으면 다시 쓸 수 있다
    rerender(<Feature step="video" active onOpenShelf={() => {}} />)
    expect(slot).not.toHaveAttribute('inert')
  })
})

describe('Feature: CSS와 디자인 토큰', () => {
  const read = (path: string) => readFileSync(join(__dirname, path), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const css = read('../src/feature/feature.css')
  const index = read('../src/index.css')
  const rule = (selector: string) => {
    const at = css.indexOf(`${selector} {`)
    return at < 0 ? null : css.slice(at, css.indexOf('}', at))
  }
  const token = (name: string) => index.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1]

  it('컴포넌트에 색 값을 직접 쓰지 않는다(토큰만)', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(css).not.toMatch(/rgba?\(/)
    expect(css).not.toMatch(/italic/)
  })

  it('말풍선: 새 토큰 --bubble(초록) 바탕의 둥근 타원에 종이색 굵은 글자(편집자가 요청한 예외)', () => {
    const bubble = rule('.feature__bubble')!
    expect(bubble).toMatch(/background:\s*var\(--bubble\)/)
    expect(bubble).toMatch(/color:\s*var\(--paper\)/)
    expect(bubble).toMatch(/border-radius:\s*50%/)
    expect(bubble).toMatch(/font-weight:\s*(600|700)/)
    // 큰 글자(24px 이상)
    const size = bubble.match(/font-size:\s*clamp\((\d+)px/)
    expect(Number(size?.[1])).toBeGreaterThanOrEqual(24)
  })

  it('--bubble 위의 종이색 글자는 큰 글자 기준 대비 3:1 이상이다', () => {
    const bubble = token('--bubble')
    const paper = token('--paper')
    expect(bubble).toBeDefined()
    expect(contrastRatio(bubble!, paper!)).toBeGreaterThanOrEqual(3)
  })

  it('움직임의 시간은 timeline이 넣은 변수로, 이징은 --ease-shelf로 받는다. reduced-motion으로 끄지 않는다', () => {
    for (const name of Object.keys(featureCssVars())) expect(css, name).toContain(`var(${name}`)
    expect(css).toContain('var(--ease-shelf)')
    expect(css).not.toMatch(/prefers-reduced-motion/)
  })

  it('서가에서 올라왔을 때는 전환을 끈다', () => {
    expect(css).toMatch(/\.feature\[data-instant\][^{]*\{[^}]*transition:\s*none/)
  })

  it('내용 자리는 헤더 아래부터 비치는 책 위까지다(웰컴과 같은 자리)', () => {
    expect(rule('.feature')).toMatch(/padding:\s*var\(--header-h\) var\(--page-pad\) var\(--peek-zone, 0px\)/)
    expect(rule('.feature__peek')).toMatch(/height:\s*var\(--peek-zone, 0px\)/)
  })

  it('제목은 포커스를 받아도 테두리를 그리지 않는다(누르는 것이 아니다)', () => {
    expect(rule('.feature__title:focus')).toMatch(/outline:\s*none/)
  })
})

describe('Feature: 바탕색 위에 바로 놓인다(흰 판 없음. 2026-12-04)', () => {
  const css = readFileSync(join(__dirname, '../src/feature/feature.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

  it('내용 뒤에 깔린 판도, 판 크기로 자르는 창도 없다(편집자: "배경색만 넣고, 흰 네모 상자는 없애주세요")', () => {
    for (const step of FEATURE_STEPS) {
      const { region, unmount } = setup(step)
      expect(region.querySelector('.feature__sheet'), step).toBeNull()
      expect(region.querySelector('.feature__window'), step).toBeNull()
      unmount()
    }
    expect(css).not.toMatch(/feature__sheet|feature__window/)
    expect(css).not.toMatch(/--leaf-paper/)
    expect(css).not.toMatch(/box-shadow/)
  })

  it('글은 그 책의 바탕색 위의 먹이다: 옅은 먹(--ink-2)은 읽힌다는 보장이 없어 쓰지 않는다(책 페이지의 종이 밖과 같다)', () => {
    const stage = css.slice(css.indexOf('.feature__stage {'))
    const rule = stage.slice(0, stage.indexOf('}'))
    expect(rule).toMatch(/--ink:\s*var\(--shelf-ink\)/)
    expect(rule).toMatch(/--ink-2:\s*var\(--shelf-ink\)/)
    expect(rule).not.toMatch(/--paper:/)
  })
})

describe("Feature: 큰 문구의 '생각의 탄생'은 표지의 분홍 별색(2026-12-04)", () => {
  const read = (path: string) => readFileSync(join(__dirname, path), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

  it("'생각의 탄생'만 따로 싸고, 큰 문구의 글은 그대로다(읽기 도구에는 같은 한 문장)", () => {
    expect(FEATURE_CLAIM_SPOT).toBe('생각의 탄생')
    render(<Feature step="claim" active onOpenShelf={() => {}} />)
    const claim = document.querySelector<HTMLElement>('.feature__claim')!
    const spots = [...claim.querySelectorAll('.feature__spot')]
    expect(spots.map((s) => s.textContent)).toEqual(['생각의 탄생'])
    expect(spots[0].tagName).toBe('SPAN')
    expect(claim.textContent).toBe(FEATURE_CLAIM.join(' '))
    expect([...claim.querySelectorAll('.feature__line')].map((l) => l.textContent)).toEqual(FEATURE_CLAIM)
    // 말풍선(둘째에도 '생각의 탄생'이 있다)에는 칠하지 않는다
    expect(document.querySelectorAll('.feature__bubbles .feature__spot')).toHaveLength(0)
  })

  it('색은 편집자가 준 분홍 별색(#f7258f)이다: 토큰 --spot-pink(index.css)로만 쓴다', () => {
    expect(read('../src/index.css')).toMatch(/--spot-pink: #f7258f;/)
    expect(read('../src/feature/feature.css')).toMatch(/\.feature__spot \{\s*color: var\(--spot-pink\);\s*\}/)
  })
})

describe('Feature: 목업 위에서 포인터가 멈추면 "자세히 보기"(서가의 정면 책과 같다. 2026-12-07)', () => {
  const hint = () => document.querySelector<HTMLElement>('.phint')
  const rest = () => act(() => void vi.advanceTimersByTime(POINTER_HINT.stillMs))
  const open = () => document.querySelector<HTMLElement>('.feature__open')!

  it('다 펼쳐진 뒤 목업 위에서 마우스가 멈추면 포인터 옆에 글이 나오고, 떠나거나 누르면 거둔다', () => {
    vi.useFakeTimers()
    try {
      render(<Feature step="video" active onOpenShelf={() => {}} />)
      fireEvent.pointerMove(open(), { pointerType: 'mouse', clientX: 300, clientY: 400 })
      expect(hint()).toBeNull()
      rest()
      expect(hint()!.textContent).toBe(SHELF_HINT)
      expect(hint()!.style.left).toBe('300px')
      expect(hint()!.style.top).toBe('400px')
      fireEvent.pointerLeave(open(), { pointerType: 'mouse' })
      expect(hint()).toBeNull()
      fireEvent.pointerMove(open(), { pointerType: 'mouse', clientX: 310, clientY: 410 })
      rest()
      expect(hint()).not.toBeNull()
      fireEvent.pointerDown(open(), { pointerType: 'mouse' })
      expect(hint()).toBeNull()
      // 손가락으로는 나오지 않는다
      fireEvent.pointerMove(open(), { pointerType: 'touch', clientX: 310, clientY: 410 })
      rest()
      expect(hint()).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('다 펼쳐지기 전(목업이 눌리지 않는 동안)에는 나오지 않고, 그 모습을 떠나면 나와 있던 글을 거둔다', () => {
    vi.useFakeTimers()
    try {
      const props = { active: true, onOpenShelf: () => {} }
      const { rerender } = render(<Feature step="note" {...props} />)
      fireEvent.pointerMove(open(), { pointerType: 'mouse', clientX: 300, clientY: 400 })
      rest()
      expect(hint()).toBeNull()
      rerender(<Feature step="video" {...props} />)
      fireEvent.pointerMove(open(), { pointerType: 'mouse', clientX: 300, clientY: 400 })
      rest()
      expect(hint()).not.toBeNull()
      rerender(<Feature step="bubbles" {...props} />)
      expect(hint()).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('포인터를 올려도 목업이 들썩이지 않는다(떠오르던 움직임을 없앴다)', () => {
    const css = readFileSync(join(__dirname, '../src/feature/feature.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css).not.toMatch(/\.feature__open[^{]*:hover/)
    expect(css).not.toMatch(/\.feature__open \{[^}]*(transition|translate)/)
  })
})

describe('Feature: 권 번호의 윗선 · 영상의 가장자리 · 살짝 다듬은 모서리(2026-12-04)', () => {
  const read = (path: string) => readFileSync(join(__dirname, path), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const css = read('../src/feature/feature.css')
  const wide = css.slice(0, css.indexOf('@media (max-width: 899px)'))
  const narrow = css.slice(css.indexOf('@media (max-width: 899px)'))

  it('권 번호(48)는 글자의 윗선이 표제 글자의 윗선에 오게 내린다', () => {
    // 표제의 글자 크기를 변수로 두고(권 번호는 제 글자 크기가 따로라 em을 쓸 수 없다), 표제와 같은 0.143만큼에서 권 번호 자신의 윗틈 0.5px을 뺀다
    // (0.5px은 캡처의 픽셀로 맞춘 값이다: 계산값 1.5px로는 글자가 1px쯤 위에 그려졌다. 1회차 검수 실측)
    expect(wide).toMatch(/\.feature__heading \{[^}]*--title-fs: clamp\(22px, 2\.15cqw, 32px\);[^}]*font-size: var\(--title-fs\);/)
    expect(wide).toMatch(/\.feature__no \{[^}]*position: relative;[^}]*top: calc\(var\(--title-fs\) \* 0\.143 - 0\.5px\);/)
    expect(narrow).toMatch(/\.feature__heading \{[^}]*--title-fs: 22px;/)
  })

  it('영상의 크기는 16px의 배수 폭으로 내림한다(정수 픽셀의 정확한 16:9: 플레이어 안에 검은 틈이 생기지 않는다)', () => {
    expect(wide).toMatch(/--video-w-raw: min\(100cqw - var\(--mock-w\)/)
    expect(wide).toMatch(/--video-w: var\(--video-w-raw\);/)
    expect(css).toMatch(/@supports \(width: round\(down, 1px, 1px\)\) \{\s*\.feature__row \{\s*--video-w: round\(down, var\(--video-w-raw\), 16px\);/)
    // 영상 뒤의 판은 칠하지 않는다(먹색 판이 영상 가장자리로 한 픽셀 비치던 것)
    expect(css).not.toMatch(/\.feature__frame \{[^}]*background/)
    // 세로로 쌓는 좁은 화면도 같은 내림을 거친다: 거기서는 내림하기 전의 폭만 바꾼다
    expect(narrow).toMatch(/\.feature__row \{[^}]*--video-w-raw: min\(100cqw, 26cqh \* 16 \/ 9, 460px\);/)
    expect(narrow).not.toMatch(/--video-w:/)
  })

  it('영상의 모서리를 살짝 다듬는다: 토큰 --corner(편집자 요청의 예외)', () => {
    expect(read('../src/index.css')).toMatch(/--corner: 6px;/)
    expect(css).toMatch(/\.feature__frame \{[^}]*overflow: hidden;[^}]*border-radius: var\(--corner\);/)
    // 포커스 링을 그리는 영상 자리도 같은 모서리(링이 영상의 모서리를 따른다)
    expect(css).toMatch(/\.feature__video \{[^}]*border-radius: var\(--corner\);/)
  })
})

describe('Feature: 목업의 오른쪽 위 모서리 · 표제의 윗선 · 영상의 윗선을 한 줄에(2026-12-04)', () => {
  const css = readFileSync(join(__dirname, '../src/feature/feature.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const wide = css.slice(0, css.indexOf('@media (max-width: 899px)'))
  const narrow = css.slice(css.indexOf('@media (max-width: 899px)'))

  it('맞추는 줄은 목업 그림에서 책의 오른쪽 위 모서리가 놓인 높이다(그림 1200px 가운데 위에서 47px)', () => {
    expect(wide).toMatch(/\.feature__row \{[^}]*--top-line: calc\(var\(--mock-h\) \* 47 \/ 1200\);/)
    expect(FEATURE_MEDIA.mockupSize.height).toBe(1200)
  })

  it('표제는 글자의 윗선이 그 줄에 오게 내린다(줄 상자 위에서 글자 윗선까지 0.143em을 뺀다)', () => {
    expect(wide).toMatch(/\.feature__heading \{[^}]*margin: max\(0px, var\(--top-line\) - 0\.143em\) 0 0;/)
  })

  it('영상은 윗선이 그 줄에 온다(목업의 가운데에 맞추던 것을 바꿨다)', () => {
    expect(wide).toMatch(/\.feature__video \{[^}]*margin-top: var\(--top-line\);/)
    expect(wide).not.toMatch(/var\(--mock-h\) - var\(--video-w\) \* 9 \/ 16/)
  })

  it('세로로 쌓는 좁은 화면에서는 맞추지 않는다', () => {
    expect(narrow).toMatch(/\.feature__row \{[^}]*--top-line: 0px;/)
  })
})

describe('Feature: 목업을 누르면 상세 화면으로(2026-12-04)', () => {
  const title = books.find((b) => b.no === 48)!.title
  const button = (region: HTMLElement) => within(region).getByRole('button', { name: `${title} 자세히 보기`, hidden: true })

  it('다 펼쳐진 마지막 모습에서 목업은 버튼이고 누르면 48권을 연다', () => {
    const onOpenBook = vi.fn()
    const { region } = setup('video', { onOpenBook })
    expect(button(region)).toBeEnabled()
    expect(button(region).querySelector('img.feature__mockup')).not.toBeNull()
    fireEvent.click(button(region))
    expect(onOpenBook).toHaveBeenCalledTimes(1)
    expect(onOpenBook).toHaveBeenCalledWith(48)
  })

  it('애니메이션이 끝나기 전에는 눌리지 않는다(탭 순서에도 없다)', () => {
    for (const step of FEATURE_STEPS.filter((s) => s !== 'video')) {
      const onOpenBook = vi.fn()
      const { region, unmount } = setup(step, { onOpenBook })
      expect(button(region)).toBeDisabled()
      fireEvent.click(button(region))
      expect(onOpenBook).not.toHaveBeenCalled()
      unmount()
    }
  })
})

describe('Feature: 다시 보기(2026-12-08 편집자 요청)', () => {
  const css = readFileSync(join(__dirname, '../src/feature/feature.css'), 'utf8')
  const rule = (selector: string) => {
    const at = css.indexOf(`${selector} {`)
    expect(at, selector).toBeGreaterThanOrEqual(0)
    return css.slice(at, css.indexOf('}', at))
  }

  it('편집자의 한 마디 아래에 "다시 보기" 버튼이 있고, 누르면 처음부터 다시 보라고 알린다', () => {
    const onReplay = vi.fn()
    const { region } = setup('video', { onReplay })
    const button = within(region).getByRole('button', { name: '다시 보기' })
    expect(button).toHaveTextContent(/^다시 보기$/)
    // 읽는 순서: 편집자의 한 마디 다음
    const note = region.querySelector('.feature__note')!
    expect(note.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(button)
    expect(onReplay).toHaveBeenCalledTimes(1)
  })

  it('다 펼쳐진 마지막 모습에서만 보이고 눌린다(그 전에는 포커스도 읽기도 가지 않는다)', () => {
    for (const step of FEATURE_STEPS.filter((s) => s !== 'video')) {
      const { region, unmount } = setup(step, { onReplay: vi.fn() })
      const replay = region.querySelector('.feature__replay')
      expect(replay).not.toHaveAttribute('data-on')
      // inert: 포커스도 읽기도 가지 않는다(jsdom은 inert를 역할 조회에 반영하지 않아 속성으로 본다)
      expect(replay).toHaveAttribute('inert')
      unmount()
    }
    const { region } = setup('video', { onReplay: vi.fn() })
    expect(region.querySelector('.feature__replay')).toHaveAttribute('data-on')
    expect(region.querySelector('.feature__replay')).not.toHaveAttribute('inert')
  })

  it('누르면 포커스를 신간 소개 자리로 옮긴다(버튼이 사라져도 포커스가 문서 밖으로 빠지지 않는다)', () => {
    const { region } = setup('video', { onReplay: vi.fn() })
    fireEvent.click(within(region).getByRole('button', { name: '다시 보기' }))
    expect(document.activeElement).toBe(region)
  })

  it('연한 회색 글자이고, 포인터를 올리거나 키보드 포커스가 오면 먹으로 진해진다. 포커스 링은 2px 먹', () => {
    expect(rule('.feature__replay-button')).toMatch(/color: var\(--feature-replay\)/)
    // 포인터를 올렸을 때와 키보드 포커스가 왔을 때 같이 먹으로 진해진다
    const hover = css.slice(css.indexOf('.feature__replay-button:hover,'))
    expect(hover.slice(0, hover.indexOf('}'))).toMatch(/:focus-visible \{[^}]*color: var\(--ink\)/)
    const ring = css.slice(css.lastIndexOf('.feature__replay-button:focus-visible {'))
    expect(ring.slice(0, ring.indexOf('}'))).toMatch(/outline: 2px solid var\(--ink\)/)
    // 누르는 영역은 44px
    expect(rule('.feature__replay-button')).toMatch(/min-height: 44px/)
  })
})
