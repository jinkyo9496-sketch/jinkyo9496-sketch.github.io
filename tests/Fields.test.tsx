import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { FIELD_STEP_MS } from '../src/app/screen'
import { viewShiftMs } from '../src/app/viewShift'
import { books } from '../src/data/books'
import { fields } from '../src/data/fields'
import { Fields } from '../src/fields/Fields'

const T0 = 1_000_000
const useClock = () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(T0)
}
afterEach(() => vi.useRealTimers())

const dial = () => screen.getByRole('navigation', { name: '학문' })
const fieldButtons = () => within(dial()).getAllByRole('button')
const fieldButton = (name: string) => within(dial()).getByRole('button', { name: new RegExp(`^${name}, \\d+권$`) })
const currentField = () => {
  const current = within(dial()).getAllByRole('button', { current: true })
  expect(current).toHaveLength(1)
  return current[0].textContent
}
const bookList = () => screen.getByRole('list', { name: /의 책$/ })
const status = () => document.querySelector<HTMLElement>('.fields [role="status"]')!
const onScreen = () => document.querySelector<HTMLElement>('.screens')!.dataset.screen
const fieldsCss = () => readFileSync(resolve(process.cwd(), 'src/fields/fields.css'), 'utf8')
/** 글자 다이얼 위에서 굴린 휠 */
const wheel = (deltaY: number) => fireEvent.wheel(document.querySelector('.fdial')!, { deltaY })
/** 다이얼 밖(책 자리 등)에서 굴린 휠 */
const wheelOutside = (deltaY: number, selector = '.fields__content > :not(.fdial)') =>
  fireEvent.wheel(document.querySelector(selector)!, { deltaY })

