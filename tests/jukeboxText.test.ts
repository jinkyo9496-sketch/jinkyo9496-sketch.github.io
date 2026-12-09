import { describe, expect, it } from 'vitest'
import { affiliations } from '../src/data/affiliations'
import { books } from '../src/data/books'
import { contrastRatio, INK, MIN_CONTRAST } from '../src/data/colorMath'
import { quotes } from '../src/data/quotes'
import { shelfTintFor } from '../src/data/shelfTint'
import { editorNotes } from '../src/data/editorNotes'
import { JUKEBOX, jukeboxLayoutFor, jukeboxPlayerBox } from '../src/intro/jukebox'
import {
  JUKEBOX_NOTE,
  JUKEBOX_QUOTE_MIN_PX,
  JUKEBOX_TEXT,
  fitOneLine,
  jukeboxByline,
  jukeboxNoteFor,
  jukeboxNoteSize,
  jukeboxQuoteFor,
  jukeboxTextVars,
  noteHeightAt,
  noteLineCount,
  shrinkToFit,
} from '../src/intro/jukeboxText'

/** 웰컴의 주크박스(슬라이스 5): 글의 순수 계산 */

describe('jukeboxQuoteFor: 그 책의 한 줄', () => {
  it('그 권의 문장 가운데 하나를 무작위 값으로 고른다', () => {
    const mine = quotes.filter((q) => q.no === 15)
    expect(mine.length).toBeGreaterThan(1)
    expect(jukeboxQuoteFor(15, 0)).toBe(mine[0].lines!.join('\n'))
    expect(jukeboxQuoteFor(15, 0.999)).toBe(mine.at(-1)!.lines!.join('\n'))
    // 1이 와도 목록을 넘지 않는다
    expect(jukeboxQuoteFor(15, 1)).toBe(mine.at(-1)!.lines!.join('\n'))
  })

  it('문장이 없는 권이면 null', () => {
    expect(jukeboxQuoteFor(999, 0.5)).toBeNull()
    expect(jukeboxQuoteFor(1, 0.5, [])).toBeNull()
  })

  it('문장이 없는 권은 편집자가 정한 열 권뿐이다(2026-12-09: 뽑을 문장이 없는 책으로 둔다)', () => {
    const empty = books.filter((book) => jukeboxQuoteFor(book.no, 0.5) === null).map((book) => book.no)
    expect(empty).toEqual([16, 20, 22, 29, 33, 34, 35, 36, 39, 44])
  })
})

describe('jukeboxByline: 소속과 저자', () => {
  it('소속 뒤에 저자 이름을 잇는다. "지음"은 붙이지 않는다', () => {
    expect(jukeboxByline(books[0])).toBe(`${affiliations[1]} ${books[0].author}`)
    expect(jukeboxByline(books[0])).not.toContain('지음')
  })

  it('소속이 없으면 저자 이름만', () => {
    expect(jukeboxByline({ no: 999, author: '아무개' })).toBe('아무개')
  })
})

describe('fitOneLine: 한 줄이 자리를 넘으면 넘지 않게 줄인다', () => {
  it('자리에 들면 그대로, 넘으면 넘는 비율만큼 줄인다', () => {
    expect(fitOneLine(28, 400, 300)).toBe(28)
    expect(fitOneLine(28, 400, 400)).toBe(28)
    expect(fitOneLine(28, 400, 800)).toBe(14)
  })

  it('잴 수 없으면(0) 그대로', () => {
    expect(fitOneLine(28, 400, 0)).toBe(28)
  })
})

describe('shrinkToFit: 문장이 상자를 넘으면 5%씩 줄인다', () => {
  it('들 때까지 5%씩 줄인다', () => {
    const tried: number[] = []
    const size = shrinkToFit(40, (s) => {
      tried.push(s)
      return s <= 35
    })
    expect(size).toBeCloseTo(40 * 0.95 ** 3, 6)
    expect(tried[0]).toBe(40)
    expect(tried[1]).toBeCloseTo(38, 6)
  })

  it('처음부터 들면 그대로', () => {
    expect(shrinkToFit(40, () => true)).toBe(40)
  })

  it('끝내 들지 않아도 15px 아래로는 줄이지 않는다', () => {
    expect(JUKEBOX_QUOTE_MIN_PX).toBe(15)
    const size = shrinkToFit(40, () => false)
    expect(size).toBeLessThanOrEqual(15)
    expect(size).toBeGreaterThan(15 * 0.95 - 1e-9)
  })
})

