import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { books } from '../src/data/books'
import { Shelf3D } from '../src/shelf3d/Shelf3D'
import type { SceneFactory, SceneJukebox, ShelfSceneHandle } from '../src/shelf3d/sceneTypes'

/**
 * 주크박스의 뽑힌 책 ↔ 책 페이지(2026-12-07 3차): `Shelf3D`가 장면에 넘기는 값과 그 순서. 3D의 그림은 여기서 볼 수 없다
 */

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
    setJukebox: vi.fn(),
  } satisfies ShelfSceneHandle
  return { scene, create: vi.fn<SceneFactory>(() => scene) }
}

const JUKEBOX: SceneJukebox = {
  index: 14,
  slotX: 1180,
  spinMs: 1220,
  lifted: true,
  cover: { left: 980, top: 130, width: 400, height: 580 },
  liftMs: 1100,
  pullMs: 500,
  dropMs: 800,
  sinkMs: 400,
}

beforeEach(() => {
  vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1440)
  vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(820)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(ROW)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1440)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 0, top: 0, right: 1440, bottom: ROW, width: 1440, height: ROW, x: 0, y: 0, toJSON: () => ({}),
  })
})
afterEach(() => vi.restoreAllMocks())

type Props = Partial<Parameters<typeof Shelf3D>[0]>
const setup = (props: Props = {}) => {
  const { scene, create } = fakeScene()
  const host = document.createElement('div')
  document.body.append(host)
  const node = (more: Props = {}) => <Shelf3D books={books} currentIndex={14} lineup closed createScene={create} canvasHost={host} {...props} {...more} />
  const view = render(node())
  const lastStage = () => scene.setStage.mock.calls.at(-1)![0]
  const lastPage = () => scene.setPage.mock.calls.at(-1)![0]
  return { scene, host, lastStage, lastPage, rerender: (more: Props) => view.rerender(node(more)) }
}
const order = (fn: { mock: { invocationCallOrder: number[] } }) => fn.mock.invocationCallOrder.at(-1)!

describe('Shelf3D: 넓힌 양을 장면에 알린다', () => {
  it('넓히지 않았으면 0, 넓혔으면 캔버스에 넣은 값과 같은 정수 px', () => {
    const { lastStage, host, rerender } = setup()
    expect(lastStage().raise).toBe(0)
    rerender({ raise: 651.6 })
    expect(lastStage().raise).toBe(652)
    expect(host.style.getPropertyValue('--canvas-raise')).toBe('652px')
    expect(lastStage().height).toBe(ROW + 652)
  })

  it('거두는 그리기에서 한 번, 넓힌 양 0으로 알린다', () => {
    const { scene, lastStage, rerender } = setup({ raise: 652, jukebox: JUKEBOX })
    scene.setStage.mockClear()
    rerender({ raise: 0, jukebox: null, lineup: false, closed: false, page: { open: true, side: 'front' } })
    expect(scene.setStage).toHaveBeenCalledTimes(1)
    expect(lastStage()).toMatchObject({ raise: 0, height: ROW })
  })
})

describe('Shelf3D: 책 페이지가 주크박스의 뽑힌 책과 오가는 것인지 장면에 알린다', () => {
  it('평소의 책 페이지에는 표시가 없다', () => {
    const { lastPage, rerender } = setup({ lineup: false, closed: false })
    expect(lastPage().jukebox).toBeFalsy()
    rerender({ page: { open: true, side: 'front' } })
    expect(lastPage()).toMatchObject({ open: true })
    expect(lastPage().jukebox).toBeFalsy()
  })

  it('뽑힌 책이 날아간다: 열림과 함께 표시를 넘긴다. 주크박스의 값은 그대로라 다시 넘기지 않는다(책을 줄로 돌려보내지 않는다)', () => {
    const { scene, lastPage, rerender } = setup({ raise: 652, jukebox: JUKEBOX })
    const jukeCalls = scene.setJukebox.mock.calls.length
    rerender({ raise: 652, jukebox: JUKEBOX, lineup: false, closed: false, page: { open: true, side: 'front', jukebox: true } })
    expect(lastPage()).toMatchObject({ open: true, jukebox: true })
    expect(scene.setJukebox.mock.calls).toHaveLength(jukeCalls)
    // 줄을 푸는 상태가 먼저 가고 그 뒤에 책 페이지가 열린다(장면은 열릴 때 지난 프레임의 자세에서 출발한다)
    expect(order(scene.setState)).toBeLessThan(order(scene.setPage))
  })

  it('돌아온다: 넓힌 캔버스 → 주크박스(뽑힌 책) → 책 페이지 닫힘의 순서로 알린다', () => {
    const { scene, lastPage, lastStage, rerender } = setup({ lineup: true, closed: true, page: { open: true, side: 'front' } })
    rerender({ raise: 652, jukebox: JUKEBOX, page: { open: false, side: 'front', jukebox: true } })
    expect(lastStage().raise).toBe(652)
    expect(scene.setJukebox.mock.calls.at(-1)![0]).toMatchObject({ index: 14, lifted: true })
    expect(lastPage()).toMatchObject({ open: false, jukebox: true })
    expect(order(scene.setStage)).toBeLessThan(order(scene.setJukebox))
    expect(order(scene.setJukebox)).toBeLessThan(order(scene.setPage))
  })

  it('표시만 바뀌어도(전환이 끝났다) 열림은 그대로 넘긴다', () => {
    const { lastPage, rerender } = setup({ lineup: false, closed: false, page: { open: true, side: 'front', jukebox: true } })
    rerender({ lineup: false, closed: false, page: { open: true, side: 'front' } })
    expect(lastPage()).toMatchObject({ open: true })
    expect(lastPage().jukebox).toBeFalsy()
  })
})
