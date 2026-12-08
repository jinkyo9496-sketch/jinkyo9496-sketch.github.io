import { describe, expect, it } from 'vitest'
import { books } from '../src/data/books'
import {
  JUKEBOX,
  JUKEBOX_BOTTOM_GAP,
  JUKEBOX_CONTROLS,
  JUKEBOX_LOCKUP_SCALE,
  jukeboxFirstIndex,
  jukeboxLayoutFor,
  jukeboxStayMs,
  jukeboxTypeMs,
  nextPick,
  quoteChars,
  spinMs,
  typedChars,
} from '../src/intro/jukebox'
import { movedLogoBox } from '../src/intro/logoFlight'

/** 0~1의 무작위 값을 촘촘히: 양 끝(0, 1)과 경계 바로 앞뒤를 포함한다 */
const RANDOMS = [0, 1e-9, ...Array.from({ length: 199 }, (_, i) => (i + 1) / 200), 0.4999999, 0.5, 0.999999, 1]
const SIDES = [0, 0.25, 0.4999999, 0.5, 0.75, 0.999999, 1]

describe('JUKEBOX: 박자', () => {
  it('예시(prototype/intro-jukebox.html)의 값에서 시작해 편집자가 조정했다(2026-12-07: 두 단계로 올라오고 내려간다, 타이핑, 처음 뽑는 책)', () => {
    expect(JUKEBOX).toEqual({
      startAt: 2300,
      spinBaseMs: 900,
      spinPerBookMs: 80,
      spinMin: 4,
      spinMax: 20,
      firstFrom: 20,
      firstTo: 40,
      pullMs: 500,
      turnMs: 600,
      liftMs: 1100,
      typeCharMs: 40,
      holdMs: 3600,
      outMs: 260,
      backMs: 400,
      sinkMs: 400,
      dropMs: 800,
    })
    expect(JUKEBOX_LOCKUP_SCALE).toBe(0.62)
  })

  it('올라오는 시간 = 뽑혀 올라오기 + 돌며 놓이기, 돌아가는 시간 = 돌아서기 + 내려가기', () => {
    expect(JUKEBOX.liftMs).toBe(JUKEBOX.pullMs + JUKEBOX.turnMs)
    expect(JUKEBOX.dropMs).toBe(JUKEBOX.backMs + JUKEBOX.sinkMs)
  })

  it('spinMs: 도는 시간 = 900ms + 권수 × 80ms(4권 1220ms ~ 20권 2500ms)', () => {
    expect(spinMs(4)).toBe(1220)
    expect(spinMs(20)).toBe(2500)
    expect(spinMs(0)).toBe(900)
  })

  it('spinMs: 20권 넘게 떨어진 책(처음 뽑는 책)도 20권의 시간을 넘지 않는다', () => {
    expect(spinMs(21)).toBe(2500)
    expect(spinMs(39)).toBe(2500)
    expect(spinMs(-3)).toBe(900)
  })
})

describe('문장의 타이핑과 머무는 시간(2026-12-07 편집자 조정)', () => {
  it('글자 간격은 35~45ms 사이의 이름 있는 값이다', () => {
    expect(JUKEBOX.typeCharMs).toBeGreaterThanOrEqual(35)
    expect(JUKEBOX.typeCharMs).toBeLessThanOrEqual(45)
  })

  it('quoteChars: 빈칸을 포함한 글자 수. 문장이 없으면 0', () => {
    expect(quoteChars('삶은 길다.')).toBe(6)
    expect(quoteChars('')).toBe(0)
    expect(quoteChars(null)).toBe(0)
    expect(quoteChars(undefined)).toBe(0)
  })

  it('타이핑 시간 = 글자 수 × 간격, 머무는 시간 = 타이핑 시간 + holdMs: 문장이 길수록 오래 머문다', () => {
    expect(jukeboxTypeMs(50)).toBe(50 * JUKEBOX.typeCharMs)
    expect(jukeboxTypeMs(0)).toBe(0)
    expect(jukeboxStayMs(0)).toBe(JUKEBOX.holdMs)
    expect(jukeboxStayMs(50)).toBe(50 * JUKEBOX.typeCharMs + JUKEBOX.holdMs)
    expect(jukeboxStayMs(87)).toBeGreaterThan(jukeboxStayMs(19))
  })

  it('typedChars: 시작하자마자 첫 글자, 간격마다 한 글자씩, 타이핑 시간이 지나면 모두', () => {
    const ms = JUKEBOX.typeCharMs
    expect(typedChars(0, 10)).toBe(1)
    expect(typedChars(ms - 1, 10)).toBe(1)
    expect(typedChars(ms, 10)).toBe(2)
    expect(typedChars(ms * 4.5, 10)).toBe(5)
    expect(typedChars(jukeboxTypeMs(10), 10)).toBe(10)
    expect(typedChars(999999, 10)).toBe(10)
    expect(typedChars(0, 0)).toBe(0)
    expect(typedChars(-5, 10)).toBe(0)
  })
})

