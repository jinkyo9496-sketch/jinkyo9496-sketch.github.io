import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { GPU_WALL_BODY, GPU_WALL_TITLE, GpuWall } from '../src/chrome/GpuWall'

const WIDE = 1024
const setWidth = (width: number) => Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })

beforeEach(() => {
  setWidth(WIDE)
  vi.spyOn(console, 'info').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
  setWidth(WIDE)
})

const wall = () => screen.queryByRole('heading', { level: 1, name: GPU_WALL_TITLE })
const site = () => document.querySelector('.app')

/**
 * 그래픽 가속이 꺼진 환경에서는 사이트를 띄우지 않고, 가속을 켜 달라는 큰 안내만 보인다(2026-11-26 편집자 요청).
 * 판정은 `shelf3d/renderer.ts`의 `accelerationOff`.
 */
describe('GpuWall: 그래픽 가속을 켜 달라는 큰 안내', () => {
  it('asks in a heading to turn graphics acceleration on, naming both words browsers use', () => {
    render(<GpuWall />)
    expect(wall()).not.toBeNull()
    expect(GPU_WALL_TITLE).toMatch(/그래픽 가속/)
    expect(GPU_WALL_TITLE).toMatch(/켜/)
    expect(screen.getByText(GPU_WALL_BODY)).toBeInTheDocument()
    expect(GPU_WALL_BODY).toMatch(/하드웨어 가속/)
  })

  it('is the main landmark of the page and has nothing to press', () => {
    render(<GpuWall />)
    expect(screen.getByRole('main')).toContainElement(wall())
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(screen.queryAllByRole('link')).toHaveLength(0)
  })
})

describe('App: 그래픽 가속이 꺼져 있으면 사이트를 띄우지 않는다', () => {
  it('shows only the wall: no header, no shelf, no screens', () => {
    render(<App renderer="nogpu" />)
    expect(wall()).not.toBeNull()
    expect(site()).toBeNull()
    expect(document.querySelector('.shelf, .screens, .header, .intro')).toBeNull()
  })

  it('does so at any width, and wherever the address points', () => {
    setWidth(600)
    const { unmount } = render(<App renderer="nogpu" />)
    expect(wall()).not.toBeNull()
    expect(site()).toBeNull()
    unmount()
    setWidth(WIDE)
    render(<App renderer="nogpu" initial={{ screen: 'fields', index: 0 }} />)
    expect(wall()).not.toBeNull()
    expect(site()).toBeNull()
  })

  it('loads the site as before where acceleration is on (WebGL shelf)', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(<App renderer="webgl" />)
    expect(wall()).toBeNull()
    expect(site()).not.toBeNull()
  })

  it('loads the site when the CSS shelf is forced (?shelf=css) and on a narrow screen', () => {
    const { unmount } = render(<App renderer="css" />)
    expect(wall()).toBeNull()
    expect(document.querySelector('.shelf .shelf__row')).not.toBeNull()
    unmount()
    setWidth(600)
    render(<App />)
    expect(wall()).toBeNull()
    expect(document.querySelector('.shelf .shelf__row')).not.toBeNull()
  })

  it('loads the site where the browser has no WebGL2 at all (jsdom, auto): that is not "acceleration off" for sure', () => {
    render(<App />)
    expect(wall()).toBeNull()
    expect(site()).not.toBeNull()
  })
})
