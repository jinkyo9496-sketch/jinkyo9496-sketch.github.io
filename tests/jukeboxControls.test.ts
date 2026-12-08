import { describe, expect, it } from 'vitest'
import { books } from '../src/data/books'
import {
  JUKEBOX,
  JUKEBOX_HOLD,
  JUKEBOX_OFF,
  jukeboxAfter,
  jukeboxStayMs,
  jukeboxWaitMs,
  type JukeboxEvent,
  type JukeboxState,
} from '../src/intro/jukebox'

/**
 * 웰컴의 주크박스의 조작부(2026-12-08 편집자 요청. 같은 날 2차: ◀를 없애고 일시정지 · `다음` 둘로)의 순수 상태:
 * 다음 책으로 넘기기(`skip`), 일시정지(`pause`·`resume`)
 */

const tick: JukeboxEvent = { type: 'tick', count: books.length, origin: 10, randomSteps: 0, randomSide: 0.9 }
const run = (state: JukeboxState, ...events: JukeboxEvent[]) => events.reduce(jukeboxAfter, state)
const ON = jukeboxAfter(JUKEBOX_OFF, { type: 'on' })
/** 첫 책에 머무는 중 */
const HOLD = run(ON, tick, tick, tick)
const skip: JukeboxEvent = { type: 'skip' }
const pause: JukeboxEvent = { type: 'pause' }
const resume = (elapsedMs: number, chars?: number): JukeboxEvent => ({ type: 'resume', elapsedMs, ...(chars !== undefined && { chars }) })
/** 내려가기 시작한 책이 줄로 돌아가고, 줄이 돌고, 다음 책이 올라와 머무는 데까지 */
const settle = (state: JukeboxState) => run(state, tick, tick, tick)

describe('다음(`다음` 버튼): 지금 책을 바로 내려보내고 평소처럼 다음 책을 고른다', () => {
  it('머무는 중에 누르면 머무는 시간을 기다리지 않고 바로 내려간다', () => {
    const skipped = jukeboxAfter(HOLD, skip)
    expect(skipped.phase).toBe('drop')
    expect(skipped.index).toBe(HOLD.index)
    expect(jukeboxWaitMs(skipped)).toBe(JUKEBOX.dropMs)
    // 내려간 뒤에는 평소의 무작위 고르기(4~20권 떨어진 책)
    const spinning = jukeboxAfter(skipped, tick)
    expect(spinning.phase).toBe('spin')
    expect(spinning.index).toBe(HOLD.index! + JUKEBOX.spinMin)
    expect(spinning.steps).toBe(JUKEBOX.spinMin)
  })

  it('포인터가 버튼 위에 있어 잡고 있는 중이어도(held) 바로 넘어간다: 멈춤에 막히지 않는다', () => {
    const held = jukeboxAfter(HOLD, { type: 'grab' })
    expect(jukeboxAfter(held, tick)).toBe(held)
    expect(jukeboxAfter(held, skip).phase).toBe('drop')
  })

  it('잡았다 놓아 정해 둔 남은 시간(resumeMs)은 넘기면 버린다', () => {
    const waiting = run(HOLD, { type: 'grab' }, { type: 'release', elapsedMs: 100 })
    expect(waiting.resumeMs).toBeDefined()
    expect(jukeboxAfter(waiting, skip).resumeMs).toBeUndefined()
  })

  it('머무는 중이 아니면 듣지 않는다: 쉬는 중·도는 중·올라오는 중·내려가는 중·책 페이지로 떠나는 중, 꺼져 있을 때', () => {
    const spin = run(ON, tick)
    const lift = run(ON, tick, tick)
    const drop = run(HOLD, tick)
    const leave = jukeboxAfter(HOLD, { type: 'leave' })
    for (const state of [JUKEBOX_OFF, ON, spin, lift, drop, leave]) expect(jukeboxAfter(state, skip)).toBe(state)
  })

  it('연타해도 한 번만 넘어간다: 내려가기 시작한 뒤의 누름은 버린다', () => {
    const once = jukeboxAfter(HOLD, skip)
    expect(run(once, skip, skip, skip)).toBe(once)
    // 그 뒤의 흐름도 평소와 같다: 한 권만 넘어가 머문다
    const after = settle(run(once, skip, skip))
    expect(after.phase).toBe('hold')
    expect(after.round).toBe(HOLD.round + 1)
    expect(after.index).toBe(HOLD.index! + JUKEBOX.spinMin)
  })
})