describe('jukeboxFirstIndex: 처음 뽑는 책은 20~40권 가운데(2026-12-07 편집자 조정)', () => {
  it('48권: 어떤 무작위 값에도 20권~40권(순번 19~39)이고, 그 스물한 권이 모두 나온다', () => {
    const seen = new Set<number>()
    for (const r of RANDOMS) {
      const index = jukeboxFirstIndex(48, r)
      expect(index).toBeGreaterThanOrEqual(19)
      expect(index).toBeLessThanOrEqual(39)
      seen.add(index)
    }
    expect([...seen].sort((a, b) => a - b)).toEqual(Array.from({ length: 21 }, (_, i) => i + 19))
    expect(jukeboxFirstIndex(48, 0)).toBe(19)
    expect(jukeboxFirstIndex(48, 0.999999)).toBe(39)
    expect(jukeboxFirstIndex(48, 1)).toBe(39)
  })

  it('실제 책 목록에서도 권 번호 20~40의 책이다', () => {
    for (const r of RANDOMS) {
      const no = books[jukeboxFirstIndex(books.length, r)].no
      expect(no).toBeGreaterThanOrEqual(JUKEBOX.firstFrom)
      expect(no).toBeLessThanOrEqual(JUKEBOX.firstTo)
    }
  })

  it('책이 더 늘어도(60권) 범위는 20~40권 그대로다', () => {
    expect(jukeboxFirstIndex(60, 0)).toBe(19)
    expect(jukeboxFirstIndex(60, 1)).toBe(39)
  })

  it('책이 40권보다 적으면 20권부터 마지막 권까지에서 고른다', () => {
    expect(jukeboxFirstIndex(30, 0)).toBe(19)
    expect(jukeboxFirstIndex(30, 1)).toBe(29)
    expect(jukeboxFirstIndex(20, 0.5)).toBe(19)
  })

  it('책이 20권보다 적으면 가운데 책, 책이 없으면 0', () => {
    expect(jukeboxFirstIndex(19, 0.9)).toBe(9)
    expect(jukeboxFirstIndex(10, 0)).toBe(4)
    expect(jukeboxFirstIndex(1, 0.5)).toBe(0)
    expect(jukeboxFirstIndex(0, 0.5)).toBe(0)
  })

  it('늘 책 안의 순번이다(0~60권 전수)', () => {
    for (let count = 1; count <= 60; count += 1) {
      for (const r of [0, 0.3, 0.6, 0.999999, 1]) {
        const index = jukeboxFirstIndex(count, r)
        expect(Number.isInteger(index)).toBe(true)
        expect(index).toBeGreaterThanOrEqual(0)
        expect(index).toBeLessThan(count)
      }
    }
  })
})


