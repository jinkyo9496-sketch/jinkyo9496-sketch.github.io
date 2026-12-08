import { act, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AUTHORS } from '../src/authors/layout'
import { POINTER_HINT, READ_HINT, SHELF_HINT, usePointerHint } from '../src/chrome/PointerHint'
import { books } from '../src/data/books'
import { BookPage } from '../src/page/BookPage'
import { Shelf } from '../src/shelf/Shelf'
import Shelf3D from '../src/shelf3d/Shelf3D'
import type { SceneFactory, ShelfSceneHandle } from '../src/shelf3d/sceneTypes'

const hint = () => document.querySelector<HTMLElement>('.phint')
const rest = () => act(() => void vi.advanceTimersByTime(POINTER_HINT.stillMs))

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function Probe() {
  const tip = usePointerHint('안내 글')
  return (
    <div data-testid="zone" onMouseMove={(e) => tip.rest(e.clientX, e.clientY)} onMouseLeave={tip.drop}>
      {tip.node}
    </div>
  )
}

describe('포인터 옆의 안내 글(공용. 2026-12-07)', () => {
  it('한 글자 70ms로 찍힌다(2026-12-07 편집자: "타이핑이 너무 빨리 끝나버린다"). 저자 화면의 "강의 들으러 가기"도 같은 빠르기다(같은 날: "강의 들으러 가기도 이 속도로")', () => {
    expect(POINTER_HINT.charMs).toBe(70)
    expect(AUTHORS.hintCharMs).toBe(POINTER_HINT.charMs)
    // 멈춤·손떨림·포인터와의 사이도 저자 화면과 같다. 다른 것은 글이 들어갈 폭뿐이다(글의 길이가 달라서)
    expect(POINTER_HINT.roomPx).toBeLessThan(AUTHORS.hintRoomPx)
    expect(POINTER_HINT.stillMs).toBe(AUTHORS.hintStillMs)
    expect(POINTER_HINT.slackPx).toBe(AUTHORS.hintSlackPx)
    expect(POINTER_HINT.gapPx).toBe(AUTHORS.hintGapPx)
  })

  it('글은 서가의 "자세히 보기"와 책 페이지의 "읽어 보기"다', () => {
    expect(SHELF_HINT).toBe('자세히 보기')
    expect(READ_HINT).toBe('읽어 보기')
  })

  it('포인터가 멈추면 그 자리에 한 글자씩 나오고, 움직이거나 떠나면 거둔다', () => {
    render(<Probe />)
    const zone = screen.getByTestId('zone')
    fireEvent.mouseMove(zone, { clientX: 320, clientY: 210 })
    act(() => void vi.advanceTimersByTime(POINTER_HINT.stillMs - 1))
    expect(hint()).toBeNull()
    act(() => void vi.advanceTimersByTime(1))
    expect(hint()!.textContent).toBe('안내 글')
    expect(hint()).toHaveAttribute('aria-hidden', 'true')
    expect(hint()).toHaveAttribute('data-side', 'right')
    expect(hint()!.style.left).toBe('320px')
    expect(hint()!.style.top).toBe('210px')
    const letters = [...hint()!.children] as HTMLElement[]
    expect(letters.map((el) => el.style.getPropertyValue('--i'))).toEqual(['0', '1', '2', '3'])
    expect(hint()!.style.getPropertyValue('--hint-step')).toBe(`${POINTER_HINT.charMs}ms`)
    // 손떨림만큼은 그대로 둔다
    fireEvent.mouseMove(zone, { clientX: 320 + POINTER_HINT.slackPx, clientY: 210 })
    expect(hint()).not.toBeNull()
    fireEvent.mouseMove(zone, { clientX: 400, clientY: 210 })
    expect(hint()).toBeNull()
    rest()
    expect(hint()!.style.left).toBe('400px')
    fireEvent.mouseLeave(zone)
    expect(hint()).toBeNull()
    // 떠난 뒤에는 기다리던 것도 나오지 않는다
    fireEvent.mouseMove(zone, { clientX: 100, clientY: 100 })
    fireEvent.mouseLeave(zone)
    rest()
    expect(hint()).toBeNull()
  })

  it('오른쪽에 자리가 없으면 포인터의 왼쪽에 놓는다', () => {
    render(<Probe />)
    fireEvent.mouseMove(screen.getByTestId('zone'), { clientX: window.innerWidth - 20, clientY: 50 })
    rest()
    expect(hint()).toHaveAttribute('data-side', 'left')
  })

  it('모양: 화면에 고정된 종이색의 약간 타원형 상자(2026-12-07 편집자 요청), 포인터를 받지 않고, 색은 토큰', () => {
    const css = readFileSync('src/chrome/chrome.css', 'utf8')
    expect(css).toMatch(/\.phint \{[^}]*position:\s*fixed;[^}]*translate:\s*var\(--hint-gap, 14px\) -50%;[^}]*pointer-events:\s*none/)
    expect(css).toMatch(/\.phint\[data-side='left'\] \{[^}]*translate:\s*calc\(-100% - var\(--hint-gap, 14px\)\) -50%/)
    expect(css).toMatch(/\.phint > span \{[^}]*opacity:\s*0;[^}]*animation-delay:\s*calc\(var\(--i\) \* var\(--hint-step, 70ms\)\)/)
    const block = css.slice(css.indexOf('.phint {'))
    const rule = block.slice(0, block.indexOf('}'))
    expect(rule).toMatch(/background:\s*var\(--shelf-paper\)/)
    expect(rule).toMatch(/color:\s*var\(--shelf-ink\)/)
    expect(rule).toMatch(/border-radius:\s*999px/)
    expect(rule).toMatch(/padding:\s*7px 14px/)
    expect(rule).not.toMatch(/text-shadow/)
    expect(block).not.toMatch(/#[0-9a-f]{3,8}\b/i)
  })
})

