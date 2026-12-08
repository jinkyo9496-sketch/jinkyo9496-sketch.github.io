import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { screenReducer, type ScreenState } from '../src/app/screen'
import { shiftAfter, VIEW_SHIFT, VIEW_SHIFT_STYLE, viewShiftMs } from '../src/app/viewShift'
import { fields } from '../src/data/fields'
import { FIELDS_TIMING } from '../src/fields3d/motion'

const COUNT = 48
const at = (screen: ScreenState['screen'], extra: Partial<ScreenState> = {}): ScreenState => ({ screen, index: 3, ...extra })

/**
 * 서가 화면의 보기 둘(2026-12-08 편집자 요청): 서가로 보기(기본) / 분류로 보기.
 * 학제별 분류는 세로로 쌓인 화면이 아니라 서가 화면의 다른 보기다: 버튼(`openFields`·`openShelf`)으로 드나든다
 */
describe('서가로 보기 / 분류로 보기', () => {
  it('세로로 이어지는 화면에 분류는 없다: 서가 아래는 저자이고, 저자 아래는 분류가 아니다', () => {
    expect(screenReducer(at('authors'), { type: 'wheel', direction: 'down' }, COUNT).screen).not.toBe('fields')
    expect(screenReducer(at('authors'), { type: 'key', key: 'ArrowUp' }, COUNT).screen).toBe('shelf')
    expect(screenReducer(at('shelf'), { type: 'key', key: 'PageDown' }, COUNT).screen).toBe('authors')
  })

  it('분류로 보기는 버튼으로 들어가고 버튼·Esc로 나온다(보던 책과 학문은 그대로)', () => {
    const inFields = screenReducer(at('shelf', { field: 4 }), { type: 'openFields' }, COUNT)
    expect(inFields).toEqual({ screen: 'fields', index: 3, field: 4 })
    expect(screenReducer(inFields, { type: 'openShelf' }, COUNT)).toEqual({ screen: 'shelf', index: 3, field: 4 })
    expect(screenReducer(inFields, { type: 'key', key: 'Escape' }, COUNT)).toEqual({ screen: 'shelf', index: 3, field: 4 })
  })

  it('분류로 보기에서 다이얼 위의 휠·키·쓸기는 다이얼을 돌린다. 끝에서 멈추고, 과학에서 아래는 저자 화면이다(2026-12-08 2차. 책 위의 휠은 5차부터 화면 이동)', () => {
    const last = fields.length - 1
    const inputs = [
      { type: 'wheel', direction: 'down', over: 'dial' },
      { type: 'key', key: 'ArrowDown' },
      { type: 'key', key: 'PageDown' },
      { type: 'swipe', direction: 'up' },
    ] as const
    for (const input of inputs) {
      expect(screenReducer(at('fields'), input, COUNT)).toEqual({ screen: 'fields', index: 3, field: 1 })
      // 끝에서 이어지지 않는다: 과학에서 아래는 저자 화면(분류 보기에서 왔다는 것이 남는다)
      expect(screenReducer(at('fields', { field: last }), input, COUNT)).toEqual({ screen: 'authors', index: 3, field: last, via: 'fields' })
    }
    expect(screenReducer(at('fields'), { type: 'wheel', direction: 'up', over: 'dial' }, COUNT)).toEqual({ screen: 'fields', index: 3 })
    expect(screenReducer(at('fields'), { type: 'key', key: 'PageUp' }, COUNT)).toEqual({ screen: 'fields', index: 3 })
  })

  it('분류로 보기에서 연 책 페이지는 닫으면 분류로 보기로 돌아온다', () => {
    const page = screenReducer(at('fields'), { type: 'openBook', index: 0, from: 'fields' }, COUNT)
    expect(page).toMatchObject({ screen: 'shelf', view: 'book', from: 'fields' })
    expect(screenReducer(page, { type: 'closeBook' }, COUNT).screen).toBe('fields')
  })
})

