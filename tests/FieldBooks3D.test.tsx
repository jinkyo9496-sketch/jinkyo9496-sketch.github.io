import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fieldBooks, fields } from '../src/data/fields'
import { Fields } from '../src/fields/Fields'
import { CONTEXT_RESTORE_WAIT_MS, FieldBooks3D, shelfLookHeight, type FlyReturner } from '../src/fields3d/FieldBooks3D'
import { edgeFadeWidth, FIELDS_LAYOUT, fieldsView } from '../src/fields3d/motion'
import { FIELDS_SCROLL, rubberBand } from '../src/fields3d/scroll'
import { POINTER_HINT, SHELF_HINT } from '../src/chrome/PointerHint'
import type { FieldsRow, FieldsSceneFactory, FieldsSceneHandle } from '../src/fields3d/sceneTypes'

const WIDTH = 818
const HEIGHT = 762

/** 가짜 장면에서 멈춘 책(표지가 정면)의 자리: 224px 간격, 폭 190px. 스크롤한 만큼 왼쪽으로 간다 */
const PITCH = 224
const BOX = { top: 270, width: 190, height: 220 }
const boxLeft = (i: number, scroll = 0) => 40 + i * PITCH - scroll
/** 가장 긴 줄(생명과학 6권)의 가짜 값: 끝까지 760px, 책마다 멈출 자리 */
const ROW_6: FieldsRow = { max: 760, stops: [0, 224, 448, 672, 760, 760] }
/** 철학(5권) */
const ROW_5: FieldsRow = { max: 88, stops: [0, 88, 88, 88, 88] }
/** 세 권 이하: 고정 */
const ROW_FIXED: FieldsRow = { max: 0, stops: [0, 0, 0] }

/** WebGL 장면을 대신하는 가짜: 무엇을 전달받았는지만 적어 둔다. `settle(row)`는 책이 다 돌아 멈췄다고 알린다 */
const fakeScene = () => {
  let onRow: ((row: FieldsRow | null) => void) | undefined
  const setScroll = vi.fn<FieldsSceneHandle['setScroll']>()
  const lastScroll = (): number => setScroll.mock.calls.at(-1)?.[0] ?? 0
  const scene = {
    setStage: vi.fn(),
    setField: vi.fn<FieldsSceneHandle['setField']>(),
    setActive: vi.fn(),
    leave: vi.fn(),
    setScroll,
    setHover: vi.fn<FieldsSceneHandle['setHover']>(),
    bookAt: vi.fn<FieldsSceneHandle['bookAt']>(() => null),
    bookBox: vi.fn<FieldsSceneHandle['bookBox']>((i) => ({ left: boxLeft(i, lastScroll()), ...BOX })),
    restore: vi.fn(),
    dispose: vi.fn(),
  } satisfies FieldsSceneHandle
  const create = vi.fn<FieldsSceneFactory>((options) => {
    onRow = options.onRow
    return scene
  })
  const settle = (row: FieldsRow | null) => act(() => onRow?.(row))
  return { scene, create, settle, lastScroll }
}

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(HEIGHT)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(WIDTH)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const philosophy = fields[0]
const psychology = fields[1]

