import { describe, expect, it } from 'vitest'
import { books } from '../src/data/books'
import { JUKEBOX, jukeboxLayoutFor } from '../src/intro/jukebox'
import { PEEK_RATIO } from '../src/intro/peek'
import { lineupLeftFor } from '../src/intro/lineup'
import { computeShelfLayout } from '../src/shelf/layout'
import {
  JUKEBOX_LIFT,
  jukeboxCoverPose,
  jukeboxLiftPose,
  jukeboxPulledPose,
  jukeboxSeen,
  jukeboxShiftFor,
  jukeboxSpinEase,
  tweenAt,
} from '../src/shelf3d/jukeboxMotion'
import { cubicBezier, projectPose, type PageView, type Pose6 } from '../src/shelf3d/motion'

/** 웰컴의 주크박스: 3D 서가 장면이 쓰는 순수 계산(줄을 미는 양, 올라온 책의 자세, 올라오고 돌아가는 길) */

const W = 1440
const BOOK_H = 500
const slots = computeShelfLayout(books, 0, { bookHeight: BOOK_H, gap: 27, lineupLeft: lineupLeftFor(W) })

describe('jukeboxShiftFor: 고른 책의 책등 가운데가 뽑는 자리에 오게 줄을 미는 양', () => {
  it('민 뒤에 그 책의 가운데가 뽑는 자리(캔버스 px)에 있다', () => {
    for (const i of [0, 14, 30, books.length - 1]) {
      const shift = jukeboxShiftFor(slots, i, 1180, W)
      // 장면의 가로 좌표는 화면 가운데가 0
      expect(W / 2 + slots[i].x + shift).toBeCloseTo(1180)
    }
  })
  it('뒤쪽 책일수록 줄이 왼쪽으로 더 밀린다(끝 권이 오면 그 오른쪽은 빈다)', () => {
    expect(jukeboxShiftFor(slots, 40, 1180, W)).toBeLessThan(jukeboxShiftFor(slots, 20, 1180, W))
    expect(jukeboxShiftFor(slots, 0, 1180, W)).toBeGreaterThan(0)
  })
  it('없는 순번이면 밀지 않는다', () => {
    expect(jukeboxShiftFor(slots, 999, 1180, W)).toBe(0)
    expect(jukeboxShiftFor([], 0, 1180, W)).toBe(0)
  })
})

describe('tweenAt · jukeboxSpinEase: 정해진 시간에 예시의 SPIN_EASE로 밀린다', () => {
  it('이징은 cubic-bezier(0.45, 0, 0.2, 1)', () => {
    const ease = cubicBezier(0.45, 0, 0.2, 1)
    for (const p of [0, 0.2, 0.5, 0.8, 1]) expect(jukeboxSpinEase(p)).toBeCloseTo(ease(p))
  })
  it('처음에는 출발한 값, 시간이 다 되면 도착한 값이고 그 사이는 이징을 따른다', () => {
    const tween = { from: 100, to: -500, at: 0, ms: 1220 }
    expect(tweenAt(tween, jukeboxSpinEase)).toBe(100)
    expect(tweenAt({ ...tween, at: 1220 }, jukeboxSpinEase)).toBe(-500)
    expect(tweenAt({ ...tween, at: 5000 }, jukeboxSpinEase)).toBe(-500)
    expect(tweenAt({ ...tween, at: 610 }, jukeboxSpinEase)).toBeCloseTo(100 - 600 * jukeboxSpinEase(0.5))
  })
  it('시간이 0이면 바로 도착한 값이다', () => {
    expect(tweenAt({ from: 3, to: 9, at: 0, ms: 0 }, jukeboxSpinEase)).toBe(9)
  })
})