describe('보기를 바꾸는 전환의 단계', () => {
  const shelf = { screen: 'shelf', book: false } as const
  const fieldsView = { screen: 'fields', book: false } as const

  it('서가 → 분류: 책이 꽂히고 줄이 빠지는 동안(leave)', () => {
    expect(shiftAfter(shelf, fieldsView)).toBe('leave')
    // 다이얼·띠·버튼의 등장(줄이 다 빠지기 `overlapMs` 전부터 `inMs` 동안)이 이 단계 안에서 끝난다: 도중에 끊기지 않는다
    const entranceEnd = VIEW_SHIFT.tuckMs + VIEW_SHIFT.outMs - VIEW_SHIFT.overlapMs + VIEW_SHIFT.inMs
    expect(viewShiftMs('leave')).toBe(entranceEnd + VIEW_SHIFT.restMs)
    expect(VIEW_SHIFT.restMs).toBeGreaterThanOrEqual(32)
    expect(VIEW_SHIFT_STYLE['--shift-overlap']).toBe(`${VIEW_SHIFT.overlapMs}ms`)
  })

  it('분류 → 서가: 분류가 걷히고 서가가 돌아오는 동안(enter)', () => {
    expect(shiftAfter(fieldsView, shelf)).toBe('enter')
    // 책이 서랍으로 모이는 시간은 학문을 바꿀 때와 같다. 서가의 줄은 그것이 끝나기 조금 전에 오른쪽에서 들어오기 시작한다
    expect(VIEW_SHIFT.gatherMs).toBe(FIELDS_TIMING.exitMs)
    expect(VIEW_SHIFT.backAtMs).toBeLessThan(VIEW_SHIFT.gatherMs)
    expect(VIEW_SHIFT.backAtMs).toBeGreaterThanOrEqual(VIEW_SHIFT.gatherMs / 2)
    // 들어오는 속도는 빠질 때와 같다. 단계는 줄이 다 들어온 뒤에 닫힌다
    expect(VIEW_SHIFT.backMs).toBe(VIEW_SHIFT.outMs)
    expect(viewShiftMs('enter')).toBe(VIEW_SHIFT.backAtMs + VIEW_SHIFT.backMs + VIEW_SHIFT.restMs)
    expect(VIEW_SHIFT_STYLE['--shift-gather']).toBe(`${VIEW_SHIFT.gatherMs}ms`)
    expect(VIEW_SHIFT_STYLE['--shift-back']).toBe(`${VIEW_SHIFT.backMs}ms`)
    expect(VIEW_SHIFT_STYLE['--shift-back-at']).toBe(`${VIEW_SHIFT.backAtMs}ms`)
  })

  it('서가의 줄은 천천히 빠진다(2026-12-08 편집자: "너무 빨라요"): 520ms에서 늘렸다', () => {
    expect(VIEW_SHIFT.outMs).toBeGreaterThanOrEqual(800)
  })

  it('책 페이지를 열고 닫는 것, 다른 화면에서 오가는 것은 전환이 아니다', () => {
    expect(shiftAfter(fieldsView, { screen: 'shelf', book: true })).toBeNull()
    expect(shiftAfter({ screen: 'shelf', book: true }, fieldsView)).toBeNull()
    expect(shiftAfter({ screen: 'authors', book: false }, fieldsView)).toBeNull()
    expect(shiftAfter(fieldsView, { screen: 'about', book: false })).toBeNull()
    expect(shiftAfter(shelf, shelf)).toBeNull()
  })
})

describe('분류로 보기로 들어가는 동안의 책 자리(fields.css)', () => {
  it('서가의 줄이 빠지는 동안(data-shift="leave")에는 분류의 3D 책과 그 버튼을 감춘다: 전에 보던 책이 줄 위에 미리 보이지 않는다', () => {
    const css = readFileSync(resolve(__dirname, '../src/fields/fields.css'), 'utf8')
    const rule = css.match(/\.screens\[data-shift='leave'\] \.fbooks3d__canvas:not\(\[data-flight\]\)\s*\{([^}]*)\}/)
    expect(rule?.[1]).toMatch(/opacity:\s*0/)
    expect(css).toMatch(/\.screens\[data-shift='leave'\] \.fields :is\([^)]*\.fbooks3d__books[^)]*\),\s*\n\.screens\[data-shift='leave'\] \.fbooks3d__canvas/)
  })
})

