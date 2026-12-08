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

/** 웰컴의 주크박스(슬라이스 7, Q13): 잡고 있는 동안(포인터·키보드 포커스·영상 재생)에는 그 책에서 멈춘다 */

const tick: JukeboxEvent = { type: 'tick', count: books.length, origin: 10, randomSteps: 0, randomSide: 0.9 }
const run = (state: JukeboxState, ...events: JukeboxEvent[]) => events.reduce(jukeboxAfter, state)
const ON = jukeboxAfter(JUKEBOX_OFF, { type: 'on' })
/** 머무는 중 */
const HOLD = run(ON, tick, tick, tick)
const grab: JukeboxEvent = { type: 'grab' }
const release = (elapsedMs: number, chars?: number): JukeboxEvent => ({ type: 'release', elapsedMs, ...(chars !== undefined && { chars }) })

describe('주크박스의 멈춤: 잡고 있음', () => {
  it('머무는 동안 잡으면 시간이 다 돼도 내려가지 않는다: 기다리는 것이 없다', () => {
    expect(HOLD.phase).toBe('hold')
    const held = jukeboxAfter(HOLD, grab)
    expect(held.held).toBe(true)
    expect(jukeboxWaitMs(held)).toBeNull()
    expect(jukeboxAfter(held, tick)).toBe(held)
    expect(held.phase).toBe('hold')
  })

  it('잡지 않았으면 전처럼 머무는 시간 뒤에 내려간다', () => {
    expect(jukeboxWaitMs(HOLD)).toBe(JUKEBOX.holdMs)
    expect(jukeboxAfter(HOLD, tick).phase).toBe('drop')
  })

  it('놓으면 이어진다: 남은 머무는 시간만큼 기다리되, 바로 내려가지 않게 짧은 여유는 지킨다', () => {
    const held = jukeboxAfter(HOLD, grab)
    // 머문 지 얼마 안 돼 놓았다: 남은 시간 그대로
    const early = jukeboxAfter(held, release(600))
    expect(early.held).toBeUndefined()
    expect(jukeboxWaitMs(early)).toBe(JUKEBOX.holdMs - 600)
    // 머무는 시간을 넘겨 잡고 있다가 놓았다: 여유만큼
    const late = jukeboxAfter(held, release(JUKEBOX.holdMs + 5000))
    expect(jukeboxWaitMs(late)).toBe(JUKEBOX_HOLD.resumeMs)
    expect(JUKEBOX_HOLD.resumeMs).toBeGreaterThan(0)
    expect(JUKEBOX_HOLD.resumeMs).toBeLessThan(JUKEBOX.holdMs)
    // 그 시간이 지나면 내려가고, 다음 책에는 그 여유가 남지 않는다
    const dropped = jukeboxAfter(late, tick)
    expect(dropped.phase).toBe('drop')
    expect(dropped.resumeMs).toBeUndefined()
    expect(jukeboxWaitMs(run(dropped, tick, tick, tick))).toBe(JUKEBOX.holdMs)
  })

  it('타이핑 시간도 머무는 시간에 든다: 놓으면 (타이핑 시간 + holdMs)에서 지난 시간을 뺀 만큼 기다린다(2026-12-07 편집자 조정)', () => {
    const CHARS = 50
    const held = jukeboxAfter(HOLD, grab)
    // 타이핑 중에 놓았다: 남은 타이핑과 그 뒤의 holdMs를 그대로 기다린다
    expect(jukeboxWaitMs(jukeboxAfter(held, release(600, CHARS)), CHARS)).toBe(jukeboxStayMs(CHARS) - 600)
    // 타이핑이 끝난 뒤 조금 있다 놓았다
    const typed = CHARS * JUKEBOX.typeCharMs
    expect(jukeboxWaitMs(jukeboxAfter(held, release(typed + 1000, CHARS)), CHARS)).toBe(JUKEBOX.holdMs - 1000)
    // 오래 잡고 있다 놓았다: 짧은 여유
    expect(jukeboxWaitMs(jukeboxAfter(held, release(jukeboxStayMs(CHARS) + 9000, CHARS)), CHARS)).toBe(JUKEBOX_HOLD.resumeMs)
    // 잡지 않았으면 그 권에 머무는 시간 그대로
    expect(jukeboxWaitMs(HOLD, CHARS)).toBe(jukeboxStayMs(CHARS))
  })

  it('올라오는 중에 잡아도 다 올라온 뒤 그 책에서 멈춘다(올라오는 것은 멈추지 않는다)', () => {
    const lifting = run(ON, tick, tick)
    expect(lifting.phase).toBe('lift')
    const held = jukeboxAfter(lifting, grab)
    expect(jukeboxWaitMs(held)).toBe(JUKEBOX.liftMs)
    const up = jukeboxAfter(held, tick)
    expect(up.phase).toBe('hold')
    expect(jukeboxWaitMs(up)).toBeNull()
    // 올라오는 중에 놓았으면 머무는 시간은 처음부터
    expect(jukeboxWaitMs(run(lifting, grab, release(0), tick))).toBe(JUKEBOX.holdMs)
  })

  it('같은 사건이 겹쳐 와도, 꺼져 있을 때 와도 상태가 그대로다', () => {
    const held = jukeboxAfter(HOLD, grab)
    expect(jukeboxAfter(held, grab)).toBe(held)
    expect(jukeboxAfter(HOLD, release(100))).toBe(HOLD)
    expect(jukeboxAfter(JUKEBOX_OFF, grab)).toBe(JUKEBOX_OFF)
    expect(jukeboxAfter(JUKEBOX_OFF, release(0))).toBe(JUKEBOX_OFF)
  })

  it('웰컴을 떠나면 잡고 있던 것도 거둔다', () => {
    const off = jukeboxAfter(jukeboxAfter(HOLD, grab), { type: 'off' })
    expect(off.held).toBeUndefined()
    expect(off.on).toBe(false)
  })
})
