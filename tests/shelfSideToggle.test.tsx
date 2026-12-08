import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import App from '../src/App'

/**
 * 서가 왼쪽의 `분류로 보기`(2026-12-08 편집자 요청): 왼쪽에 책이 없을 때(앞쪽 권)는 책의 세로 가운데 높이에 큰 글자로 놓이고,
 * 그동안 왼쪽 아래의 `분류로 보기`는 없다. 왼쪽에 책이 쌓이면 글자가 책 밑에 깔려 덮이고, 다 덮이면 왼쪽 아래의 것이 나온다.
 * jsdom은 글자 폭을 재지 못한다(0): 왼쪽 글자 버튼만 폭 200px·자리 12px로 잰 것처럼 둔다(1권은 보이고 47권은 다 덮인다).
 */
const realWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')!
const realLeft = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetLeft')!
const sized = (el: HTMLElement, value: number, real: PropertyDescriptor) =>
  el.classList.contains('stage__side-toggle') ? value : (real.get!.call(el) as number)
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get(this: HTMLElement) {
      return sized(this, 200, realWidth)
    },
  })
  Object.defineProperty(HTMLElement.prototype, 'offsetLeft', {
    configurable: true,
    get(this: HTMLElement) {
      return sized(this, 12, realLeft)
    },
  })
})
afterAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', realWidth)
  Object.defineProperty(HTMLElement.prototype, 'offsetLeft', realLeft)
})
const SHELF_1 = { screen: 'shelf' as const, index: 0 }
const SHELF_47 = { screen: 'shelf' as const, index: 46 }

const side = () => document.querySelector('.stage__side-toggle') as HTMLElement
const corner = () => document.querySelector('.bar__view') as HTMLElement

describe('서가 왼쪽의 분류로 보기', () => {
  it('1권: 왼쪽의 큰 글자가 보이고 왼쪽 아래의 것은 감춰진다(읽기 도구에도 하나만)', () => {
    render(<App initial={SHELF_1} renderer="css" />)
    expect(side()).toBeTruthy()
    expect(side().hasAttribute('data-off')).toBe(false)
    expect(corner().hasAttribute('data-off')).toBe(true)
    expect(corner()).toHaveAttribute('aria-hidden', 'true')
    expect(side().hasAttribute('data-covered')).toBe(false)
    expect((side().parentElement as HTMLElement).style.getPropertyValue('--side-cover')).toBe('0px')
    expect(corner()).toHaveAttribute('inert')
    expect(screen.getAllByRole('button', { name: '분류로 보기' })).toEqual([side()])
  })

  it('47권: 왼쪽에 책이 쌓여 있어 왼쪽 아래의 것이 나오고 왼쪽의 큰 글자는 감춰진다', () => {
    render(<App initial={SHELF_47} renderer="css" />)
    expect(side().hasAttribute('data-off')).toBe(true)
    expect(side()).toHaveAttribute('inert')
    // 다 덮여 꺼진 것이다(책이 다 지나간 뒤에 옅어진다)
    expect(side()).toHaveAttribute('data-covered')
    expect(corner().hasAttribute('data-off')).toBe(false)
    expect(screen.getAllByRole('button', { name: '분류로 보기' })).toEqual([corner()])
  })

  it('권을 넘기면 바뀐다: 1권 → End(마지막 권)이면 왼쪽 아래로, Home이면 다시 왼쪽으로', () => {
    render(<App initial={SHELF_1} renderer="css" />)
    fireEvent.keyDown(window, { key: 'End' })
    expect(side().hasAttribute('data-off')).toBe(true)
    expect(corner().hasAttribute('data-off')).toBe(false)
    fireEvent.keyDown(window, { key: 'Home' })
    expect(side().hasAttribute('data-off')).toBe(false)
    expect(corner().hasAttribute('data-off')).toBe(true)
  })

  it('포커스가 감춰지는 쪽에 있으면 나타나는 쪽으로 넘어간다(키보드 사용자가 길을 잃지 않게)', () => {
    render(<App initial={SHELF_47} renderer="css" />)
    corner().focus()
    expect(document.activeElement).toBe(corner())
    fireEvent.keyDown(window, { key: 'Home' })
    expect(document.activeElement).toBe(side())
    fireEvent.keyDown(window, { key: 'End' })
    expect(document.activeElement).toBe(corner())
  })

  it('왼쪽의 큰 글자를 누르면 분류로 보기로 간다', () => {
    render(<App initial={SHELF_1} renderer="css" />)
    fireEvent.click(side())
    expect(document.querySelector('.screens')).toHaveAttribute('data-screen', 'fields')
  })
})