const ROW = 630
const fakeScene = () => {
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
  return vi.fn<SceneFactory>(() => scene)
}

describe.each([
  ['WebGL 서가', (props: object) => <Shelf3D books={books} createScene={fakeScene()} {...props} />],
  ['CSS 서가', (props: object) => <Shelf books={books} {...props} />],
])('%s: 정면에 나온 책 위의 "자세히 보기"', (_name, make) => {
  const setup = (props: object = { onOpenCurrent: vi.fn() }) => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, width: 1440, height: ROW, right: 1440, bottom: ROW, toJSON: () => ({}),
    } as DOMRect)
    const view = render(make({ currentIndex: 4, onCurrentChange: vi.fn(), ...props }))
    const shelf = screen.getByRole('region', { name: '서가명강 서가' })
    const hit = shelf.querySelector<HTMLElement>('.shelf__hit')!
    const midY = ROW / 2 - parseFloat(shelf.style.getPropertyValue('--lift') || '0')
    const again = (more: object) => view.rerender(make({ currentIndex: 4, onCurrentChange: vi.fn(), ...props, ...more }))
    return { ...view, hit, midY, again }
  }

  it('가운데 책 위에서 멈추면 나오고, 책등 위나 빈 자리에서는 나오지 않는다', () => {
    const { hit, midY } = setup()
    fireEvent.mouseMove(hit, { clientX: 720, clientY: midY })
    rest()
    expect(hint()!.textContent).toBe(SHELF_HINT)
    // 옆의 책등으로 가면 거두고 다시 나오지 않는다
    fireEvent.mouseMove(hit, { clientX: 1100, clientY: midY })
    expect(hint()).toBeNull()
    rest()
    expect(hint()).toBeNull()
    fireEvent.mouseMove(hit, { clientX: 720, clientY: midY })
    rest()
    expect(hint()).not.toBeNull()
    fireEvent.mouseLeave(hit)
    expect(hint()).toBeNull()
  })

  it('누르면 거둔다', () => {
    const { hit, midY } = setup()
    fireEvent.mouseMove(hit, { clientX: 720, clientY: midY })
    rest()
    fireEvent.click(hit, { clientX: 720, clientY: midY })
    expect(hint()).toBeNull()
  })

  it('가운데 책을 눌러도 열리는 것이 없으면(onOpenCurrent 없음) 나오지 않는다', () => {
    const { hit, midY } = setup({})
    fireEvent.mouseMove(hit, { clientX: 720, clientY: midY })
    rest()
    expect(hint()).toBeNull()
  })

  it('글이 나온 뒤 책이 책등으로 꽂히면(화면을 옮김: 포인터는 그대로) 거둔다', () => {
    const { hit, midY, again } = setup()
    fireEvent.mouseMove(hit, { clientX: 720, clientY: midY })
    rest()
    expect(hint()).not.toBeNull()
    again({ closed: true, lineup: true })
    expect(hint()).toBeNull()
  })

  it('멈추기를 기다리는 사이에 책이 꽂히면 글이 나오지 않는다', () => {
    const { hit, midY, again } = setup()
    fireEvent.mouseMove(hit, { clientX: 720, clientY: midY })
    again({ closed: true, lineup: true })
    rest()
    expect(hint()).toBeNull()
  })

  it('책이 다 책등으로 꽂혀 있는 동안(closed)에는 나오지 않는다', () => {
    const { hit, midY } = setup({ onOpenCurrent: vi.fn(), closed: true })
    for (let x = 0; x <= 1440; x += 40) {
      fireEvent.mouseMove(hit, { clientX: x, clientY: midY })
      rest()
      expect(hint()).toBeNull()
    }
  })
})