describe('글자 다이얼 (Fields 컴포넌트)', () => {
  const setup = (current = 0) => {
    const onFieldChange = vi.fn()
    const view = render(<Fields currentField={current} onFieldChange={onFieldChange} />)
    const show = (next: number) =>
      view.rerender(<Fields currentField={next} onFieldChange={onFieldChange} />)
    return { onFieldChange, show }
  }

  it('학문 열하나가 순서대로 버튼이고, 이름은 "학문, N권"이다', () => {
    setup()
    expect(fieldButtons().map((b) => b.getAttribute('aria-label'))).toEqual(
      fields.map((f) => `${f.name}, ${f.nos.length}권`),
    )
    expect(fieldButtons().map((b) => b.textContent)).toEqual(fields.map((f) => f.name))
    expect(fieldButton('철학')).toHaveAccessibleName('철학, 5권')
    expect(fieldButton('생명과학')).toHaveAccessibleName('생명과학, 6권')
    expect(fieldButton('환경')).toHaveAccessibleName('환경, 5권')
  })

  it('지금 학문만 aria-current이고 탭 순서에 든다(roving tabindex)', () => {
    const { show } = setup(0)
    expect(currentField()).toBe('철학')
    expect(fieldButtons().filter((b) => b.tabIndex === 0)).toEqual([fieldButton('철학')])
    show(4)
    expect(currentField()).toBe('생명과학')
    expect(fieldButtons().filter((b) => b.tabIndex === 0)).toEqual([fieldButton('생명과학')])
    expect(fieldButton('철학')).not.toHaveAttribute('aria-current')
  })

  it('학문 이름을 누르면 그 학문의 index를 알린다', async () => {
    const { onFieldChange } = setup(0)
    await userEvent.click(fieldButton('법'))
    expect(onFieldChange).toHaveBeenCalledWith(5)
  })

  it('다이얼은 세로 평면이다(2026-12-08): 띠가 가리키는 순번만큼 올라가고, 낱말은 순번 그대로의 칸에 놓인다. 고리가 아니다(철학의 위는 비어 있다)', () => {
    const { show } = setup(0)
    const wheelEl = dial().querySelector<HTMLElement>('.fdial__wheel')!
    expect(wheelEl.style.getPropertyValue('--turn')).toBe('0')
    const items = () => Array.from(dial().querySelectorAll<HTMLElement>('.fdial__item'))
    expect(items().map((el) => el.style.getPropertyValue('--slot'))).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'])
    // 위아래로 네 칸까지 보인다. 그보다 먼 낱말은 다이얼 밖이다('5'). 철학에서 과학은 열 칸이다(이어 세지 않는다)
    expect(items().map((el) => el.dataset.away)).toEqual(['0', '1', '2', '3', '4', '5', '5', '5', '5', '5', '5'])
    show(6)
    expect(wheelEl.style.getPropertyValue('--turn')).toBe('6')
    expect(items().map((el) => el.dataset.away)).toEqual(['5', '5', '4', '3', '2', '1', '0', '1', '2', '3', '4'])
    show(10)
    expect(wheelEl.style.getPropertyValue('--turn')).toBe('10')
    expect(items().map((el) => el.dataset.away)).toEqual(['5', '5', '5', '5', '5', '5', '4', '3', '2', '1', '0'])
  })

  it('띠는 되감는다: 과학에서 철학을 고르면 열 칸을 거슬러 간다(고리로 넘어가지 않는다)', () => {
    const { show } = setup(0)
    const turn = () => dial().querySelector<HTMLElement>('.fdial__wheel')!.style.getPropertyValue('--turn')
    show(1)
    expect(turn()).toBe('1')
    show(10)
    expect(turn()).toBe('10')
    show(0)
    expect(turn()).toBe('0')
  })

  it('다이얼의 모양은 CSS가 그린다: 띠가 위아래로 미끄러지고 낱말은 제 칸에 놓인다. 원통(3D)이 아니다', () => {
    const css = fieldsCss()
    const wheelRule = css.match(/\.fdial__wheel\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(wheelRule).toMatch(/transform:\s*translateY\(calc\(var\(--turn\) \* var\(--dial-step\) \* -1\)\)/)
    expect(wheelRule).toMatch(/transition:\s*transform var\(--dial-turn\)/)
    const itemRule = css.match(/\.fdial__item\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(itemRule).toMatch(/transform:\s*translateY\(calc\(var\(--slot\) \* var\(--dial-step\) - 50%\)\)/)
    // 자리를 옮기는 낱말이 화면을 가로질러 지나가지 않게 자리는 전환 없이 옮긴다
    expect(itemRule).not.toMatch(/transition:[^;]*transform/)
    expect(css).not.toMatch(/rotateX|translateZ|preserve-3d|backface-visibility/)
  })

  it('포인터는 장식이다(읽히지 않는다). 화살표 그림이 아니라 CSS로 그린 삼각형이다', () => {
    setup()
    const pointer = dial().querySelector('.fdial__pointer')!
    expect(pointer).toHaveAttribute('aria-hidden', 'true')
    expect(pointer).toBeEmptyDOMElement()
    expect(dial().querySelector('.fdial__arrow, svg')).toBeNull()
    expect(within(dial()).queryByRole('img')).toBeNull()
    const css = fieldsCss()
    const rule = css.match(/\.fdial__pointer\s*\{([^}]*)\}/)?.[1] ?? ''
    // 오른쪽(가리키는 낱말 쪽)을 향한 각진 삼각형
    expect(rule).toMatch(/clip-path:\s*polygon\(0 0, 100% 50%, 0 100%\)/)
    expect(rule).toMatch(/background:\s*var\(--ink\)/)
    expect(rule).not.toMatch(/radius/)
  })

  it('오른쪽에는 가리키는 학문의 책이 앞표지 그림으로 나란히 보인다(WebGL이 없을 때). 표지마다 버튼이다', () => {
    const { show } = setup(0)
    expect(bookList()).toHaveAccessibleName('철학의 책')
    const rows = within(bookList()).getAllByRole('listitem')
    expect(rows).toHaveLength(fields[0].nos.length)
    const five = books[4]
    const button = within(rows[0]).getByRole('button')
    expect(button).toHaveAccessibleName(`${five.no}권 ${five.title}`)
    // 표지 그림은 장식이다(이름은 버튼이 전한다). 아래에 번호·제목·저자
    const img = rows[0].querySelector('img')!
    expect(img).toHaveAttribute('src', five.images.front)
    expect(img).toHaveAttribute('alt', '')
    expect(img).toHaveAttribute('draggable', 'false')
    expect(rows[0].querySelector('.fcovers__no')).toHaveTextContent(String(five.no).padStart(2, '0'))
    expect(rows[0].querySelector('.fcovers__title')).toHaveTextContent(five.title)
    expect(rows[0].querySelector('.fcovers__author')).toHaveTextContent(five.author)
    show(1)
    expect(bookList()).toHaveAccessibleName('심리의 책')
    expect(within(bookList()).getAllByRole('listitem').map((li) => li.dataset.no)).toEqual(['28', '30'])
  })

  it('표지를 누르면 그 책의 번호와 누른 버튼을 알린다(상세 창을 열 곳)', async () => {
    const onOpenDetail = vi.fn()
    // 33권은 생명과학(index 4)의 책이다
    render(<Fields currentField={4} onFieldChange={() => {}} onOpenDetail={onOpenDetail} />)
    const button = within(bookList()).getByRole('button', { name: `33권 ${books[32].title}` })
    await userEvent.click(button)
    expect(onOpenDetail).toHaveBeenCalledTimes(1)
    expect(onOpenDetail).toHaveBeenLastCalledWith(33, button)
  })

  it('학문이 바뀌면 한 번 알린다("심리, 2권"). 처음에는 비어 있다', () => {
    const { show } = setup(0)
    expect(status()).toHaveAttribute('aria-atomic', 'true')
    expect(status()).toBeEmptyDOMElement()
    show(1)
    expect(status()).toHaveTextContent(/^심리, 2권$/)
    show(0)
    expect(status()).toHaveTextContent(/^철학, 5권$/)
  })

  it('포커스가 다이얼에 있으면 새 학문으로 포커스가 따라가고, 따로 알리지 않는다', () => {
    const { show } = setup(0)
    fieldButton('철학').focus()
    show(1)
    expect(fieldButton('심리')).toHaveFocus()
    expect(status()).toBeEmptyDOMElement()
  })

  it('서가 화면과 같은 틀이다(2026-12-08): 제목 띠 / 다이얼과 책 / 하단 줄. 바탕은 칠하지 않는다(서가 위에 겹쳐 놓인다)', () => {
    const rule = fieldsCss().match(/\.fields\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(rule).toMatch(/grid-template-rows:\s*auto minmax\(0, 1fr\) var\(--footer-h\);/)
    expect(rule).not.toMatch(/background/)
    // 전날의 아래 빈 자리는 없앴다
    expect(fieldsCss()).not.toMatch(/--fields-foot/)
  })

  it('다이얼의 높이는 책의 높이다: 글자 = 높이 ÷ 5.5(폭의 4.5%까지), 한 칸 = 글자 × 1.3, 끝은 투명도 마스크로 옅어진다. 흐림(blur)은 없다(2026-12-08 5차: 글자를 조금 줄이고 간격을 좁혔다)', () => {
    const rule = fieldsCss().match(/\.fdial\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(rule).toMatch(/mask-image:\s*linear-gradient\(to bottom, transparent, black 22%, black 78%, transparent\)/)
    expect(rule).not.toMatch(/--dial-fade|#[0-9a-f]{3,8}/i)
    expect(rule).toMatch(/--dial-h:\s*var\(--fbook-h, clamp\(180px, 36vh, 320px\)\)/)
    expect(rule).toMatch(/height:\s*var\(--dial-h\)/)
    expect(rule).toMatch(/--dial-size:\s*min\(calc\(var\(--dial-h\) \/ 5\.5\), 4\.5vw\)/)
    expect(rule).toMatch(/--dial-step:\s*calc\(var\(--dial-size\) \* 1\.3\)/)
    expect(rule).toMatch(/overflow:\s*clip/)
    expect(rule).toMatch(/align-self:\s*center/)
    const dialRules = fieldsCss().match(/\.fdial[^{]*\{[^}]*\}/g)?.join('\n') ?? ''
    expect(dialRules).not.toMatch(/blur\(/)
  })

  it('제목 띠는 책이 사라지는 선(--fbook-edge)에서 책과 같은 폭(--fbook-fade)으로 옅어지며 사라지고, 첫 제목은 첫 책이 놓이는 자리(--fbook-start)에서 시작한다. 모르면(평면 표지) 왼쪽 여백 (2026-12-08 6차)', () => {
    const rule = fieldsCss().match(/\n\.ftitles \{([^}]*)\}/)?.[1] ?? ''
    expect(rule).toMatch(/margin:\s*0 calc\(var\(--page-pad\) \* -1\) 0 calc\(var\(--fbook-edge, var\(--page-pad\)\) - var\(--page-pad\)\)/)
    expect(rule).toMatch(/padding:\s*var\(--band-pad-top\) 0 0 calc\(var\(--fbook-start, 0px\) - var\(--fbook-edge, 0px\)\);/)
    expect(rule).toMatch(/overflow:\s*hidden/)
    expect(rule).toMatch(/mask-image:\s*linear-gradient\(to right, transparent, black var\(--fbook-fade, 0px\)\)/)
  })

  it('제목 띠: 가리키는 학문의 책 이름이 놓인 순서대로, 위첨자의 두 자리 권 번호와 함께 놓인다. 장식이다', () => {
    const { show } = setup(0)
    const band = () => document.querySelector<HTMLElement>('.ftitles')!
    expect(band()).toHaveAttribute('aria-hidden', 'true')
    const titles = () => [...band().querySelectorAll('.ftitles__item')].map((el) => el.textContent)
    expect(titles()).toEqual(fields[0].nos.map((no) => `${books[no - 1].title}${String(no).padStart(2, '0')}`))
    expect(band().querySelector('sup.ftitles__no')).toHaveTextContent('05')
    show(1)
    expect(titles()).toEqual(fields[1].nos.map((no) => `${books[no - 1].title}${String(no).padStart(2, '0')}`))
    // 서가의 타이틀 띠와 같은 글자
    const rule = fieldsCss().match(/\.ftitles\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(rule).toMatch(/font-size:\s*var\(--band-size\)/)
    expect(rule).toMatch(/font-weight:\s*700/)
    expect(rule).toMatch(/padding:\s*var\(--band-pad-top\)/)
  })

  it('제목은 화면에 보이지 않고 읽기 도구에만 남는다. 하단 줄 왼쪽에 대괄호 없는 `서가로 보기`가 있다(2026-12-08)', async () => {
    const onOpenShelf = vi.fn()
    render(<Fields currentField={0} onFieldChange={() => {}} onOpenShelf={onOpenShelf} />)
    expect(screen.getByRole('region', { name: '학제별 분류' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^학제별 분류$/)
    expect(screen.getByRole('heading', { level: 1 })).toHaveClass('sr-only')
    expect(fieldsCss()).not.toMatch(/fields__title/)
    expect(screen.queryByRole('button', { name: '서가로' })).toBeNull()
    const back = screen.getByRole('button', { name: '서가로 보기' })
    expect(back).toHaveClass('viewtoggle')
    expect(back.textContent).toBe('서가로 보기')
    expect(document.querySelector('.fields__foot')).toContainElement(back)
    await userEvent.click(back)
    expect(onOpenShelf).toHaveBeenCalledTimes(1)
  })
})

describe('학제별 분류 화면의 입력 (App)', () => {
  it('처음은 철학이고, ↓는 다음 학문, ↑는 이전 학문이다(화면은 그대로)', () => {
    render(<App initial={{ screen: 'fields', index: 0 }} />)
    expect(currentField()).toBe('철학')
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(currentField()).toBe('심리')
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(currentField()).toBe('예술')
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    expect(currentField()).toBe('철학')
    expect(onScreen()).toBe('fields')
    expect(bookList()).toHaveAccessibleName('철학의 책')
  })

  it('Home/End는 첫·마지막 학문. 과학에서 ↓·PageDown은 저자 화면이고, 거기서 ↑는 분류 보기(과학)로 돌아온다(2026-12-08 2차)', () => {
    useClock()
    render(<App initial={{ screen: 'fields', index: 0 }} />)
    fireEvent.keyDown(window, { key: 'End' })
    expect(currentField()).toBe('과학')
    expect(onScreen()).toBe('fields')
    fireEvent.keyDown(window, { key: 'Home' })
    expect(currentField()).toBe('철학')
    fireEvent.keyDown(window, { key: 'End' })
    vi.setSystemTime(T0 + 2000)
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(onScreen()).toBe('authors')
    // 위에 남는 책이 분류의 책이라는 표시
    expect(document.querySelector('.screens')).toHaveAttribute('data-via', 'fields')
    vi.setSystemTime(T0 + 4000)
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    expect(onScreen()).toBe('fields')
    expect(currentField()).toBe('과학')
    expect(document.querySelector('.screens')).not.toHaveAttribute('data-via')
    vi.setSystemTime(T0 + 6000)
    fireEvent.keyDown(window, { key: 'PageDown' })
    expect(onScreen()).toBe('authors')
  })

  it('철학에서 ↑·PageUp은 아무 일도 하지 않는다(다이얼은 끝에서 멈춘다)', () => {
    render(<App initial={{ screen: 'fields', index: 3, field: 2 }} />)
    expect(currentField()).toBe('예술')
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    expect(onScreen()).toBe('fields')
    expect(currentField()).toBe('철학')
    fireEvent.keyDown(window, { key: 'PageUp' })
    expect(onScreen()).toBe('fields')
    expect(currentField()).toBe('철학')
  })

  it('`서가로 보기`로 서가에 다녀와도 보던 학문 그대로다. 보기가 바뀌는 동안에는 다시 바꾸지 않는다', () => {
    useClock()
    render(<App initial={{ screen: 'fields', index: 3, field: 6 }} />)
    fireEvent.click(screen.getByRole('button', { name: '서가로 보기' }))
    expect(onScreen()).toBe('shelf')
    expect(document.querySelector('.shelf [aria-current="true"]')).toHaveAccessibleName(/^4권/)
    // 서가의 책이 올라오는 동안의 누름은 받지 않는다.
    // 4권이면 `분류로 보기`는 서가 왼쪽의 큰 글자다(2026-12-08. jsdom은 글자 폭을 0으로 재 왼쪽에 들어간다). 보기가 바뀌는
    // 동안에는 감춰져(inert) 읽기 도구에서 빠지므로 요소를 직접 누른다
    const toFields = () => fireEvent.click(document.querySelector('.stage__side-toggle') as HTMLElement)
    toFields()
    expect(onScreen()).toBe('shelf')
    vi.setSystemTime(T0 + viewShiftMs('enter') + 50)
    toFields()
    expect(onScreen()).toBe('fields')
    expect(currentField()).toBe('정치')
  })

  it('Esc는 서가로 보기로 돌아간다(보던 책 그대로)', () => {
    useClock()
    render(<App initial={{ screen: 'fields', index: 3, field: 6 }} />)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onScreen()).toBe('shelf')
    expect(document.querySelector('.shelf [aria-current="true"]')).toHaveAccessibleName(/^4권/)
  })

  it('학문 이름을 누르면 그 학문을 가리킨다', async () => {
    render(<App initial={{ screen: 'fields', index: 0 }} />)
    await userEvent.click(fieldButton('문학'))
    expect(currentField()).toBe('문학')
    expect(fieldButton('문학')).toHaveFocus()
    expect(bookList()).toHaveAccessibleName('문학의 책')
  })

  it('다이얼 밖(책 위)에서 굴린 휠은 화면을 옮긴다(2026-12-08 5차): 아래 = 저자 화면, 위 = 신간 소개. 학문은 그대로', () => {
    useClock()
    render(<App initial={{ screen: 'fields', index: 0 }} />)
    wheel(200)
    expect(currentField()).toBe('심리')
    vi.setSystemTime(T0 + 1000)
    wheelOutside(200)
    expect(onScreen()).toBe('authors')
    vi.setSystemTime(T0 + 3000)
    fireEvent.wheel(document.querySelector('.app')!, { deltaY: -200 })
    expect(onScreen()).toBe('fields')
    expect(currentField()).toBe('심리')
    vi.setSystemTime(T0 + 5000)
    wheelOutside(-200)
    expect(onScreen()).toBe('shelf') // 서가로 돌아온 뒤 신간 소개로 간다(8차: tests/Screens.test.tsx)
  })

  it('다이얼 위의 휠은 낱말이 없는 빈 자리에서도 다이얼을 돌린다', () => {
    useClock()
    render(<App initial={{ screen: 'fields', index: 0 }} />)
    fireEvent.wheel(document.querySelector('.fdial__wheel')!, { deltaY: 200 })
    expect(currentField()).toBe('심리')
  })

  it('휠은 한 번 굴릴 때 한 칸이고, 걸음 사이 최소 간격 동안의 휠은 버린다', () => {
    useClock()
    render(<App initial={{ screen: 'fields', index: 0 }} />)
    wheel(200)
    expect(currentField()).toBe('심리')
    // 같은 손짓의 나머지(관성)
    wheel(200)
    vi.setSystemTime(T0 + FIELD_STEP_MS - 20)
    wheel(200)
    expect(currentField()).toBe('심리')
    // 연달아 굴리면 이어서 넘어간다
    vi.setSystemTime(T0 + FIELD_STEP_MS + 10)
    wheel(200)
    expect(currentField()).toBe('예술')
    vi.setSystemTime(T0 + 2 * FIELD_STEP_MS + 20)
    wheel(-200)
    expect(currentField()).toBe('심리')
  })

  it('다이얼 위의 휠도 끝에서 멈춘다: 철학에서 위는 그대로, 과학에서 아래는 저자 화면(2026-12-08 2차)', () => {
    useClock()
    render(<App initial={{ screen: 'fields', index: 0 }} />)
    wheel(-200)
    expect(onScreen()).toBe('fields')
    expect(currentField()).toBe('철학')
    fireEvent.keyDown(window, { key: 'End' })
    vi.setSystemTime(T0 + 2000)
    wheel(200)
    expect(onScreen()).toBe('authors')
  })

  it('`분류로 보기`를 누른 직후, 보기가 바뀌는 동안의 휠은 다이얼을 돌리지 않는다(전환 잠금)', () => {
    useClock()
    render(<App initial={{ screen: 'shelf', index: 0 }} />)
    fireEvent.click(screen.getByRole('button', { name: '분류로 보기' }))
    expect(onScreen()).toBe('fields')
    vi.setSystemTime(T0 + 500)
    wheel(200)
    vi.setSystemTime(T0 + viewShiftMs('leave') - 20)
    wheel(200)
    expect(currentField()).toBe('철학')
    vi.setSystemTime(T0 + viewShiftMs('leave') + 400)
    wheel(200)
    expect(currentField()).toBe('심리')
  })

  it('누르고 있는 키(자동 반복)는 최소 간격마다 한 칸씩 돌고, 철학에서 멈춘다(화면은 그대로)', () => {
    useClock()
    render(<App initial={{ screen: 'fields', index: 0 }} />)
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    fireEvent.keyDown(window, { key: 'ArrowDown', repeat: true })
    vi.setSystemTime(T0 + 30)
    fireEvent.keyDown(window, { key: 'ArrowDown', repeat: true })
    expect(currentField()).toBe('심리')
    vi.setSystemTime(T0 + FIELD_STEP_MS + 10)
    fireEvent.keyDown(window, { key: 'ArrowDown', repeat: true })
    expect(currentField()).toBe('예술')
    // 위로 누르고 있어도 철학에서 멈춘다(예술에서 두 칸. 과학으로 넘어가지 않는다)
    for (let i = 1; i <= 4; i++) {
      vi.setSystemTime(T0 + 5000 + i * (FIELD_STEP_MS + 10))
      fireEvent.keyDown(window, { key: 'ArrowUp', repeat: true })
    }
    expect(currentField()).toBe('철학')
    expect(onScreen()).toBe('fields')
  })

  it('세로 쓸기는 어디서 시작하든 다이얼을 돌린다(철학에서 위로는 멈춘다. 2026-12-08 2차)', () => {
    render(<App initial={{ screen: 'fields', index: 0 }} />)
    let area: Element = document.querySelector('.fdial')!
    const swipe = (from: number, to: number) => {
      fireEvent.pointerDown(area, { clientX: 300, clientY: from, button: 0, pointerId: 1 })
      fireEvent.pointerMove(area, { clientX: 305, clientY: to, pointerId: 1 })
      fireEvent.pointerUp(area, { clientX: 305, clientY: to, pointerId: 1 })
    }
    swipe(400, 300)
    expect(currentField()).toBe('심리')
    swipe(300, 400)
    expect(currentField()).toBe('철학')
    swipe(300, 400)
    expect(currentField()).toBe('철학')
    expect(onScreen()).toBe('fields')
    // 다이얼 밖(책 자리)에서 쓸어도 다이얼이 돈다
    area = document.querySelector('.fields__content > :not(.fdial)')!
    swipe(400, 300)
    expect(onScreen()).toBe('fields')
    expect(currentField()).toBe('심리')
  })

  it('키보드로 학문을 바꾸면 화면 밖에서는 알림으로 전한다', () => {
    render(<App initial={{ screen: 'fields', index: 0 }} />)
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(status()).toHaveTextContent(/^심리, 2권$/)
  })
})
