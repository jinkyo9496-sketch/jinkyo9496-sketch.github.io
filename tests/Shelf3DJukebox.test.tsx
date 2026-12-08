import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { books } from '../src/data/books'
import { Shelf3D } from '../src/shelf3d/Shelf3D'
import type { SceneFactory, SceneJukebox, ShelfSceneHandle } from '../src/shelf3d/sceneTypes'

/** 웰컴의 주크박스(슬라이스 3·4): `Shelf3D`가 장면에 넘기는 값. 3D의 그림은 여기서 볼 수 없다: 넘기는 값까지를 본다 */

const ROW = 630

const fakeScene = (withJukebox = true) => {
  const scene = {
    setStage: vi.fn(),
    setState: vi.fn(),
    setPointer: vi.fn(),
    setPage: vi.fn(),
    setPagePointer: vi.fn(),
    setActive: vi.fn(),
    restore: vi.fn(),
    dispose: vi.fn(),
    ...(withJukebox && { setJukebox: vi.fn() }),
  } satisfies ShelfSceneHandle
  const create = vi.fn<SceneFactory>(() => scene)
  return { scene, create }
}

const JUKEBOX: SceneJukebox = {
  index: 14,
  slotX: 1180,
  spinMs: 1220,
  lifted: false,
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

const setup = (props: Partial<Parameters<typeof Shelf3D>[0]> = {}, withJukebox = true) => {
  const { scene, create } = fakeScene(withJukebox)
  const host = document.createElement('div')
  document.body.append(host)
  const node = (more: Partial<Parameters<typeof Shelf3D>[0]> = {}) => (
    <Shelf3D books={books} currentIndex={0} lineup closed createScene={create} canvasHost={host} {...props} {...more} />
  )
  const view = render(node())
  const lastStage = () => scene.setStage.mock.calls.at(-1)![0]
  return { scene, host, lastStage, rerender: (more: Partial<Parameters<typeof Shelf3D>[0]>) => view.rerender(node(more)) }
}

describe('Shelf3D: 주크박스의 값을 장면에 넘긴다', () => {
  it('평소에는 주크박스가 없다고 알린다', () => {
    const { scene } = setup()
    expect(scene.setJukebox!.mock.calls.at(-1)).toEqual([null])
  })

  it('고른 책·뽑는 자리·도는 시간을 그대로 넘기고, 책이 뽑히면 다시 넘긴다', () => {
    const { scene, rerender } = setup({ jukebox: JUKEBOX })
    expect(scene.setJukebox!.mock.calls.at(-1)).toEqual([JUKEBOX])
    const calls = scene.setJukebox!.mock.calls.length
    rerender({ jukebox: { ...JUKEBOX, lifted: true } })
    expect(scene.setJukebox!.mock.calls.at(-1)![0]).toMatchObject({ index: 14, lifted: true })
    expect(scene.setJukebox!.mock.calls).toHaveLength(calls + 1)
  })

  it('값이 같은 채 다시 그려지면 다시 넘기지 않는다(줄이 처음부터 다시 돌지 않는다)', () => {
    const { scene, rerender } = setup({ jukebox: JUKEBOX })
    const calls = scene.setJukebox!.mock.calls.length
    rerender({ jukebox: { ...JUKEBOX, cover: { ...JUKEBOX.cover } } })
    expect(scene.setJukebox!.mock.calls).toHaveLength(calls)
  })

  it('웰컴을 떠나면 거둔다. 줄을 푸는 상태보다 먼저 알린다: 밀려 있던 줄이 그 자리에서 풀린다', () => {
    const { scene, rerender } = setup({ jukebox: { ...JUKEBOX, lifted: true } })
    scene.setState.mockClear()
    rerender({ jukebox: null, lineup: false })
    expect(scene.setJukebox!.mock.calls.at(-1)).toEqual([null])
    expect(scene.setState).toHaveBeenCalledTimes(1)
    expect(scene.setJukebox!.mock.invocationCallOrder.at(-1)!).toBeLessThan(scene.setState.mock.invocationCallOrder.at(-1)!)
  })

  it('주크박스를 모르는 장면(setJukebox가 없다)에서도 그대로 돈다', () => {
    expect(() => setup({ jukebox: JUKEBOX }, false)).not.toThrow()
  })
})

describe('Shelf3D: 책이 올라올 자리까지 캔버스를 위로 넓힌다(raise)', () => {
  it('평소에는 넓히지 않는다', () => {
    const { host, lastStage } = setup()
    expect(lastStage().height).toBe(ROW)
    expect(host.style.getPropertyValue('--canvas-raise')).toBe('0px')
  })

  it('넓힌 만큼 캔버스가 높아지고 서가 칸은 그만큼 아래에 놓인다: 책은 화면의 제자리에 그려진다', () => {
    const plain = setup()
    const base = plain.lastStage()
    const { host, lastStage } = setup({ raise: 400 })
    const stage = lastStage()
    expect(stage.height).toBe(base.height + 400)
    expect(stage.centreY).toBeCloseTo(base.centreY + 400)
    expect(stage.rowBottom).toBeCloseTo(base.rowBottom! + 400)
    // 폭·책 높이·간격·줄의 시작 자리는 그대로다
    expect(stage).toMatchObject({ width: base.width, bookHeight: base.bookHeight, gap: base.gap, lineupLeft: base.lineupLeft })
    expect(host.style.getPropertyValue('--canvas-raise')).toBe('400px')
  })

  it('넓힌 동안에는 캔버스의 위를 자르지 않고(올라온 책이 보인다), 거두면 다시 서가 칸의 위에서 자른다', () => {
    const { host, rerender, lastStage } = setup({ raise: 400 })
    expect(host.style.getPropertyValue('--row-top')).toBe('0px')
    rerender({ raise: 0 })
    expect(host.style.getPropertyValue('--canvas-raise')).toBe('0px')
    expect(lastStage().height).toBe(ROW)
    // 자르는 선을 늦게 옮기는 전환(index.css의 2300ms)을 끼우지 않으려 잠깐 꺼 둔 것은 되돌려 둔다
    expect(host.style.transition).toBe('')
  })

  it('넓히는 양은 정수 px로 맞춘다: 캔버스·자르는 선·장면에 같은 값이 간다', () => {
    const plain = setup()
    const base = plain.lastStage()
    const { host, lastStage } = setup({ raise: 651.7 })
    expect(host.style.getPropertyValue('--canvas-raise')).toBe('652px')
    expect(lastStage().height).toBe(base.height + 652)
    expect(lastStage().centreY).toBeCloseTo(base.centreY + 652)
  })

  it('넓힌 뒤 캔버스를 다시 재도 치수가 흔들리지 않는다: 장면을 다시 놓지 않아 도는 줄·올라오는 책이 끊기지 않는다', () => {
    const { scene, host, lastStage } = setup({ raise: 651.7, jukebox: JUKEBOX })
    // 넓힌 캔버스의 높이는 브라우저가 정수로 알려 준다(clientHeight)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this === host ? Math.round(ROW + parseFloat(host.style.getPropertyValue('--canvas-raise'))) : ROW
    })
    // 넓힌 캔버스의 위 끝은 그만큼 위에 있다(서가 칸은 제자리)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const top = this === host ? -parseFloat(host.style.getPropertyValue('--canvas-raise')) : 0
      return { left: 0, top, right: 1440, bottom: ROW, width: 1440, height: ROW - top, x: 0, y: top, toJSON: () => ({}) }
    })
    const calls = scene.setStage.mock.calls.length
    const before = lastStage()
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })
    expect(scene.setStage.mock.calls).toHaveLength(calls)
    expect(lastStage()).toBe(before)
  })
})
