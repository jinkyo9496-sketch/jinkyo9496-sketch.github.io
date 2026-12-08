import { describe, expect, it } from 'vitest'
import { books } from '../src/data/books'
import {
  JUKEBOX,
  JUKEBOX_OFF,
  jukeboxAfter,
  jukeboxLayoutFor,
  jukeboxSceneFor,
  jukeboxStayMs,
  jukeboxWaitMs,
  type JukeboxEvent,
  type JukeboxState,
} from '../src/intro/jukebox'

/**
 * 주크박스의 뽑힌 책 ↔ 책 페이지(2026-12-07 3차)의 상태 흐름: 책 페이지로 떠나는 단계 `leave`, 닿았다 `land`,
 * 돌아온다 `return`(돌아오는 책이 곧 올라오는 책이다: `lift` → `hold` → 평소대로)
 */

const COUNT = books.length
const tick = (over: Partial<Extract<JukeboxEvent, { type: 'tick' }>> = {}): JukeboxEvent => ({
  type: 'tick',
  count: COUNT,
  origin: 10,
  randomSteps: 0,
  randomSide: 0.9,
  randomQuote: 0.37,
  ...over,
})
const run = (state: JukeboxState, ...events: JukeboxEvent[]) => events.reduce(jukeboxAfter, state)
const ON = jukeboxAfter(JUKEBOX_OFF, { type: 'on' })
/** 첫 책이 올라오는 중 / 다 올라와 머무는 중 */
const LIFT = run(ON, tick(), tick())
const HOLD = run(LIFT, tick())
const PICK = HOLD.index!
const FLY_MS = 1360
const LAYOUT = jukeboxLayoutFor({ width: 1440, height: 900, peek: 60, coverAspect: 0.68, lockupWidth: 552, lockupHeight: 259 })

describe('leave: 뽑힌 책이 책 페이지로 떠난다', () => {
  it('머무는 중·올라오는 중에 떠나면 단계가 leave가 된다: 켜진 채이고 책·색·로고 묶음·넓힌 캔버스는 그대로다', () => {
    for (const from of [HOLD, LIFT]) {
      const left = run(from, { type: 'leave' })
      expect(left).toMatchObject({ on: true, phase: 'leave', index: PICK, tinted: PICK, away: true, raised: true, round: from.round })
      expect(left.quoteRoll).toBe(from.quoteRoll)
    }
  })

  it('잡고 있던 것(멈춤)과 놓은 뒤의 남은 시간은 지운다', () => {
    const grabbed = run(HOLD, { type: 'grab' })
    expect(run(grabbed, { type: 'leave' }).held).toBeUndefined()
    const released = run(grabbed, { type: 'release', elapsedMs: 100 })
    expect(released.resumeMs).toBeGreaterThan(0)
    expect(run(released, { type: 'leave' }).resumeMs).toBeUndefined()
  })

  it('책이 올라와 있지 않으면(쉬는 중·도는 중·내려가는 중·꺼짐) 떠날 것이 없다', () => {
    const spin = run(ON, tick())
    const drop = run(HOLD, tick())
    for (const state of [ON, spin, drop, JUKEBOX_OFF]) expect(run(state, { type: 'leave' })).toBe(state)
  })

  it('떠나는 동안에는 시간으로 넘어가는 단계가 없다(책 페이지에 닿을 때까지 그대로)', () => {
    const left = run(HOLD, { type: 'leave' })
    expect(jukeboxWaitMs(left, 40)).toBeNull()
    expect(run(left, tick())).toBe(left)
    // 잡고 놓는 것도 듣지 않는 것과 같다(머무는 중이 아니다)
    expect(run(left, { type: 'grab' }, { type: 'release', elapsedMs: 0 })).toEqual(left)
  })

  it('3D 서가에 넘기는 값은 바뀌지 않는다: 책은 올라온 채다(장면이 책을 줄로 돌려보내지 않는다)', () => {
    const left = run(HOLD, { type: 'leave' })
    expect(jukeboxSceneFor(left, LAYOUT)).toEqual(jukeboxSceneFor(HOLD, LAYOUT))
    expect(jukeboxSceneFor(left, LAYOUT)!.lifted).toBe(true)
  })

  it('떠나는 중에 웰컴을 떠난 것으로 치면(off) 평소처럼 거둔다', () => {
    const off = run(HOLD, { type: 'leave' }, { type: 'off' })
    expect(off).toMatchObject({ on: false, index: null, tinted: null, away: true, raised: true })
  })
})