describe('일시정지', () => {
  it('누르면 그 책에서 계속 머문다: 기다리는 것이 없고 시간이 다 돼도 내려가지 않는다', () => {
    const paused = jukeboxAfter(HOLD, pause)
    expect(paused.paused).toBe(true)
    expect(paused.phase).toBe('hold')
    expect(jukeboxWaitMs(paused)).toBeNull()
    expect(jukeboxAfter(paused, tick)).toBe(paused)
    expect(jukeboxAfter(paused, pause)).toBe(paused)
  })

  it('풀면(▶) 놓았을 때의 규칙대로 이어진다: 남은 머무는 시간, 적어도 짧은 여유', () => {
    const paused = jukeboxAfter(HOLD, pause)
    const early = jukeboxAfter(paused, resume(600, 50))
    expect(early.paused).toBeUndefined()
    expect(jukeboxWaitMs(early, 50)).toBe(jukeboxStayMs(50) - 600)
    const late = jukeboxAfter(paused, resume(jukeboxStayMs(50) + 9000, 50))
    expect(jukeboxWaitMs(late, 50)).toBe(JUKEBOX_HOLD.resumeMs)
    expect(jukeboxAfter(late, tick).phase).toBe('drop')
    // 일시정지가 아닌데 온 resume은 버린다
    expect(jukeboxAfter(HOLD, resume(0))).toBe(HOLD)
  })

  it('일시정지를 풀어도 포인터가 올라가 있으면(held) 그대로 머물고, 포인터를 치우면 이어진다. 거꾸로도 같다', () => {
    const both = run(HOLD, { type: 'grab' }, pause)
    const stillHeld = jukeboxAfter(both, resume(100))
    expect(stillHeld.paused).toBeUndefined()
    expect(jukeboxWaitMs(stillHeld)).toBeNull()
    expect(jukeboxWaitMs(jukeboxAfter(stillHeld, { type: 'release', elapsedMs: 100 }))).toBe(JUKEBOX.holdMs - 100)
    // 포인터만 치웠다: 일시정지라 여전히 머문다
    const stillPaused = jukeboxAfter(both, { type: 'release', elapsedMs: 100 })
    expect(stillPaused.paused).toBe(true)
    expect(jukeboxWaitMs(stillPaused)).toBeNull()
    expect(jukeboxAfter(stillPaused, tick)).toBe(stillPaused)
  })

  it('일시정지 중에 `다음`을 누르면 다음 책으로 넘어가고 일시정지는 유지된다: 넘어간 책에서도 머문다', () => {
    const paused = jukeboxAfter(HOLD, pause)
    const dropping = jukeboxAfter(paused, skip)
    expect(dropping.phase).toBe('drop')
    expect(dropping.paused).toBe(true)
    // 내려가고 돌고 올라오는 것은 멈추지 않는다
    expect(jukeboxWaitMs(dropping)).toBe(JUKEBOX.dropMs)
    const arrived = settle(dropping)
    expect(arrived.phase).toBe('hold')
    expect(arrived.index).toBe(HOLD.index! + JUKEBOX.spinMin)
    expect(arrived.paused).toBe(true)
    expect(jukeboxWaitMs(arrived)).toBeNull()
  })

  it('올라오는 중에 눌러도 다 올라온 뒤 그 책에서 머문다', () => {
    const lifting = run(ON, tick, tick)
    const up = run(lifting, pause, tick)
    expect(up.phase).toBe('hold')
    expect(jukeboxWaitMs(up)).toBeNull()
    // 올라오는 중에 풀었으면 머무는 시간은 처음부터
    expect(jukeboxWaitMs(run(lifting, pause, resume(0), tick))).toBe(JUKEBOX.holdMs)
  })

  it('웰컴을 떠나면(off), 처음부터 다시 시작하면(on), 책 페이지에 다녀오면(land → return) 풀린다', () => {
    const paused = jukeboxAfter(HOLD, pause)
    const off = jukeboxAfter(paused, { type: 'off' })
    expect(off.paused).toBeUndefined()
    expect(jukeboxAfter(off, { type: 'on' }).paused).toBeUndefined()
    const landed = run(paused, { type: 'leave' }, { type: 'land' })
    expect(landed.paused).toBeUndefined()
    expect(jukeboxAfter(landed, { type: 'return', index: 3, ms: 1000 }).paused).toBeUndefined()
    // 날아가는 도중에 돌아와도 풀린다
    expect(run(paused, { type: 'leave' }, { type: 'return', index: HOLD.index!, ms: 1000 }).paused).toBeUndefined()
    expect(jukeboxAfter(JUKEBOX_OFF, pause)).toBe(JUKEBOX_OFF)
  })
})