describe('jukeboxSeen: 그만큼 민 줄에서 화면에 걸친 책', () => {
  it('밀지 않으면 1권부터 화면 오른쪽 끝의 책까지다', () => {
    const seen = jukeboxSeen(slots, 0, W / 2)!
    expect(seen.from).toBe(0)
    expect(slots[seen.to].x - slots[seen.to].faceWidth / 2).toBeLessThan(W / 2)
    expect(slots[seen.to + 1].x - slots[seen.to + 1].faceWidth / 2).toBeGreaterThanOrEqual(W / 2)
  })
  it('끝 권을 뽑는 자리에 두면 끝 권까지만 걸친다', () => {
    const last = books.length - 1
    const seen = jukeboxSeen(slots, jukeboxShiftFor(slots, last, 1180, W), W / 2)!
    expect(seen.to).toBe(last)
    expect(seen.from).toBeGreaterThan(0)
  })
  it('화면에 걸친 책이 없으면 null', () => {
    expect(jukeboxSeen(slots, 99999, W / 2)).toBeNull()
  })
})

describe('jukeboxCoverPose: 올라온 책의 앞표지가 상자에 꼭 맞는 자세', () => {
  const view: PageView = { width: W, height: 900, centreY: 1100, bookHeight: BOOK_H }
  const cover = { left: 980, top: 130, width: 400, height: 580 }
  const book = books[14]
  const pose = jukeboxCoverPose(view, cover, book)
  /** 앞표지의 면: 책의 중심에서 두께의 반만큼 앞 */
  const face = { ...pose, z: pose.z + (BOOK_H * book.spineAspect) / 2 }

  it('앞표지가 정면을 본다(돌지도 눕지도 기울지도 않는다)', () => {
    expect(pose.yaw).toBe(0)
    expect(pose.pitch).toBe(0)
    expect(pose.roll).toBe(0)
  })
  it('앞표지의 높이가 상자의 높이로 보이고, 가운데가 상자의 가운데에 보인다', () => {
    const seen = projectPose(view, face)
    expect(seen.height).toBeCloseTo(cover.height)
    expect(seen.x).toBeCloseTo(cover.left + cover.width / 2)
    expect(seen.y).toBeCloseTo(cover.top + cover.height / 2)
  })
  it('상자가 책보다 크면 보는 사람 쪽으로 다가오고, 작으면 물러난다', () => {
    expect(face.z).toBeGreaterThan(0)
    expect(jukeboxCoverPose(view, { ...cover, height: 300 }, book).z).toBeLessThan(0)
  })
})