describe('책 페이지: 떠 있는 책 위의 "읽어 보기"', () => {
  const setup = (props: Partial<Parameters<typeof BookPage>[0]> = {}) => {
    const onSpread = vi.fn()
    render(<BookPage books={books} currentIndex={10} onGo={vi.fn()} onSpread={onSpread} {...props} />)
    return { onSpread }
  }
  const cover = () => screen.getByRole('button', { name: '펼쳐 보기' })

  it('덮인 책 위에서 마우스 포인터가 멈추면 나오고, 떠나거나 누르면 거둔다', () => {
    setup()
    fireEvent.pointerMove(cover(), { pointerType: 'mouse', clientX: 300, clientY: 400 })
    rest()
    expect(hint()!.textContent).toBe(READ_HINT)
    expect(hint()!.style.left).toBe('300px')
    fireEvent.pointerLeave(cover(), { pointerType: 'mouse' })
    expect(hint()).toBeNull()
    fireEvent.pointerMove(cover(), { pointerType: 'mouse', clientX: 300, clientY: 400 })
    rest()
    expect(hint()).not.toBeNull()
    fireEvent.pointerDown(cover(), { pointerType: 'mouse' })
    expect(hint()).toBeNull()
  })

  it('권이 넘어가면 거둔다', () => {
    const onSpread = vi.fn()
    const view = render(<BookPage books={books} currentIndex={10} onGo={vi.fn()} onSpread={onSpread} />)
    fireEvent.pointerMove(cover(), { pointerType: 'mouse', clientX: 300, clientY: 400 })
    rest()
    expect(hint()).not.toBeNull()
    view.rerender(<BookPage books={books} currentIndex={11} onGo={vi.fn()} onSpread={onSpread} />)
    expect(hint()).toBeNull()
  })

  it('터치에는 없다', () => {
    setup()
    fireEvent.pointerMove(cover(), { pointerType: 'touch', clientX: 300, clientY: 400 })
    rest()
    expect(hint()).toBeNull()
  })

  it('펼친 책의 면 위에서는 나오지 않는다', () => {
    setup({ spread: 1 })
    const group = screen.getByRole('group', { name: '책 펼쳐 보기' })
    for (const el of group.querySelectorAll('.bookpage__hit')) {
      fireEvent.pointerMove(el, { pointerType: 'mouse', clientX: 300, clientY: 400 })
      rest()
    }
    expect(hint()).toBeNull()
  })
})