describe('nextPick: 다음에 뽑을 책', () => {
  it('48권: 어떤 지금 책·무작위 값에도 서가 안(0~47)의 다른 책이고 4~20권 떨어져 있다', () => {
    const count = 48
    const seen = new Set<number>()
    for (let current = 0; current < count; current += 1) {
      for (const r of RANDOMS) {
        for (const side of SIDES) {
          const pick = nextPick(current, count, r, side)
          expect(Number.isInteger(pick.index)).toBe(true)
          expect(pick.index).toBeGreaterThanOrEqual(0)
          expect(pick.index).toBeLessThanOrEqual(count - 1)
          expect(pick.index).not.toBe(current)
          expect(pick.steps).toBeGreaterThanOrEqual(4)
          expect(pick.steps).toBeLessThanOrEqual(20)
          expect(Math.abs(pick.direction)).toBe(1)
          expect(pick.index).toBe(current + pick.direction * pick.steps)
          seen.add(pick.steps)
        }
      }
    }
    // 4~20권이 모두 나온다(고르게: 무작위 값의 구간이 권수 17가지로 나뉜다)
    expect([...seen].sort((a, b) => a - b)).toEqual(Array.from({ length: 17 }, (_, i) => i + 4))
  })

  it('실제 권수(books.length)에서도 같은 성질을 지킨다', () => {
    const count = books.length
    for (let current = 0; current < count; current += 1) {
      for (const r of RANDOMS) {
        for (const side of SIDES) {
          const pick = nextPick(current, count, r, side)
          expect(pick.index).toBeGreaterThanOrEqual(0)
          expect(pick.index).toBeLessThanOrEqual(count - 1)
          expect(pick.index).not.toBe(current)
        }
      }
    }
  })

  it('권수: 첫 무작위 값 0이면 4권, 1에 가까우면 20권(1이어도 20권을 넘지 않는다)', () => {
    expect(nextPick(24, 48, 0, 0.9).steps).toBe(4)
    expect(nextPick(24, 48, 0.999999, 0.9).steps).toBe(20)
    expect(nextPick(24, 48, 1, 0.9).steps).toBe(20)
    expect(nextPick(24, 48, 0.5, 0.9).steps).toBe(12)
  })

  it('방향: 둘째 무작위 값이 0.5 미만이면 왼쪽(번호가 작은 쪽), 이상이면 오른쪽', () => {
    expect(nextPick(24, 48, 0, 0.2)).toEqual({ index: 20, steps: 4, direction: -1 })
    expect(nextPick(24, 48, 0, 0.5)).toEqual({ index: 28, steps: 4, direction: 1 })
  })

  it('그 방향으로 그만큼 갈 수 없으면 반대쪽으로 간다(서가는 한 줄이라 감기지 않는다)', () => {
    // 1권(순번 0)에서 왼쪽은 없다
    expect(nextPick(0, 48, 0, 0.2)).toEqual({ index: 4, steps: 4, direction: 1 })
    // 마지막 권에서 오른쪽은 없다
    expect(nextPick(47, 48, 0, 0.8)).toEqual({ index: 43, steps: 4, direction: -1 })
    // 왼쪽에 10권이 있지만 20권은 못 간다
    expect(nextPick(10, 48, 1, 0.2)).toEqual({ index: 30, steps: 20, direction: 1 })
    // 딱 맞게 끝에 닿는 것은 간다
    expect(nextPick(20, 48, 1, 0.2)).toEqual({ index: 0, steps: 20, direction: -1 })
    expect(nextPick(27, 48, 1, 0.8)).toEqual({ index: 47, steps: 20, direction: 1 })
  })

  describe('책이 적어 4~20권을 지킬 수 없을 때', () => {
    it('어느 쪽으로도 그만큼 못 가면 더 멀리 갈 수 있는 쪽의 끝까지 간다(같으면 무작위로 고른 쪽)', () => {
      // 10권, 가운데(순번 5)에서 20권: 왼쪽 5칸·오른쪽 4칸 → 왼쪽 끝
      expect(nextPick(5, 10, 1, 0.8)).toEqual({ index: 0, steps: 5, direction: -1 })
      // 5권 미만: 3권의 첫 권에서는 오른쪽 끝(2칸)
      expect(nextPick(0, 3, 0, 0.2)).toEqual({ index: 2, steps: 2, direction: 1 })
      // 3권의 가운데: 양쪽 1칸씩 → 무작위로 고른 쪽
      expect(nextPick(1, 3, 0, 0.2)).toEqual({ index: 0, steps: 1, direction: -1 })
      expect(nextPick(1, 3, 0, 0.8)).toEqual({ index: 2, steps: 1, direction: 1 })
    })

    it('2권 이상이면 늘 서가 안의 다른 책이다(2~30권 전수)', () => {
      for (let count = 2; count <= 30; count += 1) {
        for (let current = 0; current < count; current += 1) {
          for (const r of [0, 0.3, 0.6, 0.999999, 1]) {
            for (const side of SIDES) {
              const pick = nextPick(current, count, r, side)
              expect(pick.index).toBeGreaterThanOrEqual(0)
              expect(pick.index).toBeLessThanOrEqual(count - 1)
              expect(pick.index).not.toBe(current)
              expect(pick.steps).toBeGreaterThanOrEqual(1)
              expect(pick.steps).toBeLessThanOrEqual(20)
              expect(pick.index).toBe(current + pick.direction * pick.steps)
            }
          }
        }
      }
    })

    it('한 권뿐이거나 책이 없으면 제자리다(돈 권수 0, 방향 0)', () => {
      expect(nextPick(0, 1, 0.5, 0.5)).toEqual({ index: 0, steps: 0, direction: 0 })
      expect(nextPick(0, 0, 0.5, 0.5)).toEqual({ index: 0, steps: 0, direction: 0 })
    })
  })
})