describe('분류의 것들이 들어서는 때(fields.css)', () => {
  it('등장은 줄이 다 빠지기 --shift-overlap 전에 시작한다. 제목 띠는 제 애니메이션(fields-appear)의 때만 늦춘다: 단계가 끝날 때 다시 돌지 않는다', () => {
    const css = readFileSync(resolve(__dirname, '../src/fields/fields.css'), 'utf8')
    const enter = css.match(/\.screens\[data-shift='leave'\] \.fields :is\(([^)]*)\) \{\s*animation: fields-enter([^;]*);/)
    expect(enter?.[1]).not.toContain('.ftitles')
    expect(enter?.[2]).toContain('var(--shift-overlap')
    const band = css.match(/\.screens\[data-shift='leave'\] \.fields \.ftitles \{([^}]*)\}/)
    expect(band?.[1]).toMatch(/animation-delay:[^;]*var\(--shift-overlap/)
    expect(band?.[1]).toMatch(/animation-duration:\s*var\(--shift-in/)
    expect(band?.[1]).not.toMatch(/fields-enter/)
  })
})

describe('서가로 보기로 돌아가는 동안(data-shift="enter")의 모습', () => {
  const fieldsCss = readFileSync(resolve(__dirname, '../src/fields/fields.css'), 'utf8')
  const indexCss = readFileSync(resolve(__dirname, '../src/index.css'), 'utf8')

  it('책은 서랍으로 모이는 동안(--shift-gather) 보이다가 그 뒤에 감춘다. 다이얼은 왼쪽으로 밀려나며 옅어진다', () => {
    const canvas = fieldsCss.match(/\.screens\[data-shift='enter'\] \.fbooks3d__canvas:not\(\[data-flight\]\) \{([^}]*)\}/)
    expect(canvas?.[1]).toMatch(/animation:\s*fields-hold var\(--shift-gather[^;]*step-end/)
    const dial = fieldsCss.match(/\.screens\[data-shift='enter'\] \.fields \.fdial \{([^}]*)\}/)
    expect(dial?.[1]).toMatch(/animation:\s*fields-leave var\(--shift-gather/)
    const leave = fieldsCss.match(/@keyframes fields-leave \{[\s\S]*?to \{([^}]*)\}/)
    expect(leave?.[1]).toMatch(/opacity:\s*0/)
    expect(leave?.[1]).toMatch(/translate:\s*-/)
  })

  it('서가의 줄은 --shift-back-at 뒤에 오른쪽에서 --shift-back 동안 들어온다', () => {
    const row = indexCss.match(/\.screens\[data-shift='enter'\] \.stage \.shelf \{([^}]*)\}/)
    expect(row?.[1]).toMatch(/transition:\s*translate var\(--shift-back[^;]*var\(--shift-back-at/)
  })

  it('다이얼의 위아래 끝은 선으로 자르지 않고 투명도 마스크로 옅어진다(색을 칠하지 않는다)', () => {
    const dial = fieldsCss.match(/\n\.fdial \{([^}]*)\}/)
    expect(dial?.[1]).toMatch(/mask-image:\s*linear-gradient\(\s*to bottom,\s*transparent/)
    expect(dial?.[1]).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
  })
})

describe('분류 보기에서 내려간 저자 화면(data-via="fields")의 모습 (2026-12-08 2차)', () => {
  const fieldsCss = readFileSync(resolve(__dirname, '../src/fields/fields.css'), 'utf8')
  const indexCss = readFileSync(resolve(__dirname, '../src/index.css'), 'utf8')
  it('분류의 책(캔버스·평면 표지)은 남고, 서가의 줄은 오른쪽 밖에 그대로 있다', () => {
    expect(fieldsCss).toMatch(/\.screens\[data-via='fields'\] \.fbooks3d__canvas:not\(\[data-flight\]\),\s*\.screens\[data-via='fields'\] \.fields \.fcovers \{\s*opacity:\s*1;/)
    expect(indexCss).toMatch(/\.screens\[data-via='fields'\] \.stage \.shelf \{\s*translate:\s*100% 0;/)
  })

  it('남는 규칙은 숨기는 규칙의 뒤에 있다(같은 특이도라 뒤의 것이 이긴다)', () => {
    const hide = fieldsCss.indexOf(".screens:not([data-screen='fields']) .fbooks3d__canvas:not([data-flight])")
    const keep = fieldsCss.indexOf(".screens[data-via='fields'] .fbooks3d__canvas:not([data-flight])")
    expect(hide).toBeGreaterThan(-1)
    expect(keep).toBeGreaterThan(hide)
  })

  it('분류의 책은 서가의 책과 같은 높이에 놓인다: 내용 자리의 아래를 서가의 lift 두 배만큼 비운다', () => {
    const content = fieldsCss.match(/\n\.fields__content \{([^}]*)\}/)
    expect(content?.[1]).toMatch(/padding-bottom:\s*calc\(var\(--fbook-lift, 0px\) \* 2\)/)
  })

  it('제목 띠: 3D 책일 때 가리키는 책의 제목만 먹색이고 나머지는 연한 회색이다. 줄은 --ftitles-x만큼 밀린다', () => {
    expect(fieldsCss).toMatch(/\.ftitles\[data-pointing\] \.ftitles__item:not\(\[data-on\]\) \{\s*color:\s*var\(--ink-faint\)/)
    const track = fieldsCss.match(/\n\.ftitles__track \{([^}]*)\}/)
    expect(track?.[1]).toMatch(/translate:\s*calc\(var\(--ftitles-x, 0px\) \* -1\) 0/)
  })
})