describe('jukeboxLiftPose: 줄의 책등 ↔ 올라온 앞표지(두 단계. 2026-12-07 편집자 조정: 다 뽑혀 올라온 뒤에 돈다)', () => {
  const H = BOOK_H
  const row: Pose6 = { x: 460, y: 0, z: -170, yaw: Math.PI / 2, pitch: 0, roll: 0 }
  const up: Pose6 = { x: 400, y: 600, z: 60, yaw: 0, pitch: 0, roll: 0 }
  const ease = cubicBezier(0.32, 0.12, 0.2, 1)
  /** 올라올 때: 진행의 45%까지 뽑혀 올라오고 그 뒤에 돈다 / 돌아갈 때: 진행의 50%까지 돌아서고 그 뒤에 내려간다 */
  const UP = { bookHeight: H, split: 0.45 }
  const DOWN = { bookHeight: H, split: 0.5 }
  /** 줄의 윗선(책의 가운데가 y인 책의 위)과 책의 아래 */
  const rowTop = row.y + H / 2
  const bottomOf = (pose: Pose6) => pose.y - H / 2
  const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n)

  it('다 뽑힌 자세: 줄의 자세 그대로(책등) 책 높이보다 조금 더 위로 올라가 있다: 책의 아래가 줄의 윗선보다 위다', () => {
    const pulled = jukeboxPulledPose(row, H)
    expect(JUKEBOX_LIFT.clear).toBeGreaterThan(0)
    expect(pulled).toEqual({ ...row, y: row.y + H * (1 + JUKEBOX_LIFT.clear) })
    expect(bottomOf(pulled)).toBeGreaterThan(rowTop)
  })

  it('올라올 때: 줄의 자세에서 시작해 상자의 자세로 끝난다', () => {
    expect(jukeboxLiftPose(row, up, 0, 'up', UP)).toEqual(row)
    expect(jukeboxLiftPose(row, up, 1, 'up', UP)).toEqual(up)
  })

  it('올라올 때 첫 단계: 책등을 보인 채 곧게 위로만 올라온다(돌지 않고 옆·앞뒤로도 가지 않는다)', () => {
    for (const p of steps(20).map((t) => t * UP.split)) {
      const pose = jukeboxLiftPose(row, up, p, 'up', UP)
      expect(pose.yaw).toBe(row.yaw)
      expect(pose.pitch).toBe(row.pitch)
      expect(pose.roll).toBe(row.roll)
      expect(pose.x).toBe(row.x)
      expect(pose.z).toBe(row.z)
    }
    // 디자인 토큰의 이징(0.32, 0.12, 0.2, 1)으로 올라온다
    const mid = jukeboxLiftPose(row, up, UP.split / 2, 'up', UP)
    expect(mid.y).toBeCloseTo(row.y + H * (1 + JUKEBOX_LIFT.clear) * ease(0.5))
  })

  it('돌기 시작할 때 책의 아래가 줄의 윗선보다 위다: 옆의 책을 뚫지 않는다', () => {
    const atTurn = jukeboxLiftPose(row, up, UP.split, 'up', UP)
    expect(atTurn.yaw).toBeCloseTo(row.yaw)
    expect(bottomOf(atTurn)).toBeGreaterThan(rowTop)
    // 책의 어느 부분이든 줄의 윗선 아래에 있는 동안에는 돌지 않는다
    for (const p of steps(200)) {
      const pose = jukeboxLiftPose(row, up, p, 'up', UP)
      if (bottomOf(pose) < rowTop) expect(pose.yaw).toBe(row.yaw)
    }
    // 돌기 시작한 뒤에는 앞표지 쪽으로 돈다
    expect(jukeboxLiftPose(row, up, 0.7, 'up', UP).yaw).toBeLessThan(row.yaw)
    expect(jukeboxLiftPose(row, up, 0.7, 'up', UP).yaw).toBeGreaterThan(0)
  })

  it('올라올 때 둘째 단계: 다 뽑힌 자세에서 상자의 자세로 돌며 옮겨 간다(같은 이징)', () => {
    const pulled = jukeboxPulledPose(row, H)
    const p = UP.split + (1 - UP.split) * 0.5
    const mid = jukeboxLiftPose(row, up, p, 'up', UP)
    const e = ease(0.5)
    expect(mid.x).toBeCloseTo(pulled.x + (up.x - pulled.x) * e)
    expect(mid.y).toBeCloseTo(pulled.y + (up.y - pulled.y) * e)
    expect(mid.z).toBeCloseTo(pulled.z + (up.z - pulled.z) * e)
    expect(mid.yaw).toBeCloseTo(pulled.yaw + (up.yaw - pulled.yaw) * e)
  })

  it('돌아갈 때는 거꾸로: 책등 쪽으로 다 돌며 줄 위로 간 뒤에 줄로 내려간다', () => {
    expect(jukeboxLiftPose(up, row, 0, 'down', DOWN)).toEqual(up)
    expect(jukeboxLiftPose(up, row, 1, 'down', DOWN)).toEqual(row)
    const turned = jukeboxLiftPose(up, row, DOWN.split, 'down', DOWN)
    expect(turned.yaw).toBeCloseTo(row.yaw)
    expect(turned.x).toBeCloseTo(row.x)
    expect(turned.z).toBeCloseTo(row.z)
    expect(bottomOf(turned)).toBeGreaterThan(rowTop)
    // 책의 아래가 줄의 윗선 아래로 내려간 동안에는 이미 책등이고 곧게 내려간다
    for (const p of steps(200)) {
      const pose = jukeboxLiftPose(up, row, p, 'down', DOWN)
      if (bottomOf(pose) < rowTop) {
        expect(pose.yaw).toBeCloseTo(row.yaw)
        expect(pose.x).toBeCloseTo(row.x)
        expect(pose.z).toBeCloseTo(row.z)
      }
    }
    // 내려가는 단계는 위에서 아래로만 간다
    const a = jukeboxLiftPose(up, row, 0.6, 'down', DOWN)
    const b = jukeboxLiftPose(up, row, 0.9, 'down', DOWN)
    expect(a.y).toBeGreaterThan(b.y)
  })

  it('돌아갈 때 아직 돌지 않은 책(뽑혀 올라오던 중에 떠났다)은 다시 올라가지 않고 그대로 내려간다', () => {
    const rising = jukeboxLiftPose(row, up, UP.split * 0.5, 'up', UP)
    expect(rising.yaw).toBe(row.yaw)
    let last = rising.y
    for (const p of steps(20).slice(1)) {
      const pose = jukeboxLiftPose(rising, row, p, 'down', DOWN)
      expect(pose.y).toBeLessThanOrEqual(last + 1e-9)
      expect(pose.yaw).toBeCloseTo(row.yaw)
      last = pose.y
    }
    expect(jukeboxLiftPose(rising, row, 1, 'down', DOWN)).toEqual(row)
  })

  it('진행이 0~1을 벗어나면 양 끝의 자세다', () => {
    expect(jukeboxLiftPose(row, up, -1, 'up', UP)).toEqual(row)
    expect(jukeboxLiftPose(row, up, 2, 'up', UP)).toEqual(up)
  })

  it('단계를 나누는 자리가 0이나 1이어도 양 끝과 사이의 자세가 유한하다', () => {
    for (const split of [0, 1]) {
      for (const p of [0, 0.3, 0.7, 1]) {
        const pose = jukeboxLiftPose(row, up, p, 'up', { bookHeight: H, split })
        for (const n of Object.values(pose)) expect(Number.isFinite(n)).toBe(true)
      }
    }
  })
})