describe('FieldBooks3D: 가리키는 학문의 책을 캔버스에 그린다', () => {
  const setup = (props: Partial<Parameters<typeof FieldBooks3D>[0]> = {}) => {
    const fake = fakeScene()
    const { scene, create } = fake
    const onFail = vi.fn()
    const onOpenBook = vi.fn()
    const base = { field: philosophy, active: true, onFail, onOpenBook, createScene: create }
    const view = render(<FieldBooks3D {...base} {...props} />)
    const show = (next: Partial<Parameters<typeof FieldBooks3D>[0]>) => view.rerender(<FieldBooks3D {...base} {...props} {...next} />)
    return { ...view, ...fake, scene, create, onFail, onOpenBook, show }
  }

  it('캔버스는 보조 기술에 보이지 않고, 장면은 그 캔버스와 지금 학문의 책으로 만든다', () => {
    const { container, create } = setup()
    const canvas = container.querySelector('canvas')!
    expect(canvas).toBeInTheDocument()
    expect(canvas.closest('[aria-hidden="true"]')).not.toBeNull()
    expect(create).toHaveBeenCalledTimes(1)
    const options = create.mock.calls[0][0]
    expect(options.canvas).toBe(canvas)
    expect(options.field.key).toBe('철학')
    expect(options.field.books.map((b) => b.no)).toEqual([5, 18, 24, 32, 48])
  })

  it('화면에 들어오기 전에는 장면을 만들지 않는다(WebGL 컨텍스트를 미리 쓰지 않는다)', () => {
    const { container, create, scene, show } = setup({ active: false })
    expect(create).not.toHaveBeenCalled()
    expect(container.querySelector('canvas')).toBeNull()
    show({ active: true })
    expect(create).toHaveBeenCalledTimes(1)
    expect(scene.setActive).toHaveBeenLastCalledWith(true)
  })

  it('책 자리의 크기와 해상도 배율(최대 2)을 장면에 알린다', () => {
    vi.spyOn(window, 'devicePixelRatio', 'get').mockReturnValue(3)
    const { scene } = setup()
    expect(scene.setStage).toHaveBeenLastCalledWith({
      width: WIDTH,
      height: HEIGHT,
      pixelRatio: 2,
      canvas: { width: WIDTH, height: HEIGHT, left: 0, top: 0 },
    })
  })

  it('캔버스의 왼쪽 끝(다이얼 쪽 서랍 입구)에서 책이 옅어지는 폭을 책 자리의 크기에 맞춰 넣는다. 책 버튼(포커스 링)은 옅어지지 않는다', () => {
    const { container } = setup()
    const host = container.querySelector<HTMLElement>('.fbooks3d__canvas')!
    const expected = edgeFadeWidth(fieldsView({ width: WIDTH, height: HEIGHT }))
    expect(parseFloat(host.style.getPropertyValue('--edge-fade'))).toBeCloseTo(expected, 1)
    expect(host.style.getPropertyValue('--edge-fade')).toMatch(/px$/)
    expect(container.querySelector<HTMLElement>('.fbooks3d__books')!.style.getPropertyValue('--edge-fade')).toBe('')
    expect(host.contains(container.querySelector('.fbooks3d__books'))).toBe(false)
  })

  it('책의 크기는 서가 책의 높이(--book-h) 그대로다(1918×1000에서 660px). 편집자가 바꾸라기 전엔 바꾸지 않는다 (2026-12-08 4차 692 → 8차 719 → 12-09 660 → 719 → 692 → 같은 날 편집자 "좀 줄여봐" → 660px 선택)', () => {
    const shelfScreen = document.createElement('div')
    shelfScreen.className = 'screen--shelf'
    const shelf = document.createElement('div')
    shelf.className = 'shelf'
    shelf.style.setProperty('--book-h', '500px')
    shelfScreen.append(shelf)
    document.body.append(shelfScreen)
    const fake = fakeScene()
    render(<FieldBooks3D field={philosophy} active onFail={vi.fn()} onOpenBook={vi.fn()} createScene={fake.create} />)
    const stage = fake.scene.setStage.mock.calls.at(-1)?.[0] as { book?: number }
    expect(stage.book).toBeCloseTo(500, 6)
    // 1918×1000(서가 책 660px)에서 660px
    expect(shelfLookHeight(660)).toBeCloseTo(660, 6)
    shelfScreen.remove()
  })

  it('서가가 나중에 생기거나 바뀌어도 크기를 다시 잰다: 분류에 들어설 때 서가의 지금 --book-h를 쓰고, 그 뒤 바뀌면 따라간다 (2026-12-09: 처음 열 때 438px로 작게 남던 것)', () => {
    const fake = fakeScene()
    const { rerender } = render(
      <FieldBooks3D field={philosophy} active={false} onFail={vi.fn()} onOpenBook={vi.fn()} createScene={fake.create} />,
    )
    // 분류가 먼저 그려진 뒤에 서가가 생긴다(앱을 처음 열 때)
    const shelfScreen = document.createElement('div')
    shelfScreen.className = 'screen--shelf'
    const shelf = document.createElement('div')
    shelf.className = 'shelf'
    shelf.style.setProperty('--book-h', '500px')
    shelfScreen.append(shelf)
    document.body.append(shelfScreen)
    const scale = 1
    const book = () => (fake.scene.setStage.mock.calls.at(-1)?.[0] as { book?: number } | undefined)?.book
    rerender(<FieldBooks3D field={philosophy} active onFail={vi.fn()} onOpenBook={vi.fn()} createScene={fake.create} />)
    expect(book()).toBeCloseTo(500 * scale, 6)
    // 그 뒤 서가의 책 높이가 바뀌면(창 크기) 따라간다
    act(() => shelf.style.setProperty('--book-h', '400px'))
    return waitFor(() => expect(book()).toBeCloseTo(400 * scale, 6)).finally(() => shelfScreen.remove())
  })

  it('첫 책이 놓이는 왼쪽 끝(분류 화면 `.fields`의 왼쪽에서 잰 px)을 --fbook-start로 넣는다: 제목 띠가 거기서 잘린다. 사라지면 지운다 (2026-12-08 3차)', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const left = this.classList.contains('fbooks3d') ? 330 : 0
      return { left, top: 0, right: left + WIDTH, bottom: HEIGHT, width: WIDTH, height: HEIGHT, x: left, y: 0, toJSON: () => ({}) } as DOMRect
    })
    const fieldsRoot = document.createElement('div')
    fieldsRoot.className = 'fields'
    document.body.append(fieldsRoot)
    const fake = fakeScene()
    const view = render(<FieldBooks3D field={philosophy} active onFail={vi.fn()} onOpenBook={vi.fn()} createScene={fake.create} />, {
      container: fieldsRoot.appendChild(document.createElement('div')),
    })
    const expected = 330 + FIELDS_LAYOUT.margin * fieldsView({ width: WIDTH, height: HEIGHT }).pxPerUnit
    expect(parseFloat(fieldsRoot.style.getPropertyValue('--fbook-start'))).toBeCloseTo(expected, 0)
    // 책이 옅어지며 사라지는 선(책 자리의 왼쪽 끝 = 캔버스 마스크의 시작)과 그 폭: 제목 띠도 같은 선에서 같은 폭으로 옅어진다(2026-12-08 6차)
    expect(fieldsRoot.style.getPropertyValue('--fbook-edge')).toBe('330.0px')
    expect(parseFloat(fieldsRoot.style.getPropertyValue('--fbook-fade'))).toBeCloseTo(edgeFadeWidth(fieldsView({ width: WIDTH, height: HEIGHT })), 1)
    view.unmount()
    expect(fieldsRoot.style.getPropertyValue('--fbook-start')).toBe('')
    expect(fieldsRoot.style.getPropertyValue('--fbook-edge')).toBe('')
    expect(fieldsRoot.style.getPropertyValue('--fbook-fade')).toBe('')
    fieldsRoot.remove()
  })

  it('가리키는 학문이 바뀌면 그 학문의 책들이 장면에 전해진다', () => {
    const { scene, show } = setup()
    expect(scene.setField).toHaveBeenLastCalledWith({ key: '철학', books: fieldBooks(philosophy) })
    show({ field: psychology })
    const last = scene.setField.mock.calls.at(-1)![0]
    expect(last.key).toBe('심리')
    expect(last.books.map((b) => b.no)).toEqual([28, 30])
    show({ field: fields[8] })
    expect(scene.setField.mock.calls.at(-1)![0].books.map((b) => b.no)).toEqual([...fields[8].nos])
  })

  it('같은 학문으로 다시 그려도 장면에 다시 전하지 않는다', () => {
    const { scene, show } = setup()
    const calls = scene.setField.mock.calls.length
    show({})
    expect(scene.setField).toHaveBeenCalledTimes(calls)
  })

  it('서가로 보기로 떠나는 동안(leaving)에는 보이던 책을 서랍으로 들여보낸다: 한 번만 (2026-12-08)', () => {
    const { scene, show } = setup()
    expect(scene.leave).not.toHaveBeenCalled()
    show({ leaving: true })
    expect(scene.leave).toHaveBeenCalledTimes(1)
    show({ leaving: true })
    expect(scene.leave).toHaveBeenCalledTimes(1)
  })

  it('화면을 떠나면 멈추고, 돌아오면 다시 시작한다(장면은 그대로 쓴다)', () => {
    const { scene, create, show } = setup()
    expect(scene.setActive).toHaveBeenLastCalledWith(true)
    show({ active: false })
    expect(scene.setActive).toHaveBeenLastCalledWith(false)
    show({ active: true })
    expect(scene.setActive).toHaveBeenLastCalledWith(true)
    expect(create).toHaveBeenCalledTimes(1)
    expect(scene.dispose).not.toHaveBeenCalled()
  })

  it('떠나 있는 동안 학문이 바뀌어도 돌아왔을 때 그 학문의 책이 전해져 있다', () => {
    const { scene, show } = setup()
    show({ active: false })
    show({ active: false, field: psychology })
    show({ active: true, field: psychology })
    expect(scene.setField.mock.calls.at(-1)![0].key).toBe('심리')
    // 학문을 먼저 알리고 나서 화면을 켠다(켤 때 그 학문이 1부터 등장한다)
    const fieldOrder = scene.setField.mock.invocationCallOrder.at(-1)!
    const activeOrder = scene.setActive.mock.invocationCallOrder.at(-1)!
    expect(fieldOrder).toBeLessThan(activeOrder)
  })

  it('그 학문의 책마다 버튼이 있다(이름 "N권 제목"). 글자 목록을 따로 두지 않는다', () => {
    const { show, container } = setup()
    const list = screen.getByRole('list', { name: '철학의 책' })
    const buttons = within(list).getAllByRole('button')
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(fieldBooks(philosophy).map((b) => `${b.no}권 ${b.title}`))
    // 모두 탭 순서에 든다(다이얼의 지금 학문 → 책들)
    buttons.forEach((b) => expect(b.tabIndex).toBe(0))
    expect(container.querySelector('.sr-only')).toBeNull()
    expect(list.textContent).toBe('')
    show({ field: psychology })
    expect(within(screen.getByRole('list', { name: '심리의 책' })).getAllByRole('button')).toHaveLength(2)
  })

  it('장면을 만들지 못하면 알린다(부모가 글자 목록으로 바꾼다)', () => {
    const onFail = vi.fn()
    const create = vi.fn<FieldsSceneFactory>(() => {
      throw new Error('no webgl')
    })
    const { container } = render(<FieldBooks3D field={philosophy} active onFail={onFail} createScene={create} />)
    expect(onFail).toHaveBeenCalledTimes(1)
    expect(container.querySelector('canvas')).toBeNull()
  })

  it('컨텍스트를 잃고 돌아오지 않으면 알리고, 곧 돌아오면 다시 그린다', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { container, scene, onFail } = setup()
    const canvas = container.querySelector('canvas')!
    const lost = new Event('webglcontextlost', { cancelable: true })
    act(() => void canvas.dispatchEvent(lost))
    expect(lost.defaultPrevented).toBe(true)
    act(() => void canvas.dispatchEvent(new Event('webglcontextrestored')))
    act(() => void vi.advanceTimersByTime(CONTEXT_RESTORE_WAIT_MS + 10))
    expect(onFail).not.toHaveBeenCalled()
    expect(scene.restore).toHaveBeenCalledTimes(1)

    act(() => void canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true })))
    act(() => void vi.advanceTimersByTime(CONTEXT_RESTORE_WAIT_MS + 10))
    expect(onFail).toHaveBeenCalledTimes(1)
  })

  it('치우면 장면과 캔버스를 버린다', () => {
    const { container, scene, unmount } = setup()
    const host = container.querySelector('.fbooks3d__canvas')!
    unmount()
    expect(scene.dispose).toHaveBeenCalledTimes(1)
    expect(host.querySelector('canvas')).toBeNull()
  })
})

/** 가장 긴 줄: 생명과학(6권). 네 권 이상이라 끌어 넘기고, 화면 밖으로 가려진 책이 있다 */
const longest = fields[4]

