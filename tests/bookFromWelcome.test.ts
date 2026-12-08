import { describe, expect, it } from 'vitest'
import { screenFromHash } from '../src/app/bookHash'
import {
  BOOK_WELCOME_FLY_MS,
  BOOK_WELCOME_RETURN_MS,
  bookOrigin,
  isBookView,
  screenReducer,
  type ScreenAction,
  type ScreenState,
} from '../src/app/screen'
import { JUKEBOX_FLIGHT, jukeboxFlightMs } from '../src/shelf3d/jukeboxMotion'

/**
 * 웰컴의 주크박스에서 연 책 페이지(2026-12-07 3차 편집자 요청): 뽑힌 책이 책 페이지의 자리로 날아가고, 닫으면 서가가 아니라
 * 웰컴으로 돌아온다(그 책이 앞표지 자리로 날아와 놓이고 주크박스가 이어진다). 상태의 규칙(`screen.ts`)
 */

const COUNT = 48
const run = (state: ScreenState, ...actions: ScreenAction[]) => actions.reduce((s, a) => screenReducer(s, a, COUNT), state)

/** 웰컴: 서가는 3권을 보고 있었고 학문은 환경(8), 문장 카드는 5번째 장 */
const onIntro: ScreenState = { screen: 'intro', index: 2, field: 8 }
/** 주크박스가 뽑아 둔 31권을 연다 */
const openFromWelcome: ScreenAction = { type: 'openBook', index: 30, from: 'welcome' }

describe('웰컴의 주크박스에서 연 책 페이지 (screen.ts)', () => {
  it('웰컴에서 뽑힌 책을 열면 그 책의 책 페이지이고, 웰컴에서 열었다는 것을 기억한다', () => {
    const opened = run(onIntro, openFromWelcome)
    expect(opened).toEqual({ screen: 'shelf', index: 30, view: 'book', from: 'welcome', field: 8 })
    expect(isBookView(opened)).toBe(true)
    expect(bookOrigin(opened)).toBe('welcome')
  })

  it('인트로에 있을 때만 받는다: 신간 소개·서가·분류 화면에서는 연 곳을 적지 않는다(닫으면 서가)', () => {
    for (const screen of ['feature', 'shelf', 'authors', 'fields', 'about'] as const) {
      const opened = run({ screen, index: 2 }, openFromWelcome)
      expect(opened).toEqual({ screen: 'shelf', index: 30, view: 'book' })
      expect(run(opened, { type: 'closeBook' })).toEqual({ screen: 'shelf', index: 30 })
    }
  })

  it('닫으면(Esc·closeBook) 서가가 아니라 인트로로 돌아온다. 책 페이지의 표시와 연 곳은 남지 않는다', () => {
    const opened = run(onIntro, openFromWelcome)
    for (const close of [{ type: 'closeBook' }, { type: 'key', key: 'Escape' }] as ScreenAction[]) {
      const closed = run(opened, close)
      expect(closed).toEqual({ screen: 'intro', index: 30, field: 8 })
      expect(isBookView(closed)).toBe(false)
      expect(bookOrigin(closed)).toBe('shelf')
    }
  })

  it('책 페이지 안의 휠·키는 번호순으로 넘기고 끝에서 멈춘다(연 곳은 그대로 기억한다)', () => {
    const opened = run(onIntro, openFromWelcome)
    expect(run(opened, { type: 'wheel', direction: 'down' })).toMatchObject({ index: 31, view: 'book', from: 'welcome' })
    expect(run(opened, { type: 'key', key: 'ArrowLeft' })).toMatchObject({ index: 29, view: 'book', from: 'welcome' })
    const last = run(onIntro, { type: 'openBook', index: COUNT - 1, from: 'welcome' })
    expect(run(last, { type: 'wheel', direction: 'down' })).toBe(last)
    const first = run(onIntro, { type: 'openBook', index: 0, from: 'welcome' })
    expect(run(first, { type: 'key', key: 'ArrowUp' })).toBe(first)
  })

  it('다른 권으로 넘긴 뒤 닫으면 인트로로 돌아오되 보던 그 권이 가운데 책이다', () => {
    const turned = run(onIntro, openFromWelcome, { type: 'wheel', direction: 'down' }, { type: 'key', key: 'ArrowRight' }, { type: 'goTo', index: 10 }, { type: 'next' })
    expect(turned).toEqual({ screen: 'shelf', index: 11, view: 'book', from: 'welcome', field: 8 })
    expect(run(turned, { type: 'closeBook' })).toEqual({ screen: 'intro', index: 11, field: 8 })
    // 주소가 다른 권으로 바뀌어 넘어간 경우에도
    const byHash = run(onIntro, openFromWelcome, { type: 'openBook', index: 5 })
    expect(bookOrigin(byHash)).toBe('welcome')
    expect(run(byHash, { type: 'key', key: 'Escape' })).toEqual({ screen: 'intro', index: 5, field: 8 })
  })

  it('로고(openIntro)로도 인트로에 온다', () => {
    expect(run(onIntro, openFromWelcome, { type: 'openIntro' })).toEqual({ screen: 'intro', index: 30, field: 8 })
  })

  it('전체 메뉴에서 책을 고르면 연 곳을 잊는다: 닫으면 서가다(같은 책을 골라도)', () => {
    for (const index of [30, 7]) {
      const picked = run(onIntro, openFromWelcome, { type: 'openBook', index, menu: true })
      expect(picked).toEqual({ screen: 'shelf', index, view: 'book', field: 8 })
      expect(run(picked, { type: 'closeBook' })).toEqual({ screen: 'shelf', index, field: 8 })
    }
  })

  it('전체 메뉴에서 화면을 고르면(jumpTo) 닫고 고른 화면으로 간다', () => {
    const opened = run(onIntro, openFromWelcome)
    expect(run(opened, { type: 'jumpTo', screen: 'shelf' })).toEqual({ screen: 'shelf', index: 30, field: 8 })
    expect(run(opened, { type: 'jumpTo', screen: 'fields', field: 3 })).toEqual({ screen: 'fields', index: 30, field: 3 })
  })

  it('메뉴로 고른 책(`menu`)은 인트로에서도 연 곳을 적지 않는다', () => {
    expect(run(onIntro, { type: 'openBook', index: 30, from: 'welcome', menu: true })).toEqual({ screen: 'shelf', index: 30, view: 'book', field: 8 })
  })

  it('주소로 바로 연 책 페이지는 지금대로다: 닫으면 서가', () => {
    const direct = screenFromHash('#/book/31', COUNT)!
    expect(bookOrigin(direct)).toBe('shelf')
    expect(run(direct, { type: 'closeBook' })).toEqual({ screen: 'shelf', index: 30 })
    // 인트로에서 주소가 책으로 바뀐 경우(연 곳 없음)도 서가로 닫힌다
    expect(run(onIntro, { type: 'openBook', index: 30 }, { type: 'closeBook' })).toEqual({ screen: 'shelf', index: 30, field: 8 })
  })
})

describe('잠금 시간', () => {
  it('열 때: 책이 들려 날아가 닿고 화면 틀이 바뀔 때까지', () => {
    expect(BOOK_WELCOME_FLY_MS).toBe(jukeboxFlightMs() + JUKEBOX_FLIGHT.restMs + 60)
  })
  it('닫을 때: 책이 날아와 상자에 놓일 때까지(덮이기를 기다리는 시간은 App이 더한다)', () => {
    expect(BOOK_WELCOME_RETURN_MS).toBe(jukeboxFlightMs() + 40)
  })
})