describe('올라오는 길 전체: 실제 화면 크기의 배치에서 옆의 책을 뚫지 않는다', () => {
  const SIZES: [number, number, number][] = [
    [1910, 900, 60],
    [1920, 1080, 73],
    [1440, 900, 60],
    [1280, 720, 48],
    [1024, 768, 52],
  ]
  const book = books[26]

  it.each(SIZES)('%i×%i: 돌아 있는 동안 책은 줄의 윗선 위에 있거나 줄보다 앞에 나와 있다. 내려갈 때도 같다', (width, height, peek) => {
    const H = peek / PEEK_RATIO
    const layout = jukeboxLayoutFor({ width, height, peek, coverAspect: books[0].coverAspect, lockupWidth: 552, lockupHeight: 255 })
    // 줄의 책: 책등이 앞(z = 0)을 보고 앞표지의 폭만큼 뒤로 뻗어 있다. 줄의 윗선은 화면 아래에서 비치는 높이만큼 위
    const view: PageView = { width, height, centreY: height - peek + H / 2, bookHeight: H }
    const coverW = H * book.coverAspect
    const thick = H * book.spineAspect
    const row: Pose6 = { x: layout.slotX - width / 2, y: 0, z: -coverW / 2, yaw: Math.PI / 2, pitch: 0, roll: 0 }
    const placed = jukeboxCoverPose(view, layout.cover, book)
    const rowTop = H / 2
    /** 돈 책에서 가장 뒤로 뻗은 자리(z) */
    const backOf = (pose: Pose6) => pose.z - (coverW / 2) * Math.abs(Math.sin(pose.yaw)) - (thick / 2) * Math.abs(Math.cos(pose.yaw))
    const clear = (pose: Pose6) => pose.y - H / 2 >= rowTop - 1 || backOf(pose) >= 0
    const turnedAway = (pose: Pose6) => Math.abs(pose.yaw - row.yaw) > 1e-6

    const up = { bookHeight: H, split: JUKEBOX.pullMs / JUKEBOX.liftMs }
    const down = { bookHeight: H, split: 1 - JUKEBOX.sinkMs / JUKEBOX.dropMs }
    for (let i = 0; i <= 400; i++) {
      const rising = jukeboxLiftPose(row, placed, i / 400, 'up', up)
      if (turnedAway(rising)) expect(clear(rising), `올라올 때 ${i / 400}`).toBe(true)
      const sinking = jukeboxLiftPose(placed, row, i / 400, 'down', down)
      if (turnedAway(sinking)) expect(clear(sinking), `내려갈 때 ${i / 400}`).toBe(true)
    }
    // 돌기 시작하는 순간: 책등 그대로, 책 전체가 줄의 윗선 위
    const atTurn = jukeboxLiftPose(row, placed, up.split, 'up', up)
    expect(atTurn.yaw).toBeCloseTo(row.yaw)
    expect(atTurn.y - H / 2).toBeGreaterThan(rowTop)
  })
})