/** 예시를 브라우저에서 잰 값의 조건: 로고 묶음의 원래 크기 552×255, 표지 비율은 1권 */
const LOCKUP = { lockupWidth: 552, lockupHeight: 255 }
const layout = (width: number, height: number, peek: number) =>
  jukeboxLayoutFor({ width, height, peek, coverAspect: books[0].coverAspect, ...LOCKUP })
/** 실측값과 ±1px */
const near = (actual: number, measured: number) => expect(Math.abs(actual - measured)).toBeLessThanOrEqual(1)

const SIZES: [number, number, number][] = [
  [1910, 900, 60],
  [1440, 900, 60],
  [1280, 720, 48],
  [1024, 768, 52],
  [1920, 1080, 73],
]

describe('jukeboxLayoutFor: 기준선 넷의 배치', () => {
  it("아랫선 위에 비워 두는 자리(예시의 '예시 화면' 줄)는 이름 있는 상수다", () => {
    expect(JUKEBOX_BOTTOM_GAP).toBe(56)
    expect(layout(1910, 900, 60).bottomMax).toBe(900 - 60 - JUKEBOX_BOTTOM_GAP)
  })

  it('1910×900(비치는 높이 60): 예시의 실측값과 ±1px', () => {
    const l = layout(1910, 900, 60)
    // 로고 묶음 57,126(2026-12-07 편집자 조정: 맨 윗선 41에서 앞표지의 윗선 126으로 내렸다)
    near(l.away.x, 57)
    near(l.away.y, 126)
    // 도서명·돌린 글의 위 41
    near(l.textTop, 41)
    // 앞표지 1330,126 ~ 1778,784
    near(l.coverLeft, 1330)
    near(l.coverTop, 126)
    near(l.coverLeft + l.coverW, 1778)
    near(l.coverTop + l.coverH, 784)
    // 문장 왼쪽 524 + 폭의 1%(2026-12-07 편집자 조정: 살짝 오른쪽으로) · 위 126
    near(l.quote.left, 524 + 19.1)
    near(l.quote.top, 126)
    // 영상 57,547 ~ 479,784
    near(l.video.left, 57)
    near(l.video.top, 547)
    near(l.video.left + l.video.width, 479)
    near(l.video.top + l.video.height, 784)
    // 좌우 여백 57
    near(l.margin, 57)
    near(l.edge, 57)
  })

  it.each([
    // 폭, 높이, 비치는 높이, 윗선, 앞표지 위, 영상 오른쪽, 문장 왼쪽(옮기기 전), 아랫선, 여백
    [1440, 900, 60, 41, 118, 385, 430, 731, 43],
    [1280, 720, 48, 32, 97, 381, 417, 616, 38],
    [1024, 768, 52, 35, 96, 373, 411, 532, 31],
    [1920, 1080, 73, 49, 146, 471, 525, 951, 58],
  ])('%i×%i(비치는 높이 %i): 예시의 실측값과 ±1px', (width, height, peek, top, coverTop, videoRight, quoteLeft, baseLine, margin) => {
    const l = layout(width, height, peek)
    near(l.textTop, top)
    near(l.coverTop, coverTop)
    near(l.video.left + l.video.width, videoRight)
    // 문장의 왼쪽은 예시의 자리에서 폭의 1%만큼 오른쪽이다(2026-12-07 편집자 조정)
    near(l.quote.left, quoteLeft + width * 0.01)
    near(l.baseLine, baseLine)
    near(l.margin, margin)
  })

  it.each(SIZES)('%i×%i: 네 기준선과 하나의 간격', (width, height, peek) => {
    const l = layout(width, height, peek)
    // 둘째 윗선: 문장의 위 = 앞표지의 위 = 로고 묶음의 위(2026-12-07 편집자 조정: 로고를 맨 윗선에서 앞표지의 윗선으로 내렸다)
    expect(l.quote.top).toBe(l.coverTop)
    expect(l.away.y).toBe(l.coverTop)
    expect(l.away.y).toBeGreaterThan(l.textTop)
    // 가운데 세로선: 영상의 오른쪽 + 간격 + 폭의 1% = 문장의 왼쪽 = 편집자의 한 마디의 왼쪽
    expect(l.video.left + l.video.width + l.coverGap + width * 0.01).toBeCloseTo(l.quote.left)
    expect(l.note.left).toBe(l.quote.left)
    // 아랫선: 영상의 아래 = 앞표지의 아래
    expect(l.video.top + l.video.height).toBeCloseTo(l.coverTop + l.coverH)
    expect(l.baseLine).toBeCloseTo(l.coverTop + l.coverH)
    // 앞표지 ↔ 돌린 글 = 도서명 ↔ 앞표지 = coverGap
    const sideLeft = width - l.edge - l.sideW
    expect(sideLeft - (l.coverLeft + l.coverW)).toBeCloseTo(l.coverGap)
    expect(l.coverTop - (l.textTop + l.titleSize * 1.15)).toBeCloseTo(l.coverGap)
    // 좌우 여백이 같다: 왼쪽은 로고 묶음·영상, 오른쪽은 돌린 글
    expect(l.edge).toBe(l.margin)
    expect(l.away.x).toBe(l.margin)
    expect(l.video.left).toBe(l.margin)
  })

  it.each(SIZES)('%i×%i: 앞표지는 표지 비율을 지키고 아랫선·책 줄을 넘지 않는다', (width, height, peek) => {
    const l = layout(width, height, peek)
    expect(l.coverW / l.coverH).toBeCloseTo(books[0].coverAspect)
    expect(l.baseLine).toBeLessThanOrEqual(l.bottomMax + 1e-9)
    expect(l.titleRight).toBeCloseTo(l.coverLeft + l.coverW)
    expect(l.slotX).toBeCloseTo(l.coverLeft + l.coverW / 2)
    // 영상은 16:9이고 줄어든 로고 묶음의 아래에 놓인다
    expect(l.video.width / l.video.height).toBeCloseTo(16 / 9)
    expect(l.video.top).toBeGreaterThanOrEqual(l.away.y + l.lockH + l.coverGap - 1e-9)
  })

  it.each(SIZES)('%i×%i: 큰 로고가 헤더로 날아가는 출발 자리도 내려간 자리를 따른다(로고 묶음의 왼쪽 위 = 앞표지의 윗선)', (width, height, peek) => {
    const l = layout(width, height, peek)
    // 가운데에 있을 때의 묶음(왼쪽 위 444,280)과 그 안의 큰 로고(묶음의 맨 위)
    const lockup = { left: 444, top: 280 }
    const big = { left: 444, top: 280, width: 552 }
    const moved = movedLogoBox(big, lockup, { x: l.away.x, y: l.away.y, scale: JUKEBOX_LOCKUP_SCALE })
    expect(moved.left).toBeCloseTo(l.margin)
    expect(moved.top).toBeCloseTo(l.coverTop)
    expect(moved.width).toBeCloseTo(552 * JUKEBOX_LOCKUP_SCALE)
  })

  it('로고 묶음은 62%로 줄어든 크기로 잰다', () => {
    const l = layout(1910, 900, 60)
    expect(l.lockW).toBeCloseTo(552 * 0.62)
    expect(l.lockH).toBeCloseTo(255 * 0.62)
    expect(l.lockRight).toBeCloseTo(l.away.x + l.lockW)
  })

  it('문장의 자리: 넓은 화면에서는 양옆을 넉넉히 띄우고, 좁으면 간격(coverGap)만 띄운다(왼쪽은 거기에 폭의 1%를 더한다)', () => {
    const wide = layout(1910, 900, 60)
    expect(wide.roomy).toBe(true)
    expect(wide.qLeft).toBeCloseTo(wide.lockRight + 1910 * 0.065 + 1910 * 0.01)
    expect(wide.qRight).toBeCloseTo(wide.coverLeft - 1910 * 0.063)
    const narrow = layout(1024, 768, 52)
    expect(narrow.roomy).toBe(false)
    expect(narrow.qLeft).toBeCloseTo(narrow.lockRight + narrow.coverGap + 1024 * 0.01)
    expect(narrow.qRight).toBeCloseTo(narrow.coverLeft - narrow.coverGap)
    // 문장 상자: 왼쪽·오른쪽 사이, 둘째 윗선부터 편집자의 한 마디(= 영상의 위)에서 간격만큼 위까지
    for (const l of [wide, narrow]) {
      expect(l.quote).toEqual({ left: l.qLeft, top: l.coverTop, width: l.qRight - l.qLeft, height: l.video.top - l.coverGap - l.coverTop })
    }
  })

  it('문장의 왼쪽 선은 폭의 1%만큼 오른쪽으로 옮긴 자리다(좁은 화면에서도 같은 규칙). 영상의 오른쪽은 그대로다', () => {
    const wide = layout(1910, 900, 60)
    expect(wide.qLeft).toBeCloseTo(wide.lockRight + 1910 * 0.065 + 1910 * 0.01)
    expect(wide.video.left + wide.video.width).toBeCloseTo(wide.lockRight + 1910 * 0.065 - wide.coverGap)
    const narrow = layout(1024, 768, 52)
    expect(narrow.qLeft).toBeCloseTo(narrow.lockRight + narrow.coverGap + 1024 * 0.01)
    expect(narrow.video.left + narrow.video.width).toBeCloseTo(narrow.lockRight)
  })

  it.each(SIZES)('%i×%i: 로고 묶음은 앞표지의 윗선에서 시작하고, 그 아래가 영상의 위와 겹치지 않는다(사이에 간격)', (width, height, peek) => {
    const l = layout(width, height, peek)
    expect(l.away).toEqual({ x: l.margin, y: l.coverTop })
    const lockBottom = l.away.y + l.lockH
    expect(l.video.top - lockBottom).toBeGreaterThanOrEqual(l.coverGap - 1e-9)
    // 영상은 여전히 쓸 만한 크기다(로고를 내려도 폭이 줄지 않는다: 다섯 화면 모두 폭이 가운데 세로선에 닿는다)
    expect(l.video.left + l.video.width).toBeCloseTo(l.qLeft - width * 0.01 - l.coverGap)
  })

  it.each(SIZES)('%i×%i: 편집자의 한 마디 상자는 왼쪽·오른쪽이 문장과 같고 위·아래가 영상과 같다. 문장 상자는 그 위에서 간격만큼 떨어져 끝난다', (width, height, peek) => {
    const l = layout(width, height, peek)
    expect(l.note).toEqual({ left: l.qLeft, top: l.video.top, width: l.qRight - l.qLeft, height: l.video.height })
    expect(l.note.top + l.note.height).toBeCloseTo(l.baseLine)
    expect(l.note.left + l.note.width).toBeCloseTo(l.quote.left + l.quote.width)
    expect(l.quote.top + l.quote.height + l.coverGap).toBeCloseTo(l.note.top)
    // 문장 상자는 적어도 문장 세 줄(줄 높이 1.36)이 들어가는 높이다
    expect(l.quote.height).toBeGreaterThan(l.quoteSize * 1.36 * 3)
    expect(l.quote.width).toBeGreaterThan(0)
  })

  it('글자 크기: 돌린 글·도서명·문장은 폭과 높이 가운데 작은 쪽을 따른다', () => {
    const l = layout(1910, 900, 60)
    expect(l.subSize).toBeCloseTo(Math.min(1910 * 0.0125, 900 * 0.026))
    expect(l.sideW).toBeCloseTo(l.subSize * 1.25)
    expect(l.titleSize).toBeCloseTo(Math.min(1910 * 0.0195, 900 * 0.039))
    expect(l.quoteSize).toBeCloseTo(Math.min(1910 * 0.0245, 900 * 0.051))
    const tall = layout(1024, 768, 52)
    expect(tall.quoteSize).toBeCloseTo(1024 * 0.0245)
  })

  it('세로로 긴 화면: 앞표지의 폭을 화면 폭의 29%로 막고 아랫선을 앞표지의 아래로 올린다', () => {
    const l = layout(1024, 768, 52)
    expect(l.coverW).toBeCloseTo(1024 * 0.29)
    expect(l.baseLine).toBeLessThan(l.bottomMax)
  })
})

