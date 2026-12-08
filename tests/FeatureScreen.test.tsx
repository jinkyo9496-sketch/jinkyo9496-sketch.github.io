import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { featureSchedule, featureTotalMs } from '../src/feature/timeline'
import App from '../src/App'
import { bookColors } from '../src/data/bookColors'
import { books } from '../src/data/books'

/** 신간 소개 화면과 App: 바탕색과 목업 누르기(2026-12-04) */
const app = () => document.querySelector<HTMLElement>('.app')!
const onScreen = () => document.querySelector<HTMLElement>('.screens')!.dataset.screen
const pageBg = () => app().style.getPropertyValue('--page-bg')
const book48 = books.find((b) => b.no === 48)!

describe('신간 소개의 바탕색', () => {
  it('웰컴에서는 종이색이고, 신간 소개로 내려가면 그 책(48권)의 책 페이지 바탕색·글자색이 된다', () => {
    render(<App />)
    expect(pageBg()).toBe('')
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(onScreen()).toBe('feature')
    expect(pageBg()).toBe(bookColors[48].background)
    expect(app().style.getPropertyValue('--page-fg')).toContain(bookColors[48].text)
    // 책 페이지가 열린 것은 아니다
    expect(app()).not.toHaveAttribute('data-view')
  })

  it('웰컴으로 돌아가면 종이색으로 돌아온다', () => {
    render(<App initial={{ screen: 'feature', index: 0 }} />)
    expect(pageBg()).toBe(bookColors[48].background)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    expect(onScreen()).toBe('intro')
    expect(pageBg()).toBe('')
  })

  it('서가로 내려가면 신간 소개의 색이 걷힌다(책이 놓이면 서가의 바탕색이 깔린다)', () => {
    render(<App initial={{ screen: 'feature', index: 0 }} />)
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(onScreen()).toBe('shelf')
    expect(pageBg()).toBe('')
  })

  it('인트로의 바탕은 화면의 바탕색(--page-bg)을 따른다: 그 위에 겹친 신간 소개에서 책의 색이 보인다', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const css = readFileSync(join(__dirname, '../src/intro/intro.css'), 'utf8')
    const intro = css.slice(css.indexOf('.intro {'))
    expect(intro.slice(0, intro.indexOf('}'))).toMatch(/background:\s*var\(--page-bg\)/)
  })
})

describe('신간 소개의 목업 누르기', () => {
  it('마지막 모습에서 목업을 누르면 48권의 상세가 열린다(CSS 서가: 서가가 48권으로 가고 상세 창이 뜬다)', () => {
    render(<App renderer="css" initial={{ screen: 'feature', index: 0 }} />)
    fireEvent.click(screen.getByRole('button', { name: `${book48.title} 자세히 보기` }))
    expect(onScreen()).toBe('shelf')
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent(book48.title)
  })
})

describe('신간 소개의 다시 보기(2026-12-08)', () => {
  it('마지막 모습에서 "다시 보기"를 누르면 말풍선부터 다시 돌고, 박자대로 다시 마지막 모습까지 간다', () => {
    vi.useFakeTimers()
    try {
      render(<App renderer="css" initial={{ screen: 'feature', index: 0 }} />)
      const region = screen.getByRole('region', { name: '신간 소개' })
      expect(region.dataset.step).toBe('video')
      fireEvent.click(screen.getByRole('button', { name: '다시 보기' }))
      expect(region.dataset.step).toBe('idle')
      expect(onScreen()).toBe('feature')
      act(() => void vi.advanceTimersByTime(featureSchedule()[0].at))
      expect(region.dataset.step).toBe('bubbles')
      act(() => void vi.advanceTimersByTime(featureTotalMs()))
      expect(region.dataset.step).toBe('video')
    } finally {
      vi.useRealTimers()
    }
  })
})