describe('FieldBooks3D: 책 줄을 끌어서 넘긴다 (S13)', () => {
  const setup = (props: Partial<Parameters<typeof FieldBooks3D>[0]> = {}) => {
    const fake = fakeScene()
    const onOpenBook = vi.fn()
    const base = { field: longest, active: true, onOpenBook, createScene: fake.create }
    const view = render(<FieldBooks3D {...base} {...props} />)
    const show = (next: Partial<Parameters<typeof FieldBooks3D>[0]>) => view.rerender(<FieldBooks3D {...base} {...props} {...next} />)
    const area = view.container.querySelector<HTMLElement>('.fbooks3d')!
    const down = (x: number, y: number) => fireEvent.pointerDown(area, { clientX: x, clientY: y, button: 0, pointerId: 1 })
    const move = (x: number, y: number) => fireEvent.pointerMove(area, { clientX: x, clientY: y, pointerId: 1 })
    const up = (x: number, y: number) => fireEvent.pointerUp(area, { clientX: x, clientY: y, pointerId: 1 })
    return { ...view, ...fake, onOpenBook, show, area, down, move, up }
  }
  /** 흐르고 되돌아오는 움직임이 끝날 만큼 시간을 보낸다 */
  const settleMotion = (ms = 3000) => act(() => void vi.advanceTimersByTime(ms))

  it('책들이 다 돌기 전에는 끌 수 없다', () => {
    const { scene, area, down, move, up } = setup()
    down(500, 300)
    move(380, 302)
    up(380, 302)
    expect(scene.setScroll).not.toHaveBeenCalled()
    expect(area).not.toHaveAttribute('data-grab')
  })

  it('네 권 이상이면 잡고 좌우로 끄는 만큼 줄이 손을 따라온다', () => {
    const { scene, settle, area, down, move, up, lastScroll } = setup()
    settle(ROW_6)
    expect(area).toHaveAttribute('data-grab')
    down(500, 300)
    move(497, 300) // 문턱(6px) 아래: 아직 끌기가 아니다
    expect(scene.setScroll).not.toHaveBeenCalled()
    move(400, 304)
    expect(lastScroll()).toBe(100)
    expect(area).toHaveAttribute('data-dragging')
    move(350, 310)
    expect(lastScroll()).toBe(150)
    move(420, 310) // 되돌리면 되돌아온다
    expect(lastScroll()).toBe(80)
    up(420, 310)
    expect(area).not.toHaveAttribute('data-dragging')
  })

  it('줄의 자리를 부모에게 알린다(onScroll): 지금 자리·멈출 자리·첫 책 왼쪽에서 빨간 선까지(px). 제목 띠가 따라간다 (2026-12-08 5차)', () => {
    const onScroll = vi.fn()
    const { settle, down, move, up } = setup({ onScroll })
    settle(ROW_6)
    const focus = (FIELDS_LAYOUT.focus - FIELDS_LAYOUT.margin) * fieldsView({ width: WIDTH, height: HEIGHT }).pxPerUnit
    expect(onScroll).toHaveBeenLastCalledWith({ pos: 0, stops: ROW_6.stops, focus: expect.closeTo(focus, 1) })
    down(500, 300)
    move(400, 300)
    expect(onScroll).toHaveBeenLastCalledWith({ pos: 100, stops: ROW_6.stops, focus: expect.closeTo(focus, 1) })
    up(400, 300)
  })

  it('맨 앞의 책(제목이 먹색인 책)은 멈출 자리가 지금 자리에서 가장 가까운 책이다: 빨간 선에 가장 가까운 책 (2026-12-08 5차)', () => {
    const onPoint = vi.fn()
    const { settle, down, move, up } = setup({ onPoint })
    settle(ROW_6)
    down(500, 300)
    move(350, 300) // 150: 224(둘째 책)에 더 가깝다
    expect(onPoint).toHaveBeenLastCalledWith({ lead: 1, hover: null })
    move(400, 300) // 100: 0(첫 책)에 더 가깝다
    expect(onPoint).toHaveBeenLastCalledWith({ lead: 0, hover: null })
    up(400, 300)
  })

  it('고른 책의 멈출 자리로 줄을 옮긴다(seek: 책 아래의 권수 다이얼이 쓴다. 2026-12-08 5차)', () => {
    vi.useFakeTimers()
    const seek: { current: ((i: number) => void) | null } = { current: null }
    const { settle, lastScroll } = setup({ seek })
    settle(ROW_6)
    act(() => seek.current?.(3))
    settleMotion(1500)
    expect(lastScroll()).toBe(672)
    act(() => seek.current?.(0))
    settleMotion(1500)
    expect(lastScroll()).toBe(0)
  })

  it('세 권 이하는 고정이다: 끌어도 움직이지 않고 잡는 커서도 아니다', () => {
    const { scene, settle, area, down, move, up } = setup({ field: fields[2] })
    settle(ROW_FIXED)
    expect(area).not.toHaveAttribute('data-grab')
    down(500, 300)
    move(300, 300)
    up(300, 300)
    expect(scene.setScroll).not.toHaveBeenCalled()
    expect(area).not.toHaveAttribute('data-dragging')
  })

  it('세로로 더 움직인 끌기는 줄을 넘기지 않는다(다이얼 돌리기의 몫)', () => {
    const { scene, settle, down, move, up } = setup()
    settle(ROW_6)
    down(500, 300)
    move(495, 360)
    move(300, 380) // 방향은 문턱을 넘는 순간에 정해진다
    up(300, 380)
    expect(scene.setScroll).not.toHaveBeenCalled()
  })

  it('끝 너머로 끌면 손보다 덜 가고(저항), 놓으면 끝으로 되돌아온다', () => {
    vi.useFakeTimers()
    const { settle, down, move, up, lastScroll } = setup()
    settle(ROW_6)
    down(300, 300)
    move(500, 300) // 처음 자리에서 오른쪽으로 200px
    expect(lastScroll()).toBeCloseTo(rubberBand(-200, ROW_6.max), 6)
    expect(lastScroll()).toBeLessThan(0)
    expect(lastScroll()).toBeGreaterThan(-FIELDS_SCROLL.overscrollPx)
    act(() => void vi.advanceTimersByTime(300)) // 멈췄다가 놓는다
    up(500, 300)
    settleMotion()
    expect(lastScroll()).toBe(0)
  })

  it('손을 떼면 관성으로 조금 더 흐르다 멈춘다', () => {
    vi.useFakeTimers()
    const { scene, settle, down, move, up, lastScroll } = setup()
    settle(ROW_6)
    down(600, 300)
    for (const x of [560, 520, 480]) {
      act(() => void vi.advanceTimersByTime(10))
      move(x, 300)
    }
    expect(lastScroll()).toBe(120)
    up(480, 300)
    settleMotion()
    const after = lastScroll()
    expect(after).toBeGreaterThan(120 + 100)
    expect(after).toBeLessThanOrEqual(ROW_6.max)
    // 멈춘 뒤에는 더 부르지 않는다
    const calls = scene.setScroll.mock.calls.length
    settleMotion(1000)
    expect(scene.setScroll).toHaveBeenCalledTimes(calls)
  })

  it('세게 던져도 끝에서 멈춘다(가장 긴 줄 6권을 끝까지)', () => {
    vi.useFakeTimers()
    const { scene, settle, down, move, up, lastScroll } = setup()
    settle(ROW_6)
    for (let n = 0; n < 4; n++) {
      down(700, 300)
      for (const x of [600, 500, 400, 300]) {
        act(() => void vi.advanceTimersByTime(8))
        move(x, 300)
      }
      up(300, 300)
      settleMotion()
    }
    expect(lastScroll()).toBe(ROW_6.max)
    const all = scene.setScroll.mock.calls.map(([px]) => px)
    expect(Math.max(...all)).toBeLessThan(ROW_6.max + FIELDS_SCROLL.overscrollPx)
  })

  it('저자 화면으로 내려갈 때(rest) 서랍 입구에 걸린 맨 앞 책이 다 보이게 줄이 오른쪽으로 밀린다(2026-12-08)', () => {
    vi.useFakeTimers()
    const { settle, down, move, up, show, lastScroll } = setup()
    settle(ROW_6)
    down(600, 300)
    move(500, 300) // 100px 넘겨 첫 책이 서랍 입구에 걸린 채로 둔다
    act(() => void vi.advanceTimersByTime(300))
    up(500, 300)
    settleMotion()
    expect(lastScroll()).toBe(100)
    show({ rest: true })
    settleMotion()
    expect(lastScroll()).toBe(0)
  })

  it('끝까지 넘긴 줄도 내려갈 때 왼쪽에 걸린 책이 멈출 자리로 되돌아온다', () => {
    vi.useFakeTimers()
    const { settle, down, move, up, show, lastScroll } = setup()
    settle(ROW_6)
    down(900, 300)
    move(100, 300) // 끝(760) 너머까지
    act(() => void vi.advanceTimersByTime(300))
    up(100, 300)
    settleMotion()
    expect(lastScroll()).toBe(ROW_6.max)
    show({ rest: true })
    settleMotion()
    expect(lastScroll()).toBe(672)
  })

  it('맨 앞 책이 다 보이면 내려가도 줄은 그대로다', () => {
    vi.useFakeTimers()
    const { scene, settle, show } = setup()
    settle(ROW_6)
    show({ rest: true })
    settleMotion()
    expect(scene.setScroll).not.toHaveBeenCalled()
  })

  it('흐르는 줄을 다시 잡으면 그 자리에서 멈춘다', () => {
    vi.useFakeTimers()
    const { scene, settle, down, move, up, lastScroll } = setup()
    settle(ROW_6)
    down(600, 300)
    for (const x of [560, 520, 480]) {
      act(() => void vi.advanceTimersByTime(10))
      move(x, 300)
    }
    up(480, 300)
    act(() => void vi.advanceTimersByTime(60))
    const caught = lastScroll()
    down(480, 300)
    const calls = scene.setScroll.mock.calls.length
    settleMotion(1000)
    expect(scene.setScroll).toHaveBeenCalledTimes(calls)
    move(430, 300)
    expect(lastScroll()).toBeCloseTo(caught + 50, 6)
  })

  it('학문이 바뀌면 스크롤은 0에서 다시 시작한다', () => {
    const { settle, down, move, up, lastScroll, show } = setup()
    settle(ROW_6)
    down(500, 300)
    move(300, 300)
    up(300, 300)
    expect(lastScroll()).toBe(200)
    show({ field: philosophy })
    settle(null)
    settle(ROW_5)
    down(500, 300)
    move(470, 300)
    expect(lastScroll()).toBe(30)
  })

  it('←/→ 키는 줄을 한 권씩 넘기고 끝에서 멈춘다', () => {
    vi.useFakeTimers()
    const { settle, lastScroll, scene } = setup()
    settle(ROW_6)
    const key = (k: string) => {
      fireEvent.keyDown(window, { key: k })
      settleMotion(1200)
    }
    key('ArrowRight')
    expect(lastScroll()).toBe(224)
    key('ArrowRight')
    expect(lastScroll()).toBe(448)
    key('ArrowLeft')
    expect(lastScroll()).toBe(224)
    key('ArrowLeft')
    key('ArrowLeft')
    expect(lastScroll()).toBe(0)
    for (let i = 0; i < 6; i++) key('ArrowRight')
    expect(lastScroll()).toBe(ROW_6.max)
    // 이어서 빠르게 두 번 누르면 두 권을 간다(가던 목표에서 한 권 더)
    key('ArrowLeft')
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    settleMotion(1500)
    expect(lastScroll()).toBe(224)
    // 다른 키와 조합 키는 건드리지 않는다
    const calls = scene.setScroll.mock.calls.length
    fireEvent.keyDown(window, { key: 'ArrowRight', shiftKey: true })
    fireEvent.keyDown(window, { key: 'a' })
    settleMotion(500)
    expect(scene.setScroll).toHaveBeenCalledTimes(calls)
  })

  describe('오른쪽 끝의 넘기기 버튼 `>` (2026-11-27)', () => {
    const next = () => screen.queryByRole('button', { name: '다음 책 보기' })

    it('넘길 책이 남아 있을 때만 있다: 다 돌기 전과 세 권 이하에서는 없다', () => {
      const { settle } = setup()
      expect(next()).toBeNull()
      settle(ROW_FIXED)
      expect(next()).toBeNull()
      settle(ROW_6)
      expect(next()).toBeInTheDocument()
      settle(null)
      expect(next()).toBeNull()
    })

    it('누르면 줄이 한 권씩 넘어가고, 끝에 닿으면 없어진다. 책은 열리지 않는다', () => {
      vi.useFakeTimers()
      const { settle, lastScroll, onOpenBook, scene } = setup()
      scene.bookAt.mockReturnValue(3)
      settle(ROW_6)
      const press = () => {
        fireEvent.pointerDown(next()!, { clientX: 800, clientY: 380, button: 0, pointerId: 1 })
        fireEvent.pointerUp(next()!, { clientX: 800, clientY: 380, pointerId: 1 })
        fireEvent.click(next()!, { clientX: 800, clientY: 380 })
        settleMotion(1200)
      }
      press()
      expect(lastScroll()).toBe(224)
      press()
      press()
      expect(lastScroll()).toBe(672)
      expect(next()).toBeInTheDocument()
      press()
      expect(lastScroll()).toBe(ROW_6.max)
      expect(next()).toBeNull()
      expect(onOpenBook).not.toHaveBeenCalled()
    })

    it('끌거나 ←로 끝에서 물러나면 다시 나타난다', () => {
      vi.useFakeTimers()
      const { settle, down, move, up } = setup()
      settle(ROW_6)
      const toEnd = () => {
        for (let i = 0; i < 6; i++) {
          fireEvent.keyDown(window, { key: 'ArrowRight' })
          settleMotion(1200)
        }
      }
      toEnd()
      expect(next()).toBeNull()
      fireEvent.keyDown(window, { key: 'ArrowLeft' })
      settleMotion(1200)
      expect(next()).toBeInTheDocument()
      toEnd()
      expect(next()).toBeNull()
      down(300, 380)
      move(500, 384)
      up(500, 384)
      settleMotion()
      expect(next()).toBeInTheDocument()
    })

    it('버튼에 포커스를 둔 채 눌러도(키보드의 Enter·Space, 누르면 포커스가 가는 브라우저) 끝까지 가서 없어진다', () => {
      vi.useFakeTimers()
      const { settle, lastScroll, container } = setup()
      settle(ROW_6)
      for (let i = 0; i < 8 && next(); i++) {
        next()!.focus()
        fireEvent.click(next()!)
        settleMotion(1200)
      }
      expect(lastScroll()).toBe(ROW_6.max)
      expect(next()).toBeNull()
      expect(Array.from(container.querySelectorAll('.fbooks3d__book')).at(-1)).toHaveFocus()
    })

    it('끝으로 가던 줄을 눌러 세우면(넘길 책이 남았다) 버튼이 다시 있다', () => {
      vi.useFakeTimers()
      const { settle, lastScroll, down, up } = setup()
      settle(ROW_6)
      for (let i = 0; i < 3; i++) {
        fireEvent.click(next()!)
        settleMotion(1200)
      }
      fireEvent.click(next()!)
      expect(next()).toBeNull()
      settleMotion(48)
      down(300, 380)
      up(300, 380)
      settleMotion()
      expect(lastScroll()).toBeLessThan(ROW_6.max)
      expect(next()).toBeInTheDocument()
    })

    it('책이 날아가는·돌아오는 전환 동안에는 없다. 창이 열려 있으면 눌러도 넘기지 않는다', () => {
      vi.useFakeTimers()
      const { settle, show, scene } = setup()
      settle(ROW_6)
      show({ flight: 'fly' })
      expect(next()).toBeNull()
      show({ flight: null })
      expect(next()).toBeInTheDocument()
      const dialog = document.createElement('dialog')
      dialog.setAttribute('open', '')
      document.body.append(dialog)
      fireEvent.click(next()!)
      settleMotion(1200)
      dialog.remove()
      expect(scene.setScroll).not.toHaveBeenCalled()
    })

    it('버튼 위에 포인터가 오면 아래 책의 반응(살짝 돌기·누를 수 있다는 표시)을 거둔다', () => {
      const { settle, scene, area, move } = setup()
      settle(ROW_6)
      scene.bookAt.mockReturnValue(3)
      move(700, 380)
      expect(area.dataset.over).toBe('book')
      fireEvent.pointerEnter(next()!)
      expect(area.dataset.over).toBe('')
      expect(scene.setHover).toHaveBeenLastCalledWith(null)
      scene.setHover.mockClear()
      fireEvent.pointerMove(next()!, { clientX: 800, clientY: 380, pointerId: 1 })
      expect(scene.setHover).not.toHaveBeenCalled()
    })

    it('탭 순서는 책들 다음이고, 포커스가 있는 채로 없어지면 포커스는 마지막 책으로 간다', () => {
      vi.useFakeTimers()
      const { settle, container } = setup()
      settle(ROW_5)
      const all = Array.from(container.querySelectorAll('button'))
      expect(all.at(-1)).toBe(next())
      next()!.focus()
      fireEvent.click(next()!)
      settleMotion(1200)
      expect(next()).toBeNull()
      expect(all.at(-2)).toHaveFocus()
    })

    it('모양: 평소에는 연한 회색, 포인터를 올리거나 포커스가 오면 먹색. 색은 토큰만 쓴다', () => {
      const css = readFileSync(resolve(process.cwd(), 'src/fields/fields.css'), 'utf8')
      const rule = (selector: string) => css.slice(css.indexOf(`${selector} {`)).split('}')[0]
      expect(rule('.fbooks3d__next')).toContain('color: var(--ink-faint)')
      expect(rule('  .fbooks3d__next:hover')).toContain('color: var(--ink)')
      expect(rule('.fbooks3d__next:focus-visible')).toContain('color: var(--ink)')
      expect(css.slice(css.indexOf('.fbooks3d__next {'), css.indexOf('.fcovers {'))).not.toMatch(/#[0-9a-f]{3,8}\b|border-radius/i)
    })
  })

  describe('왼쪽 끝의 되돌리기 버튼 `<` (2026-11-27)', () => {
    const next = () => screen.queryByRole('button', { name: '다음 책 보기' })
    const prev = () => screen.queryByRole('button', { name: '앞의 책 보기' })
    const press = (button: HTMLElement | null) => {
      fireEvent.click(button!)
      settleMotion(1200)
    }

    it('처음 자리에서는 없고, 넘긴 뒤에만 있다. 누르면 한 권씩 돌아오고 처음에 닿으면 없어진다', () => {
      vi.useFakeTimers()
      const { settle, lastScroll, onOpenBook, scene } = setup()
      scene.bookAt.mockReturnValue(0)
      settle(ROW_FIXED)
      expect(prev()).toBeNull()
      settle(ROW_6)
      expect(prev()).toBeNull()
      press(next())
      press(next())
      expect(lastScroll()).toBe(448)
      expect(prev()).toBeInTheDocument()
      press(prev())
      expect(lastScroll()).toBe(224)
      expect(prev()).toBeInTheDocument()
      press(prev())
      expect(lastScroll()).toBe(0)
      expect(prev()).toBeNull()
      expect(onOpenBook).not.toHaveBeenCalled()
    })

    it('끝에서는 `<`만 있고, 학문이 바뀌거나 책이 날아가는 동안에는 없다', () => {
      vi.useFakeTimers()
      const { settle, show } = setup()
      settle(ROW_6)
      for (let i = 0; i < 4; i++) press(next())
      expect(next()).toBeNull()
      expect(prev()).toBeInTheDocument()
      show({ flight: 'fly' })
      expect(prev()).toBeNull()
      show({ flight: null })
      expect(prev()).toBeInTheDocument()
      settle(null)
      expect(prev()).toBeNull()
    })

    it('탭 순서는 책들 앞이고, 포커스를 둔 채 눌러도 처음까지 가서 없어지며 포커스는 첫 책으로 간다', () => {
      vi.useFakeTimers()
      const { settle, lastScroll, container } = setup()
      settle(ROW_6)
      for (let i = 0; i < 4; i++) press(next())
      expect(container.querySelectorAll('button')[0]).toBe(prev())
      for (let i = 0; i < 8 && prev(); i++) {
        prev()!.focus()
        press(prev())
      }
      expect(lastScroll()).toBe(0)
      expect(prev()).toBeNull()
      expect(container.querySelector('.fbooks3d__book')).toHaveFocus()
    })

    it('처음으로 가던 줄을 눌러 세우면 다시 있다. 창이 열려 있으면 눌러도 넘기지 않는다', () => {
      vi.useFakeTimers()
      const { settle, lastScroll, down, up } = setup()
      settle(ROW_6)
      press(next())
      fireEvent.click(prev()!)
      expect(prev()).toBeNull()
      settleMotion(48)
      down(300, 380)
      up(300, 380)
      settleMotion()
      expect(lastScroll()).toBeGreaterThan(0)
      expect(prev()).toBeInTheDocument()
      const at = lastScroll()
      const dialog = document.createElement('dialog')
      dialog.setAttribute('open', '')
      document.body.append(dialog)
      press(prev())
      dialog.remove()
      expect(lastScroll()).toBe(at)
    })

    it('모양은 `>`와 같고 왼쪽 끝에 놓인다: 꺾쇠만 좌우로 뒤집는다', () => {
      const css = readFileSync(resolve(process.cwd(), 'src/fields/fields.css'), 'utf8')
      const rule = (selector: string) => css.slice(css.indexOf(`${selector} {`)).split('}')[0]
      expect(css.replace(/\r/g, '')).toContain('.fbooks3d__prev,\n.fbooks3d__next {')
      expect(rule('.fbooks3d__prev')).toContain('left: 0')
      expect(css.replace(/\r/g, '')).toContain('\n.fbooks3d__prev::before {\n  scale: -1 1;')
      expect(css).toContain('.fbooks3d__prev:hover')
      expect(css).toContain('.fbooks3d__prev:focus-visible')
    })
  })

  it('키: 다 돌기 전, 세 권 이하, 화면이 보이지 않을 때, 창이 열려 있을 때는 넘기지 않는다', () => {
    vi.useFakeTimers()
    const { settle, scene, show } = setup()
    const press = () => {
      fireEvent.keyDown(window, { key: 'ArrowRight' })
      settleMotion(800)
    }
    press()
    settle(ROW_FIXED)
    press()
    settle(ROW_6)
    show({ active: false })
    press()
    show({ active: true })
    const dialog = document.createElement('dialog')
    dialog.setAttribute('open', '')
    document.body.append(dialog)
    press()
    dialog.remove()
    expect(scene.setScroll).not.toHaveBeenCalled()
    press()
    expect(scene.setScroll).toHaveBeenCalled()
  })

  it('가로 휠(트랙패드의 좌우 쓸기)은 줄을 넘긴다. 세로 휠은 건드리지 않는다', () => {
    const { settle, area, lastScroll, scene } = setup()
    settle(ROW_6)
    expect(fireEvent.wheel(area, { deltaX: 120, deltaY: 4 })).toBe(false)
    expect(lastScroll()).toBe(120)
    fireEvent.wheel(area, { deltaX: -50 })
    expect(lastScroll()).toBe(70)
    // 끝에서는 더 가지 않는다(휠은 저항 없이 멈춘다)
    fireEvent.wheel(area, { deltaX: 5000 })
    expect(lastScroll()).toBe(ROW_6.max)
    fireEvent.wheel(area, { deltaX: -9000 })
    expect(lastScroll()).toBe(0)
    const calls = scene.setScroll.mock.calls.length
    expect(fireEvent.wheel(area, { deltaY: 120 })).toBe(true)
    expect(fireEvent.wheel(area, { deltaX: 80, deltaY: 120 })).toBe(true)
    expect(scene.setScroll).toHaveBeenCalledTimes(calls)
  })

  it('끈 뒤에 따라오는 클릭은 책을 열지 않는다. 그냥 누르면 연다', () => {
    const { scene, settle, area, down, move, up, onOpenBook } = setup()
    settle(ROW_6)
    scene.bookAt.mockReturnValue(1)
    down(500, 300)
    move(440, 300)
    up(440, 300)
    fireEvent.click(area, { clientX: 440, clientY: 300 })
    expect(onOpenBook).not.toHaveBeenCalled()
    // 문턱 아래로 흔들린 것은 클릭이다
    down(440, 300)
    move(437, 302)
    up(437, 302)
    fireEvent.click(area, { clientX: 437, clientY: 302 })
    expect(onOpenBook).toHaveBeenCalledTimes(1)
  })

  it('세 권 이하에서도 끈 뒤의 클릭은 책을 열지 않는다', () => {
    const { scene, settle, area, down, move, up, onOpenBook } = setup({ field: fields[2] })
    settle(ROW_FIXED)
    scene.bookAt.mockReturnValue(0)
    down(500, 300)
    move(400, 300)
    up(400, 300)
    fireEvent.click(area, { clientX: 400, clientY: 300 })
    expect(onOpenBook).not.toHaveBeenCalled()
  })
})

describe('FieldBooks3D: 멈춘 책을 고른다 (S14)', () => {
  const setup = (props: Partial<Parameters<typeof FieldBooks3D>[0]> = {}) => {
    const fake = fakeScene()
    const onOpenBook = vi.fn()
    const base = { field: longest, active: true, onOpenBook, createScene: fake.create }
    const view = render(<FieldBooks3D {...base} {...props} />)
    const area = view.container.querySelector<HTMLElement>('.fbooks3d')!
    const buttons = () => within(screen.getByRole('list', { name: '생명과학의 책' })).getAllByRole('button')
    const show = (next: Partial<Parameters<typeof FieldBooks3D>[0]>) => view.rerender(<FieldBooks3D {...base} {...props} {...next} />)
    return { ...view, ...fake, onOpenBook, area, buttons, show }
  }
  const books = fieldBooks(longest)

  it('책을 누르면 그 책을 알리고, 그 책의 버튼에 포커스를 둔다', () => {
    const { scene, settle, area, onOpenBook, buttons } = setup()
    settle(ROW_6)
    scene.bookAt.mockImplementation((x) => (x > 250 && x < 450 ? 1 : null))
    fireEvent.click(area, { clientX: 300, clientY: 380 })
    expect(scene.bookAt).toHaveBeenLastCalledWith(300, 380)
    expect(onOpenBook).toHaveBeenCalledTimes(1)
    expect(onOpenBook).toHaveBeenLastCalledWith(books[1], expect.any(Function))
    expect(buttons()[1]).toHaveFocus()
    // 책이 없는 자리
    fireEvent.click(area, { clientX: 600, clientY: 380 })
    expect(onOpenBook).toHaveBeenCalledTimes(1)
  })

  it('포인터가 책 위에 있으면 누를 수 있다는 표시를 한다', () => {
    const { scene, settle, area } = setup()
    settle(ROW_6)
    scene.bookAt.mockImplementation((x) => (x > 250 && x < 450 ? 1 : null))
    fireEvent.pointerMove(area, { clientX: 300, clientY: 380, pointerId: 1 })
    expect(area.dataset.over).toBe('book')
    fireEvent.pointerMove(area, { clientX: 600, clientY: 380, pointerId: 1 })
    expect(area.dataset.over).toBe('')
  })

  it('제목 띠가 가리킬 책을 부모에게 알린다(onPoint): 포인터를 올린 책, 그리고 줄을 넘기면 맨 앞에 보이는 책 (2026-12-08 2차)', () => {
    const onPoint = vi.fn()
    const { scene, settle, area } = setup({ onPoint })
    settle(ROW_6)
    scene.bookAt.mockImplementation((x) => (x > 250 && x < 450 ? 1 : null))
    fireEvent.pointerMove(area, { clientX: 300, clientY: 380, pointerId: 1, pointerType: 'mouse' })
    expect(onPoint).toHaveBeenLastCalledWith({ lead: 0, hover: 1 })
    fireEvent.pointerMove(area, { clientX: 600, clientY: 380, pointerId: 1, pointerType: 'mouse' })
    expect(onPoint).toHaveBeenLastCalledWith({ lead: 0, hover: null })
    // 한 권 넘기면 맨 앞에 보이는 책이 둘째 책이다
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(onPoint).toHaveBeenLastCalledWith({ lead: 1, hover: null })
    const calls = onPoint.mock.calls.length
    fireEvent.pointerMove(area, { clientX: 600, clientY: 381, pointerId: 1, pointerType: 'mouse' })
    expect(onPoint).toHaveBeenCalledTimes(calls) // 바뀌지 않았으면 다시 알리지 않는다
  })

  it('마우스 포인터를 올린 책을 장면에 알린다(그 책이 살짝 돈다). 책 밖으로 나가면 거둔다', () => {
    const { scene, settle, area } = setup()
    settle(ROW_6)
    scene.bookAt.mockImplementation((x) => (x > 250 && x < 450 ? 1 : null))
    fireEvent.pointerMove(area, { clientX: 300, clientY: 380, pointerId: 1, pointerType: 'mouse' })
    expect(scene.setHover).toHaveBeenLastCalledWith(1)
    fireEvent.pointerMove(area, { clientX: 600, clientY: 380, pointerId: 1, pointerType: 'mouse' })
    expect(scene.setHover).toHaveBeenLastCalledWith(null)
    fireEvent.pointerMove(area, { clientX: 300, clientY: 380, pointerId: 1, pointerType: 'mouse' })
    expect(scene.setHover).toHaveBeenLastCalledWith(1)
    fireEvent.pointerLeave(area, { pointerId: 1, pointerType: 'mouse' })
    expect(scene.setHover).toHaveBeenLastCalledWith(null)
  })

  it('마우스 포인터가 책 위에서 멈추면 서가와 같은 "자세히 보기"가 나온다. 책 밖·끌기·나감·누름에서 거둔다 (2026-12-09)', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { scene, settle, area } = setup()
    settle(ROW_6)
    scene.bookAt.mockImplementation((x) => (x > 250 && x < 450 ? 1 : null))
    const hint = () => document.querySelector('.phint')
    const at = (x: number) => ({ clientX: x, clientY: 380, pointerId: 1, pointerType: 'mouse', button: 0 })
    fireEvent.pointerMove(area, at(300))
    act(() => vi.advanceTimersByTime(POINTER_HINT.stillMs))
    expect(hint()?.textContent).toBe(SHELF_HINT)
    // 책 밖
    fireEvent.pointerMove(area, at(600))
    expect(hint()).toBeNull()
    act(() => vi.advanceTimersByTime(POINTER_HINT.stillMs))
    expect(hint()).toBeNull()
    // 다시 책 위 → 나감
    fireEvent.pointerMove(area, at(300))
    act(() => vi.advanceTimersByTime(POINTER_HINT.stillMs))
    expect(hint()).not.toBeNull()
    fireEvent.pointerLeave(area, at(300))
    expect(hint()).toBeNull()
    // 다시 책 위 → 잡으면(누르거나 끌기 시작) 거둔다
    fireEvent.pointerMove(area, at(300))
    act(() => vi.advanceTimersByTime(POINTER_HINT.stillMs))
    fireEvent.pointerDown(area, at(300))
    expect(hint()).toBeNull()
    // 터치는 나오지 않는다
    fireEvent.pointerUp(area, at(300))
    fireEvent.pointerMove(area, { ...at(320), pointerType: 'touch' })
    act(() => vi.advanceTimersByTime(POINTER_HINT.stillMs))
    expect(hint()).toBeNull()
  })

  it('책이 날아가기 시작하면 포인터를 올렸던 책을 잊는다: 돌아온 뒤 제목 띠는 메인 자리의 책을 먹색으로 (2026-12-09)', () => {
    const onPoint = vi.fn()
    const { scene, settle, area, show } = setup({ onPoint })
    settle(ROW_6)
    scene.bookAt.mockImplementation(() => 1)
    fireEvent.pointerMove(area, { clientX: 300, clientY: 380, pointerId: 1, pointerType: 'mouse' })
    expect(onPoint).toHaveBeenLastCalledWith({ lead: 0, hover: 1 })
    show({ flight: 'fly' })
    expect(onPoint).toHaveBeenLastCalledWith({ lead: 0, hover: null })
  })

  it('포인터 반응은 마우스에서만: 터치와 펜으로는 책이 돌지 않는다', () => {
    const { scene, settle, area } = setup()
    settle(ROW_6)
    scene.bookAt.mockImplementation(() => 1)
    fireEvent.pointerMove(area, { clientX: 300, clientY: 380, pointerId: 1, pointerType: 'touch' })
    fireEvent.pointerMove(area, { clientX: 310, clientY: 380, pointerId: 2, pointerType: 'pen' })
    expect(scene.setHover.mock.calls.filter(([i]) => i !== null)).toEqual([])
  })

  it('끄는 동안에는 포인터 반응을 거둔다. 손을 뗀 뒤 다시 움직이면 돌아온다', () => {
    const { scene, settle, area } = setup()
    settle(ROW_6)
    scene.bookAt.mockImplementation(() => 1)
    const at = (x: number) => ({ clientX: x, clientY: 300, pointerId: 1, pointerType: 'mouse', button: 0 })
    fireEvent.pointerMove(area, at(500))
    expect(scene.setHover).toHaveBeenLastCalledWith(1)
    fireEvent.pointerDown(area, at(500))
    fireEvent.pointerMove(area, at(440))
    expect(area).toHaveAttribute('data-dragging')
    expect(scene.setHover).toHaveBeenLastCalledWith(null)
    fireEvent.pointerMove(area, at(400))
    expect(scene.setHover).toHaveBeenLastCalledWith(null)
    fireEvent.pointerUp(area, at(400))
    fireEvent.pointerMove(area, at(401))
    expect(scene.setHover).toHaveBeenLastCalledWith(1)
  })

  it('세 권 이하의 고정된 줄에서도 끄는 동안에는 포인터 반응을 거둔다', () => {
    const { scene, settle, area } = setup({ field: psychology })
    settle(ROW_FIXED)
    scene.bookAt.mockImplementation(() => 0)
    const at = (x: number) => ({ clientX: x, clientY: 300, pointerId: 1, pointerType: 'mouse', button: 0 })
    fireEvent.pointerMove(area, at(300))
    expect(scene.setHover).toHaveBeenLastCalledWith(0)
    fireEvent.pointerDown(area, at(300))
    fireEvent.pointerMove(area, at(240))
    expect(scene.setHover).toHaveBeenLastCalledWith(null)
  })

  it('책이 다 돌기 전(도는 동안)에는 포인터를 올려도 알리지 않는다', () => {
    const { scene, area } = setup()
    scene.bookAt.mockImplementation(() => 1)
    fireEvent.pointerMove(area, { clientX: 300, clientY: 380, pointerId: 1, pointerType: 'mouse' })
    expect(scene.setHover.mock.calls.filter(([i]) => i !== null)).toEqual([])
  })

  it('키보드: 책의 버튼에서 Enter·Space로 그 책을 연다', async () => {
    const user = userEvent.setup()
    const { settle, onOpenBook, buttons } = setup()
    settle(ROW_6)
    buttons()[2].focus()
    await user.keyboard('{Enter}')
    expect(onOpenBook).toHaveBeenLastCalledWith(books[2], expect.any(Function))
    buttons()[0].focus()
    await user.keyboard(' ')
    expect(onOpenBook).toHaveBeenLastCalledWith(books[0], expect.any(Function))
    expect(onOpenBook).toHaveBeenCalledTimes(2)
  })

  it('버튼은 멈춘 책의 자리에 놓인다(포커스 링이 책을 두른다). 줄을 넘기면 따라간다', () => {
    const { settle, area, buttons } = setup()
    // 다 돌기 전에는 자리를 모른다
    buttons().forEach((b) => expect(b).not.toHaveAttribute('data-placed'))
    settle(ROW_6)
    buttons().forEach((b, i) => {
      expect(b).toHaveAttribute('data-placed')
      expect(b.style.left).toBe(`${boxLeft(i)}px`)
      expect(b.style.top).toBe(`${BOX.top}px`)
      expect(b.style.width).toBe(`${BOX.width}px`)
      expect(b.style.height).toBe(`${BOX.height}px`)
    })
    fireEvent.pointerDown(area, { clientX: 500, clientY: 300, button: 0, pointerId: 1 })
    fireEvent.pointerMove(area, { clientX: 400, clientY: 300, pointerId: 1 })
    buttons().forEach((b, i) => expect(b.style.left).toBe(`${boxLeft(i, 100)}px`))
    // 다시 움직이면(학문이 바뀌는 중) 자리를 지운다
    settle(null)
    buttons().forEach((b) => expect(b).not.toHaveAttribute('data-placed'))
  })

  it('화면 밖(스크롤로 가려진) 책에 포커스가 가면 줄이 그 책이 보이게 넘어간다', () => {
    vi.useFakeTimers()
    const { settle, buttons, lastScroll, scene } = setup()
    settle(ROW_6)
    act(() => buttons()[1].focus()) // 보이는 책: 그대로
    act(() => void vi.advanceTimersByTime(1200))
    expect(scene.setScroll).not.toHaveBeenCalled()
    act(() => buttons()[5].focus())
    act(() => void vi.advanceTimersByTime(1500))
    expect(lastScroll()).toBeCloseTo(boxLeft(5) + BOX.width + FIELDS_SCROLL.revealMarginPx - WIDTH, 6)
    act(() => buttons()[0].focus())
    act(() => void vi.advanceTimersByTime(1500))
    // 첫 책은 왼쪽 끝이 여백만큼 안으로 들어온 자리(더 되돌릴 수 있어도 필요한 만큼만 넘긴다)
    expect(lastScroll()).toBeCloseTo(boxLeft(0) - FIELDS_SCROLL.revealMarginPx, 6)
  })
})

