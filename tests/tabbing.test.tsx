import { readFileSync } from 'node:fs'
import { fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { TABBED_ATTR, watchTabbing } from '../src/app/tabbing'

const root = () => document.documentElement
const tabbed = () => root().hasAttribute(TABBED_ATTR)

afterEach(() => {
  root().removeAttribute(TABBED_ATTR)
  vi.restoreAllMocks()
})

/**
 * 책의 포커스 테두리(2px 먹 네모)는 Tab으로 다니는 동안에만 보인다(2026-11-27 편집자 요청).
 * 브라우저는 키를 한 번이라도 누른 뒤의 포커스에 `:focus-visible`을 켜서, 책을 누른 뒤 ←/→를 누르거나
 * Esc로 책 페이지를 닫아 포커스가 책으로 돌아오면 Tab을 쓰지 않았는데도 네모가 보였다.
 */
describe('watchTabbing: Tab으로 다니는 중인가', () => {
  it('marks the document when Tab is pressed, and only then', () => {
    const stop = watchTabbing()
    for (const key of ['Escape', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'Enter', ' ', 'Home']) fireEvent.keyDown(window, { key })
    expect(tabbed()).toBe(false)
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(tabbed()).toBe(true)
    // Tab으로 다니던 사람이 다른 키를 눌러도 그대로다
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(tabbed()).toBe(true)
    stop()
  })

  it('clears the mark as soon as the pointer is used', () => {
    const stop = watchTabbing()
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(tabbed()).toBe(true)
    fireEvent.pointerDown(document.body)
    expect(tabbed()).toBe(false)
    stop()
  })

  it('stops listening and clears the mark when stopped', () => {
    const stop = watchTabbing()
    fireEvent.keyDown(window, { key: 'Tab' })
    stop()
    expect(tabbed()).toBe(false)
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(tabbed()).toBe(false)
  })
})

describe('App: Tab을 지켜본다', () => {
  it('watches while the site is up', () => {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    const { unmount } = render(<App renderer="css" />)
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(tabbed()).toBe(true)
    unmount()
    expect(tabbed()).toBe(false)
  })
})

describe('책과 책 바로 아래 권수 다이얼의 포커스 테두리는 Tab으로 다닐 때만 그린다', () => {
  const read = (path: string) => readFileSync(path, 'utf8').replace(/\r/g, '')
  /** 그 파일에서 outline을 그리는 :focus-visible 규칙의 선택자들 */
  const ringSelectors = (css: string, about: RegExp) =>
    [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(([, selector, body]) => about.test(selector) && selector.includes(':focus-visible') && /outline:\s*2px/.test(body))
      .flatMap(([, selector]) => selector.replace(/\/\*[\s\S]*?\*\//g, '').split(',').map((s) => s.trim()))

  it.each([
    ['WebGL 서가의 책', 'src/shelf3d/shelf3d.css', /\.shelf__book/],
    ['CSS 서가의 책', 'src/shelf/shelf.css', /\.book__box/],
    ['분류 화면의 3D 책', 'src/fields/fields.css', /\.fbooks3d__book/],
    ['분류 화면의 평면 표지', 'src/fields/fields.css', /\.fcovers__book/],
    ['책 페이지에서 펼친 책의 면·옆면', 'src/page/bookPage.css', /\.bookpage__hit/],
    ['권수 다이얼의 선(책 바로 아래)', 'src/chrome/chrome.css', /\.dial__tick/],
    ['학제별 분류 글자 다이얼의 낱말', 'src/fields/fields.css', /\.fdial__word/],
    ['[ ] 버튼(상세 창의 첫 버튼 등)', 'src/chrome/chrome.css', /\.bracket/],
  ])('%s', (_name, path, about) => {
    const selectors = ringSelectors(read(path), about)
    expect(selectors.length).toBeGreaterThan(0)
    for (const selector of selectors) expect(selector.startsWith(`:root[${TABBED_ATTR}] `)).toBe(true)
    // Tab으로 다니지 않을 때 브라우저 기본 테두리가 대신 그려지지 않는다: 바탕 규칙이 outline을 지운다
    expect(read(path)).toMatch(new RegExp(`\n${about.source}[^{,]*\{[^}]*outline: none;`))
  })

  it('leaves the other focus rings alone (the menu button, links)', () => {
    expect(read('src/menu/menu.css')).toContain('\n.menu-toggle:focus-visible {')
    expect(read('src/chrome/chrome.css')).toContain('\n.logo:focus-visible {')
  })
})