describe('jukeboxLayoutFor: 조작부(일시정지 · 다음)의 자리(2026-12-08 편집자 요청)', () => {
  it('누르는 영역은 44px, 일시정지 그림은 문장 카드의 삼각형과 같은 11×14px이다', () => {
    expect(JUKEBOX_CONTROLS).toMatchObject({ hit: 44, glyphW: 11, glyphH: 14 })
  })

  it.each(SIZES)('%i×%i: 아래 끝은 편집자의 한 마디의 윗선, 일시정지 그림의 왼쪽 끝은 문장의 시작선이다', (w, h, peek) => {
    const l = layout(w, h, peek)
    const c = l.controls
    expect(c.top + c.height).toBeCloseTo(l.note.top)
    // 버튼(누르는 영역)의 가운데에 놓인 그림의 왼쪽 끝 = 문장·한 마디의 왼쪽 선: 누르는 영역의 여백만큼 왼쪽으로 붙인다
    expect(c.left + (JUKEBOX_CONTROLS.hit - JUKEBOX_CONTROLS.glyphW) / 2).toBeCloseTo(l.quote.left)
  })

  it.each([...SIZES, [1280, 800, 53], [1000, 700, 46], [900, 600, 40]] as [number, number, number][])(
    '%i×%i: 문장 상자와 한 마디 사이의 간격 안에 든다: 문장·한 마디·영상·로고 묶음과 겹치지 않는다',
    (w, h, peek) => {
      const l = layout(w, h, peek)
      const c = l.controls
      // 높이는 44px이되 간격(coverGap)이 그보다 좁으면 간격만큼: 긴 문장이 버튼 위에 얹히지 않는다
      expect(c.height).toBeCloseTo(Math.min(JUKEBOX_CONTROLS.hit, l.coverGap))
      expect(c.top).toBeGreaterThanOrEqual(l.quote.top + l.quote.height - 1e-6)
      // 그림(14px)은 줄어든 높이에도 든다
      expect(c.height).toBeGreaterThan(JUKEBOX_CONTROLS.glyphH)
      // 왼쪽으로: 영상의 오른쪽 끝과 줄어든 로고 묶음의 오른쪽 끝을 넘지 않는다
      expect(c.left).toBeGreaterThan(l.video.left + l.video.width)
      expect(c.left).toBeGreaterThan(l.lockRight)
      // 오른쪽으로: 버튼 둘(44px + `다음`)이 문장 상자 안에 넉넉히 든다
      expect(c.left + JUKEBOX_CONTROLS.hit * 3).toBeLessThan(l.quote.left + l.quote.width)
    },
  )
})
