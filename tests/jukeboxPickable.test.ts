import { describe, expect, it } from 'vitest'
import { books } from '../src/data/books'
import { JUKEBOX, JUKEBOX_OFF, jukeboxAfter, jukeboxFirstIndex, nextPick, type JukeboxState } from '../src/intro/jukebox'
import { jukeboxPickable } from '../src/intro/jukeboxText'

/**
 * 문장(명언 한 줄)이 없는 책은 주크박스가 뽑지 않는다(2026-12-09 편집자 요청).
 * 문장이 없는 권: 16·20·22·29·33·34·35·36·39·44권(같은 날 편집자 결정)
 */
const RANDOMS = Array.from({ length: 200 }, (_, i) => i / 200).concat([0.999999, 1])
const pickable = jukeboxPickable(books)

describe('jukeboxPickable: 뽑을 수 있는 책 = 문장이 있는 책', () => {
  it('실제 목록에서 문장이 없는 열 권만 뽑을 수 없다', () => {
    expect(pickable).toHaveLength(books.length)
    const off = books.filter((_, i) => !pickable[i]).map((b) => b.no)
    expect(off).toEqual([16, 20, 22, 29, 33, 34, 35, 36, 39, 44])
  })

  it('주어진 목록으로 판단한다', () => {
    expect(jukeboxPickable([{ no: 1 }, { no: 2 }], [{ no: 2, text: '문장.', page: '1' }])).toEqual([false, true])
  })
})

describe('jukeboxFirstIndex: 처음 뽑는 책은 20~40권 가운데 문장이 있는 책', () => {
  it('어떤 무작위 값에도 문장이 있는 책이고, 20~40권의 문장 있는 책이 모두 나온다', () => {
    const seen = new Set<number>()
    for (const r of RANDOMS) {
      const index = jukeboxFirstIndex(books.length, r, pickable)
      expect(pickable[index], `${books[index].no}권`).toBe(true)
      expect(books[index].no).toBeGreaterThanOrEqual(JUKEBOX.firstFrom)
      expect(books[index].no).toBeLessThanOrEqual(JUKEBOX.firstTo)
      seen.add(books[index].no)
    }
    const expected = books.filter((b, i) => pickable[i] && b.no >= JUKEBOX.firstFrom && b.no <= JUKEBOX.firstTo).map((b) => b.no)
    expect([...seen].sort((a, b) => a - b)).toEqual(expected)
  })

  it('범위 안에 문장 있는 책이 없으면 범위 밖의 문장 있는 책', () => {
    const only = Array.from({ length: 48 }, (_, i) => i === 5)
    expect(jukeboxFirstIndex(48, 0.3, only)).toBe(5)
  })

  it('뽑을 수 있는 책이 하나도 없으면 전과 같다', () => {
    const none = Array.from({ length: 48 }, () => false)
    expect(jukeboxFirstIndex(48, 0, none)).toBe(jukeboxFirstIndex(48, 0))
  })
})

describe('nextPick: 다음 책도 문장이 있는 책', () => {
  it('어느 책에서 어떤 무작위로 출발해도 문장이 있는 다른 책에 닿고, 권수·방향이 그 책까지의 거리와 맞다', () => {
    for (let current = 0; current < books.length; current++) {
      for (const rs of [0, 0.2, 0.5, 0.8, 0.999999]) {
        for (const side of [0.1, 0.9]) {
          const pick = nextPick(current, books.length, rs, side, pickable)
          expect(pickable[pick.index], `${current}에서 ${pick.index}`).toBe(true)
          expect(pick.index).not.toBe(current)
          expect(pick.steps).toBe(Math.abs(pick.index - current))
          expect(pick.direction).toBe(Math.sign(pick.index - current))
        }
      }
    }
  })

  it('고른 자리의 책에 문장이 있으면 전과 같다', () => {
    for (let current = 0; current < books.length; current++) {
      for (const rs of [0, 0.5, 0.999999]) {
        for (const side of [0.1, 0.9]) {
          const plain = nextPick(current, books.length, rs, side)
          if (pickable[plain.index]) expect(nextPick(current, books.length, rs, side, pickable)).toEqual(plain)
        }
      }
    }
  })

  it('고른 자리에 문장이 없으면 같은 방향의 4~20권 안에서 가장 가까운 문장 있는 책', () => {
    // 10권(순번 9)에서 오른쪽 6권 = 16권(순번 15, 문장 없음) → 같은 방향의 가장 가까운 문장 있는 책은 15권 또는 17권
    const plain = nextPick(9, books.length, (6 - JUKEBOX.spinMin) / (JUKEBOX.spinMax - JUKEBOX.spinMin + 1), 0.9)
    expect(plain.index).toBe(15)
    const pick = nextPick(9, books.length, (6 - JUKEBOX.spinMin) / (JUKEBOX.spinMax - JUKEBOX.spinMin + 1), 0.9, pickable)
    expect(pick.direction).toBe(1)
    expect([14, 16]).toContain(pick.index)
  })
})

describe('jukeboxAfter: tick의 pickable을 따른다', () => {
  const on: JukeboxState = jukeboxAfter(JUKEBOX_OFF, { type: 'on' })

  it('처음 뽑는 책도, 다음 책도 문장이 있는 책', () => {
    for (const r of RANDOMS) {
      const first = jukeboxAfter(on, { type: 'tick', count: books.length, origin: 0, randomSteps: r, randomSide: r, pickable })
      expect(pickable[first.index!], `첫 책 ${first.index}`).toBe(true)
      const dropped: JukeboxState = { ...first, phase: 'drop' }
      const next = jukeboxAfter(dropped, { type: 'tick', count: books.length, origin: 0, randomSteps: r, randomSide: 1 - r, pickable })
      expect(pickable[next.index!], `다음 책 ${next.index}`).toBe(true)
    }
  })
})