describe('FieldBooks3D: 누른 책이 책 페이지의 자리로 날아간다', () => {
  const books = fieldBooks(longest)
  const PLAN = { page: { width: 1440, height: 900, centreY: 474, bookHeight: 594 }, veil: '#0487a9' }
  const setup = (props: Partial<Parameters<typeof FieldBooks3D>[0]> = {}, canFly: boolean | null = true) => {
    const fake = fakeScene()
    const flyOut = vi.fn<NonNullable<FieldsSceneHandle['flyOut']>>(() => canFly === true)
    const scene: FieldsSceneHandle = canFly === null ? fake.scene : { ...fake.scene, flyOut }
    const create = vi.fn<FieldsSceneFactory>((options) => {
      fake.create(options)
      return scene
    })
    const onOpenBook = vi.fn<NonNullable<Parameters<typeof FieldBooks3D>[0]['onOpenBook']>>()
    const base = { field: longest, active: true, onOpenBook, createScene: create }
    const view = render(<FieldBooks3D {...base} {...props} />)
    const show = (next: Partial<Parameters<typeof FieldBooks3D>[0]>) => view.rerender(<FieldBooks3D {...base} {...props} {...next} />)
    const area = view.container.querySelector<HTMLElement>('.fbooks3d')!
    const host = view.container.querySelector<HTMLElement>('.fbooks3d__canvas')!
    const buttons = () => within(screen.getByRole('list', { name: '생명과학의 책' })).getAllByRole('button')
    return { ...view, ...fake, flyOut, onOpenBook, area, host, buttons, show }
  }

  it('책을 고르면 부모에게 그 책과 "날려 보내기"를 넘긴다. 부모가 부르면 장면이 그 책을 날린다', () => {
    const { settle, scene, area, onOpenBook, flyOut } = setup()
    settle(ROW_6)
    scene.bookAt.mockReturnValue(2)
    fireEvent.click(area, { clientX: 300, clientY: 380 })
    expect(onOpenBook).toHaveBeenLastCalledWith(books[2], expect.any(Function))
    // 부르기 전에는 날아가지 않는다(부모가 책 페이지를 열 수 있을 때만 부른다)
    expect(flyOut).not.toHaveBeenCalled()
    const landed = vi.fn()
    const fly = onOpenBook.mock.calls[0][1]
    expect(fly(PLAN, landed)).toBe(true)
    expect(flyOut).toHaveBeenCalledWith(2, PLAN, landed)
  })

  it('장면이 날릴 수 없으면(책이 다 돌기 전 등) false를 돌려준다. 날아가기를 모르는 장면도 마찬가지다', () => {
    const refused = setup({}, false)
    refused.settle(ROW_6)
    refused.scene.bookAt.mockReturnValue(1)
    fireEvent.click(refused.area, { clientX: 300, clientY: 380 })
    expect(refused.onOpenBook.mock.calls[0][1](PLAN, () => {})).toBe(false)
    refused.unmount()

    const old = setup({}, null)
    old.settle(ROW_6)
    old.scene.bookAt.mockReturnValue(1)
    fireEvent.click(old.area, { clientX: 300, clientY: 380 })
    expect(old.onOpenBook.mock.calls[0][1](PLAN, () => {})).toBe(false)
  })

  it('키보드(Enter)로 골라도 같은 "날려 보내기"가 넘어간다', async () => {
    const user = userEvent.setup()
    const { settle, onOpenBook, buttons, flyOut } = setup()
    settle(ROW_6)
    buttons()[3].focus()
    await user.keyboard('{Enter}')
    expect(onOpenBook).toHaveBeenLastCalledWith(books[3], expect.any(Function))
    onOpenBook.mock.calls[0][1](PLAN, () => {})
    expect(flyOut).toHaveBeenCalledWith(3, PLAN, expect.any(Function))
  })

  it('날아가기 시작하면 흐르던 줄은 그 자리에서 멈춘다', () => {
    vi.useFakeTimers()
    const { settle, scene, area, onOpenBook, buttons } = setup()
    settle(ROW_6)
    act(() => buttons()[5].focus()) // 줄이 그 책 쪽으로 흐르기 시작한다
    act(() => void vi.advanceTimersByTime(60))
    scene.bookAt.mockReturnValue(1)
    fireEvent.click(area, { clientX: 300, clientY: 380 })
    onOpenBook.mock.calls[0][1](PLAN, () => {})
    const calls = scene.setScroll.mock.calls.length
    act(() => void vi.advanceTimersByTime(1500))
    expect(scene.setScroll.mock.calls.length).toBe(calls)
  })

  it('캔버스의 자리: 화면을 찾지 못하면 책 자리와 같다. 그 값을 장면과 CSS에 넘긴다', () => {
    const { scene, host } = setup()
    expect(scene.setStage.mock.calls.at(-1)![0].canvas).toEqual({ width: WIDTH, height: HEIGHT, left: 0, top: 0 })
    expect(host.style.getPropertyValue('--stage-left')).toBe('0px')
    expect(host.style.getPropertyValue('--stage-top')).toBe('0px')
    expect(host.style.getPropertyValue('--canvas-w')).toBe(`${WIDTH}px`)
    expect(host.style.getPropertyValue('--canvas-h')).toBe(`${HEIGHT}px`)
  })

  it('캔버스는 화면(.screen) 전체를 덮는다: 책 자리가 그 안에서 놓인 자리를 재서 넘긴다', () => {
    const rect = (left: number, top: number) => ({ left, top, right: left, bottom: top, width: 0, height: 0, x: left, y: top, toJSON: () => ({}) })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('fbooks3d') ? rect(420, 1890) : this.classList.contains('screen') ? rect(0, 1800) : rect(0, 0)
    })
    const fake = fakeScene()
    const view = render(
      <div className="screen">
        <FieldBooks3D field={longest} active createScene={fake.create} />
      </div>,
    )
    expect(fake.scene.setStage.mock.calls.at(-1)![0]).toEqual({
      width: WIDTH,
      height: HEIGHT,
      pixelRatio: 1,
      canvas: { width: WIDTH, height: HEIGHT, left: 420, top: 90 },
    })
    const host = view.container.querySelector<HTMLElement>('.fbooks3d__canvas')!
    expect(host.style.getPropertyValue('--stage-left')).toBe('420px')
    expect(host.style.getPropertyValue('--stage-top')).toBe('90px')
  })

  it('전환의 단계를 캔버스에 적는다(fly → handoff → 없음)', () => {
    const { host, show } = setup()
    expect(host).not.toHaveAttribute('data-flight')
    show({ flight: 'fly' })
    expect(host).toHaveAttribute('data-flight', 'fly')
    show({ flight: 'handoff' })
    expect(host).toHaveAttribute('data-flight', 'handoff')
    show({ flight: null })
    expect(host).not.toHaveAttribute('data-flight')
  })

  it('전환이 끝났는데 화면이 그대로 보이면(전환 중에 책 페이지가 닫혔다) 책들이 처음부터 다시 등장한다', () => {
    const { scene, show } = setup()
    show({ flight: 'fly' })
    scene.setActive.mockClear()
    show({ flight: null })
    expect(scene.setActive.mock.calls.map((c) => c[0])).toEqual([false, true])
  })

  it('전환이 끝나며 화면도 떠났으면 그냥 멈춘다(다시 등장시키지 않는다)', () => {
    const { scene, show } = setup()
    show({ flight: 'handoff' })
    scene.setActive.mockClear()
    show({ flight: null, active: false })
    expect(scene.setActive.mock.calls.map((c) => c[0])).toEqual([false])
  })

  it('줄이 다 섰을 때 포커스가 가려진 책에 있으면 그 책이 보이게 넘긴다', () => {
    vi.useFakeTimers()
    const { settle, buttons, lastScroll, scene } = setup()
    // 줄이 서기 전에 포커스가 먼저 온다(자리를 모른다: 넘기지 않는다)
    act(() => buttons()[5].focus())
    act(() => void vi.advanceTimersByTime(500))
    expect(scene.setScroll).not.toHaveBeenCalled()
    settle(ROW_6)
    act(() => void vi.advanceTimersByTime(1500))
    expect(lastScroll()).toBeCloseTo(boxLeft(5) + BOX.width + FIELDS_SCROLL.revealMarginPx - WIDTH, 6)
  })

  it('줄이 섰을 때 포커스가 보이는 책이나 다른 곳에 있으면 줄을 넘기지 않는다', () => {
    vi.useFakeTimers()
    const { settle, buttons, scene } = setup()
    act(() => buttons()[1].focus())
    settle(ROW_6)
    act(() => void vi.advanceTimersByTime(1500))
    expect(scene.setScroll).not.toHaveBeenCalled()
    act(() => buttons()[1].blur())
    settle(null)
    settle(ROW_6)
    act(() => void vi.advanceTimersByTime(1500))
    expect(scene.setScroll).not.toHaveBeenCalled()
  })
})