describe('land: 책이 책 페이지에 닿았다', () => {
  it('꺼진다: 뽑힌 책과 색을 거두고, 넓힌 캔버스도 그 자리에서 거둔다. 로고 묶음은 빠진 채로 둔다', () => {
    const landed = run(HOLD, { type: 'leave' }, { type: 'land' })
    expect(landed).toMatchObject({ on: false, phase: 'idle', index: null, tinted: null, away: true, raised: false, round: 0 })
    expect(jukeboxWaitMs(landed)).toBeNull()
    expect(jukeboxSceneFor(landed, LAYOUT)).toBeNull()
  })

  it('떠나는 중이 아니면 아무것도 하지 않는다', () => {
    for (const state of [HOLD, LIFT, ON, JUKEBOX_OFF]) expect(run(state, { type: 'land' })).toBe(state)
  })
})

describe('return: 책이 날아서 돌아온다', () => {
  const landed = run(HOLD, { type: 'leave' }, { type: 'land' })

  it('그 책이 뽑힌 책으로 올라오는 단계(lift)에서 다시 켠다: 로고 묶음은 빠진 채, 캔버스는 넓힌 채, 색은 그 책', () => {
    const back = run(landed, { type: 'return', index: PICK, ms: FLY_MS, randomQuote: 0.9 })
    expect(back).toMatchObject({ on: true, phase: 'lift', index: PICK, steps: 0, away: true, raised: true, tinted: PICK, round: 1, back: FLY_MS })
    expect(jukeboxSceneFor(back, LAYOUT)).toMatchObject({ index: PICK, lifted: true })
  })

  it('올라오는 시간은 날아오는 시간이다(평소의 liftMs가 아니다)', () => {
    const back = run(landed, { type: 'return', index: PICK, ms: FLY_MS })
    expect(jukeboxWaitMs(back)).toBe(FLY_MS)
    expect(jukeboxWaitMs(LIFT)).toBe(JUKEBOX.liftMs)
  })

  it('닿으면 머문다(hold): 문장을 타이핑한 뒤 3.6초 머물고, 평소대로 내려가 다음 책으로 간다', () => {
    const back = run(landed, { type: 'return', index: PICK, ms: FLY_MS })
    const hold = run(back, tick())
    expect(hold.phase).toBe('hold')
    expect(hold.back).toBeUndefined()
    expect(jukeboxWaitMs(hold, 30)).toBe(jukeboxStayMs(30))
    const drop = run(hold, tick())
    expect(drop.phase).toBe('drop')
    const next = run(drop, tick())
    expect(next.phase).toBe('spin')
    expect(next.index).not.toBe(PICK)
    expect(next.round).toBe(2)
    // 그 뒤의 올라오는 시간은 평소대로다
    expect(jukeboxWaitMs(run(next, tick()))).toBe(JUKEBOX.liftMs)
  })

  it('같은 권이 돌아오면 떠날 때의 문장 그대로다', () => {
    const back = run(landed, { type: 'return', index: PICK, ms: FLY_MS, randomQuote: 0.9 })
    expect(back.quoteRoll).toBe(HOLD.quoteRoll)
    expect(back.quoteRoll).toBe(0.37)
  })

  it('책 페이지에서 다른 권으로 넘긴 뒤 돌아오면 그 권이 뽑힌 책이고 문장은 새로 고른다', () => {
    const other = (PICK + 7) % COUNT
    const back = run(landed, { type: 'return', index: other, ms: FLY_MS, randomQuote: 0.9 })
    expect(back).toMatchObject({ index: other, tinted: other, phase: 'lift' })
    expect(back.quoteRoll).toBe(0.9)
  })

  it('날아가는 중에 닫혔으면(브라우저의 뒤로 가기) 떠나는 단계에서 바로 돌아온다', () => {
    const left = run(HOLD, { type: 'leave' })
    const back = run(left, { type: 'return', index: PICK, ms: FLY_MS, randomQuote: 0.9 })
    expect(back).toMatchObject({ on: true, phase: 'lift', index: PICK, tinted: PICK, raised: true, away: true, back: FLY_MS })
    expect(back.quoteRoll).toBe(0.37)
  })

  it('평소에 돌고 있는 주크박스에는 듣지 않는다', () => {
    for (const state of [HOLD, LIFT, ON]) expect(run(state, { type: 'return', index: 3, ms: FLY_MS })).toBe(state)
  })

  it('없는 순번이면 듣지 않는다', () => {
    expect(run(landed, { type: 'return', index: -1, ms: FLY_MS })).toBe(landed)
  })

  it('돌아오지 않고 웰컴에 다시 왔으면(on) 처음부터다: 로고 묶음은 가운데에서 시작한다', () => {
    const fresh = run(landed, { type: 'on' })
    expect(fresh).toEqual({ ...JUKEBOX_OFF, on: true })
  })
})