describe('JUKEBOX_TEXT: 글이 놓이는 박자(2026-12-07 편집자 조정: 책이 앞표지로 돌아 놓이는 것에 맞춘다)', () => {
  it('도서명·돌린 글·편집자의 한 마디·영상은 책이 다 뽑힌 뒤(돌기 시작할 때)부터 나타나 책이 놓일 때까지 다 나타난다', () => {
    expect(JUKEBOX_TEXT).toEqual({
      titleAt: 500,
      titleMs: 600,
      sideAt: 500,
      sideMs: 600,
      fadeAt: 500,
      fadeMs: 460,
      fadeStep: 140,
    })
    // 책이 다 뽑히기 전에는 아무것도 나오지 않는다
    for (const at of [JUKEBOX_TEXT.titleAt, JUKEBOX_TEXT.sideAt, JUKEBOX_TEXT.fadeAt]) expect(at).toBeGreaterThanOrEqual(JUKEBOX.pullMs)
    // 책이 놓일 때(liftMs)에는 다 나와 있다: 도서명, 돌린 글, 편집자의 한 마디, 그보다 한 박자 뒤의 영상
    expect(JUKEBOX_TEXT.titleAt + JUKEBOX_TEXT.titleMs).toBeLessThanOrEqual(JUKEBOX.liftMs)
    expect(JUKEBOX_TEXT.sideAt + JUKEBOX_TEXT.sideMs).toBeLessThanOrEqual(JUKEBOX.liftMs)
    expect(JUKEBOX_TEXT.fadeAt + JUKEBOX_TEXT.fadeStep + JUKEBOX_TEXT.fadeMs).toBeLessThanOrEqual(JUKEBOX.liftMs)
  })

  it('CSS에는 그 값과 걷히는 시간(outMs)을 넘긴다', () => {
    expect(jukeboxTextVars()).toEqual({
      '--juke-title-at': '500ms',
      '--juke-title-ms': '600ms',
      '--juke-side-at': '500ms',
      '--juke-side-ms': '600ms',
      '--juke-fade-at': '500ms',
      '--juke-fade-ms': '460ms',
      '--juke-fade-step': '140ms',
      '--juke-out-ms': `${JUKEBOX.outMs}ms`,
    })
  })
})