describe('FieldBooks3D: 책 페이지를 닫으면 그 책이 날아서 제자리로 돌아온다', () => {
  const environment = fields[8]
  const PLAN = { page: { width: 1440, height: 900, centreY: 474, bookHeight: 594 }, veil: '#123456', turn: { yaw: 2, pitch: -1 }, waitMs: 0 }

  /** 돌아오기를 아는 가짜 장면 */
  const returningScene = (canReturn = true) => {
    const base = fakeScene()
    const flyIn = vi.fn<NonNullable<FieldsSceneHandle['flyIn']>>(() => canReturn)
    const scene: FieldsSceneHandle & typeof base.scene = { ...base.scene, flyIn }
    const create = vi.fn<FieldsSceneFactory>((options) => {
      base.create(options)
      return scene
    })
    return { ...base, scene, create, flyIn }
  }
  const setup = (fake: ReturnType<typeof fakeScene> = returningScene(), props: Partial<Parameters<typeof FieldBooks3D>[0]> = {}) => {
    const returner: { current: FlyReturner | null } = { current: null }
    const base = { field: philosophy, active: true, createScene: fake.create, returner }
    const view = render(<FieldBooks3D {...base} {...props} />)
    const show = (next: Partial<Parameters<typeof FieldBooks3D>[0]>) => view.rerender(<FieldBooks3D {...base} {...props} {...next} />)
    const host = view.container.querySelector<HTMLElement>('.fbooks3d__canvas')!
    const area = view.container.querySelector<HTMLElement>('.fbooks3d')!
    return { ...view, fake, returner, show, host, area }
  }

  it('부모에게 "돌아오게 하기"를 내준다: 부르면 장면이 그 책의 학문을 세우고 그 책을 날려 보낸다', () => {
    const fake = returningScene()
    const { returner } = setup(fake)
    const onStep = vi.fn()
    // 39권은 환경의 마지막 책이다(지금 가리키는 학문과 달라도 된다: 장면이 그 학문으로 바로 선다)
    expect(returner.current?.(39, PLAN, onStep)).toBe(true)
    expect(fake.flyIn).toHaveBeenCalledTimes(1)
    const [field, index, plan, step] = fake.flyIn.mock.calls[0]
    expect(field.key).toBe('환경')
    expect(field.books).toEqual(fieldBooks(environment))
    expect(index).toBe(fieldBooks(environment).length - 1)
    expect(plan).toEqual(PLAN)
    // 장면이 알리는 단계는 부모에게 그대로 간다
    step('depart')
    step('landed')
    expect(onStep.mock.calls.map((c) => c[0])).toEqual(['depart', 'landed'])
  })

  it('장면이 거절하거나 돌아오기를 모르면 false를 돌려준다(부모가 예전 방식으로 물러난다)', () => {
    expect(setup(returningScene(false)).returner.current?.(39, PLAN, () => {})).toBe(false)
    expect(setup(fakeScene()).returner.current?.(39, PLAN, () => {})).toBe(false)
  })

  it('떠날 때는 "돌아오게 하기"를 거둔다', () => {
    const { returner, unmount } = setup()
    expect(returner.current).not.toBeNull()
    unmount()
    expect(returner.current).toBeNull()
  })

  it('전환의 단계를 캔버스에 적는다(settle → depart → return → 없음)', () => {
    const { host, show } = setup()
    for (const phase of ['settle', 'depart', 'return'] as const) {
      show({ flight: phase })
      expect(host).toHaveAttribute('data-flight', phase)
    }
    show({ flight: null })
    expect(host).not.toHaveAttribute('data-flight')
  })

  it('돌아오는 전환이 끝나도 책들이 서랍에서 다시 나오지 않는다(이미 제자리에 서 있다)', () => {
    const { fake, show } = setup()
    show({ flight: 'depart' })
    show({ flight: 'return' })
    fake.scene.setActive.mockClear()
    show({ flight: null })
    expect(fake.scene.setActive).not.toHaveBeenCalled()
  })

  it('책이 놓였다는 알림 없이 전환이 끝나면(장면이 그려지지 않았다) 날던 책을 거두고 처음부터 다시 등장시킨다', () => {
    const fake = returningScene()
    const { returner, show } = setup(fake)
    const done = () => {
      show({ flight: 'depart' })
      show({ flight: 'return' })
      fake.scene.setActive.mockClear()
      show({ flight: null })
      return fake.scene.setActive.mock.calls.map((c) => c[0])
    }
    returner.current?.(39, PLAN, () => {})
    expect(done()).toEqual([false, true])
    // 놓였다고 알렸으면 그대로 둔다
    returner.current?.(39, PLAN, () => {})
    fake.flyIn.mock.calls.at(-1)![3]('landed')
    expect(done()).toEqual([])
  })

  it('돌아온 줄이 넘겨진 채로 서 있으면(가려진 자리의 책) 그 자리에서 이어서 넘긴다', () => {
    const { fake, show, area } = setup(returningScene(), { field: longest })
    show({ flight: 'return' })
    fake.settle(null)
    // 장면이 줄을 그 책이 보이게 넘겨 세웠다고 알린다
    fake.settle({ ...ROW_6, scroll: 672 })
    expect(fake.scene.setScroll).not.toHaveBeenCalled()
    fireEvent.wheel(area, { deltaX: 20, deltaY: 0 })
    expect(fake.lastScroll()).toBe(692)
  })
})