describe('편집자의 한 마디(2026-12-07 편집자 조정)', () => {
  it('jukeboxNoteFor: 그 권의 문장들을 빈칸으로 이어 한 문단으로(신간 소개·책 페이지와 같다). 없는 권은 null', () => {
    expect(jukeboxNoteFor(1)).toBe(editorNotes[1].join(' '))
    expect(jukeboxNoteFor(999)).toBeNull()
    expect(jukeboxNoteFor(1, { 1: [] })).toBeNull()
  })

  it('모든 권에 편집자의 한 마디가 있다', () => {
    for (const book of books) expect(jukeboxNoteFor(book.no), `${book.no}권`).toBeTruthy()
  })

  it('이름표는 "편집자의 한 마디"다', () => {
    expect(JUKEBOX_NOTE.label).toBe('편집자의 한 마디')
  })

  it('noteLineCount: 낱말 단위로 줄을 바꿔 센 줄 수(한글 한 글자 = 1em으로 넉넉히 잡는다)', () => {
    // 폭 100px·글자 10px: 한 줄에 한글 10자
    expect(noteLineCount('가나다라마', 10, 100)).toBe(1)
    expect(noteLineCount('가나다라마바사아자차', 10, 100)).toBe(1)
    // 낱말이 줄을 넘으면 다음 줄로 통째로 내린다(낱말 사이에서만 줄을 바꾼다)
    expect(noteLineCount('가나다라마바 사아자차카', 10, 100)).toBe(2)
    expect(noteLineCount('가나다 라마바 사아자 차카타 파하', 10, 100)).toBe(2)
    // 글자가 커지면 줄이 는다
    expect(noteLineCount('가나다 라마바 사아자 차카타 파하', 20, 100)).toBeGreaterThan(2)
    // 한 줄보다 긴 낱말은 그 낱말만으로 여러 줄을 쓴다
    expect(noteLineCount('가나다라마바사아자차카타파하가나다라마바사', 10, 100)).toBe(3)
    expect(noteLineCount('', 10, 100)).toBe(0)
  })

  it('noteHeightAt: 위의 선 + 이름표 한 줄 + 글의 줄 수 × 줄 높이', () => {
    const one = noteHeightAt('가나다', 10, 100)
    const two = noteHeightAt('가나다라마바 사아자차카', 10, 100)
    expect(two - one).toBeCloseTo(10 * JUKEBOX_NOTE.lineHeight)
    expect(one).toBeGreaterThan(10 * JUKEBOX_NOTE.lineHeight)
  })

  it('jukeboxNoteSize: 화면 폭을 따르는 기본 크기에서 시작해 상자에 들 때까지 5%씩 줄인다. 아랫선 아래로는 줄이지 않는다', () => {
    const text = editorNotes[1].join(' ')
    // 넉넉한 상자: 기본 크기(폭의 비율. 위·아래로 막는다)
    expect(jukeboxNoteSize(text, { width: 2000, height: 2000 }, 1920)).toBeCloseTo(Math.min(JUKEBOX_NOTE.maxPx, 1920 * JUKEBOX_NOTE.sizeRatio))
    expect(jukeboxNoteSize(text, { width: 2000, height: 2000 }, 4000)).toBe(JUKEBOX_NOTE.maxPx)
    expect(jukeboxNoteSize(text, { width: 2000, height: 2000 }, 900)).toBe(JUKEBOX_NOTE.basePx)
    // 빠듯한 상자: 줄어든다. 그 크기에서는 든다
    const box = { width: 300, height: 200 }
    const size = jukeboxNoteSize(text, box, 1920)
    expect(size).toBeLessThan(1920 * JUKEBOX_NOTE.sizeRatio)
    expect(noteHeightAt(text, size, box.width)).toBeLessThanOrEqual(box.height)
    // 끝내 들지 않는 상자: 아랫선에서 멈춘다
    expect(jukeboxNoteSize(text, { width: 60, height: 30 }, 1920)).toBe(JUKEBOX_NOTE.minPx)
  })

  const SIZES: [number, number, number][] = [
    [1910, 900, 60],
    [1920, 1080, 73],
    [1440, 900, 60],
    [1280, 720, 48],
    [1024, 768, 52],
  ]
  it.each(SIZES)('%i×%i: 48권 모두 편집자의 한 마디가 상자를 넘치지 않는다(아랫선 크기 이상에서)', (width, height, peek) => {
    const l = jukeboxLayoutFor({ width, height, peek, coverAspect: books[0].coverAspect, lockupWidth: 552, lockupHeight: 255 })
    for (const book of books) {
      const text = jukeboxNoteFor(book.no)!
      const size = jukeboxNoteSize(text, l.note, width)
      expect(size, `${book.no}권의 글자 크기`).toBeGreaterThanOrEqual(JUKEBOX_NOTE.minPx)
      expect(noteHeightAt(text, size, l.note.width), `${book.no}권의 높이`).toBeLessThanOrEqual(l.note.height)
    }
  })

  // 2026-12-07 편집자 요청으로 문장의 글자를 약 6% 줄인 뒤: 좁은 화면(폭 1024)에서 한 마디 13px / 문장 25px = 0.52
  // 2026-12-09 편집자 요청으로 문장을 2%·4.2%로 더 줄인 뒤: 좁은 화면(폭 1024)에서 한 마디 13px / 문장 20.5px = 0.63
  it('문장(명언)보다 눈에 띄지 않는다: 다섯 화면 모두 문장의 기본 글자 크기의 65%보다 작다', () => {
    for (const [width, height, peek] of SIZES) {
      const l = jukeboxLayoutFor({ width, height, peek, coverAspect: books[0].coverAspect, lockupWidth: 552, lockupHeight: 255 })
      expect(jukeboxNoteSize('가', l.note, width)).toBeLessThan(l.quoteSize * 0.65)
    }
  })
})

describe('jukeboxPlayerBox: 영상을 트는 동안의 플레이어 상자', () => {
  it('영상 상자의 왼쪽 아래에 맞춘 채 폭을 16px의 배수로 내림해 정확한 16:9로 만든다', () => {
    const box = jukeboxPlayerBox({ left: 43.2, top: 500.5, width: 391.7, height: 220.3 })
    expect(box.width).toBe(384)
    expect(box.height).toBe(216)
    expect(box.left).toBe(43.2)
    expect(box.top + box.height).toBeCloseTo(500.5 + 220.3, 6)
  })

  it('너무 작아 내림할 수 없으면 그대로', () => {
    const tiny = { left: 0, top: 0, width: 10, height: 5.6 }
    expect(jukeboxPlayerBox(tiny)).toBe(tiny)
  })
})

describe('글의 색: 권별 바탕(tint 50) 위의 먹', () => {
  it('모든 권에서 본문 기준(4.5:1)을 넘는다', () => {
    for (const book of books) {
      const ground = shelfTintFor(book.no, 0.5)
      expect(ground, `${book.no}권의 바탕`).toBeTruthy()
      expect(contrastRatio(INK, ground!), `${book.no}권`).toBeGreaterThanOrEqual(MIN_CONTRAST)
    }
  })
})