describe('Fields: 책 자리를 무엇으로 그릴지', () => {
  const covers = () => document.querySelector('.fcovers')

  it('3D 책이면 책 아래(하단 줄 가운데)에 서가와 같은 권수 다이얼이 있다: 그 학문의 책마다 선, 누르면 그 책이 빨간 선으로 온다 (2026-12-08 5차)', async () => {
    const { scene, create, settle, lastScroll } = fakeScene()
    const props = { onFieldChange: () => {}, renderer: 'webgl' as const, active: true, createBooksScene: create }
    render(<Fields currentField={4} {...props} />)
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1), { timeout: 5000 })
    const dial = screen.getByRole('navigation', { name: '권 이동' })
    expect(dial.closest('.fields__foot')).not.toBeNull()
    expect(dial).toHaveClass('dial', 'fields__dial')
    const books = fieldBooks(fields[4])
    const ticks = within(dial).getAllByRole('button')
    expect(ticks).toHaveLength(books.length)
    expect(ticks[0]).toHaveAttribute('aria-current', 'true')
    settle(ROW_6)
    fireEvent.click(ticks[3])
    await waitFor(() => expect(lastScroll()).toBe(ROW_6.stops[3]), { timeout: 3000 })
    await waitFor(() => expect(within(dial).getAllByRole('button')[3]).toHaveAttribute('aria-current', 'true'))
    expect(scene.setScroll).toHaveBeenCalled()
  })

  it('위의 제목을 누르면 그 책이 빨간 선으로 오고(제목도 따라간다), 먹색 제목의 책을 App에 알린다: 바탕색 (2026-12-08 7차)', async () => {
    const { create, settle, lastScroll } = fakeScene()
    const onLead = vi.fn()
    render(<Fields currentField={4} onFieldChange={() => {}} renderer="webgl" active createBooksScene={create} onLead={onLead} />)
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1), { timeout: 5000 })
    const books = fieldBooks(fields[4])
    await waitFor(() => expect(onLead).toHaveBeenLastCalledWith(books[0].no))
    settle(ROW_6)
    const titles = document.querySelectorAll<HTMLElement>('.ftitles__item')
    expect(titles[2]).toHaveAttribute('data-go')
    fireEvent.click(titles[2])
    await waitFor(() => expect(lastScroll()).toBe(ROW_6.stops[2]), { timeout: 3000 })
    await waitFor(() => expect(onLead).toHaveBeenLastCalledWith(books[2].no))
  })

  it('평면 표지에서는 제목이 눌리지 않고 먹색 제목의 책도 없다(바탕색 없음)', () => {
    const onLead = vi.fn()
    render(<Fields currentField={0} onFieldChange={() => {}} onLead={onLead} />)
    expect(document.querySelector('.ftitles__item')).not.toHaveAttribute('data-go')
    expect(onLead).not.toHaveBeenCalledWith(expect.any(Number))
  })

  it('평면 표지에는 권수 다이얼이 없다', () => {
    render(<Fields currentField={0} onFieldChange={() => {}} />)
    expect(screen.queryByRole('navigation', { name: '권 이동' })).toBeNull()
  })

  it('WebGL을 쓰지 않으면(기본) 표지 그림을 나란히 보인다', () => {
    const { create } = fakeScene()
    render(<Fields currentField={0} onFieldChange={() => {}} createBooksScene={create} />)
    expect(covers()).not.toBeNull()
    expect(document.querySelector('.fields canvas')).toBeNull()
    expect(create).not.toHaveBeenCalled()
  })

  it('WebGL이면 3D 책을 받아 와 그리고, 책마다 버튼이 있다. 책을 누르면 책 페이지를 열라고 알린다', async () => {
    const { scene, create, settle } = fakeScene()
    const onOpenBook = vi.fn()
    const props = { onFieldChange: () => {}, renderer: 'webgl' as const, active: true, createBooksScene: create, onOpenBook }
    const view = render(<Fields currentField={0} {...props} />)
    // 받는 동안: 표지를 잠깐 보였다가 바꾸지 않는다
    expect(covers()).toBeNull()
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1), { timeout: 5000 })
    expect(document.querySelector('.fields canvas')).not.toBeNull()
    expect(covers()).toBeNull()
    expect(within(screen.getByRole('list', { name: '철학의 책' })).getAllByRole('button')).toHaveLength(fieldBooks(fields[0]).length)

    view.rerender(<Fields currentField={4} {...props} />)
    expect(scene.setField.mock.calls.at(-1)![0].key).toBe('생명과학')
    const count = fieldBooks(fields[4]).length
    const buttons = within(screen.getByRole('list', { name: '생명과학의 책' })).getAllByRole('button')
    expect(buttons).toHaveLength(count)

    // Tab 순서: 다이얼의 지금 학문 → 그 학문의 책들 → 왼쪽 아래의 `서가로 보기`(2026-12-08) → 책 아래 권수 다이얼의 지금 책(5차)
    const tabbable = Array.from(document.querySelectorAll<HTMLElement>('.fields button')).filter((b) => b.tabIndex === 0)
    expect(tabbable[0]).toHaveAccessibleName('생명과학, 6권')
    expect(tabbable.slice(1, 1 + count)).toEqual(buttons)
    expect(tabbable[1 + count]).toHaveAccessibleName('서가로 보기')
    const first = fieldBooks(fields[4])[0]
    expect(tabbable[2 + count]).toHaveAccessibleName(`${first.no}권 ${first.title}`)
    expect(tabbable).toHaveLength(3 + count)

    settle(ROW_6)
    scene.bookAt.mockReturnValue(3)
    fireEvent.click(document.querySelector('.fbooks3d')!, { clientX: 300, clientY: 300 })
    expect(onOpenBook).toHaveBeenLastCalledWith(fieldBooks(fields[4])[3].no, expect.any(Function))
  })

  it('장면을 만들지 못하면 표지 그림으로 물러난다', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    const create = vi.fn<FieldsSceneFactory>(() => {
      throw new Error('no webgl')
    })
    render(<Fields currentField={0} onFieldChange={() => {}} renderer="webgl" active createBooksScene={create} />)
    await waitFor(() => expect(covers()).not.toBeNull(), { timeout: 5000 })
    expect(document.querySelector('.fields canvas')).toBeNull()
    expect(within(screen.getByRole('list', { name: '철학의 책' })).getAllByRole('button')).toHaveLength(fieldBooks(fields[0]).length)
  })
})
