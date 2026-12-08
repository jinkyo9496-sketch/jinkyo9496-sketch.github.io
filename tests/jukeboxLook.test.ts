import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { JUKEBOX_CONTROLS } from '../src/intro/jukebox'
import { JUKEBOX_NOTE } from '../src/intro/jukeboxText'

/** 웰컴의 주크박스(슬라이스 5·6·7): 글과 영상의 모양(`intro.css`). 화면의 기준은 예시 `prototype/intro-jukebox.html` */
const css = readFileSync(resolve(process.cwd(), 'src/intro/intro.css'), 'utf8').replace(/\r/g, '')
const rule = (selector: string) => {
  const at = css.indexOf(`\n${selector} {`)
  expect(at, selector).toBeGreaterThan(-1)
  return css.slice(at).split('}')[0]
}

describe('주크박스의 글 (intro.css)', () => {
  it('글은 먹 한 색이고, 판 자체는 누름을 받지 않는다', () => {
    expect(rule('.juke')).toContain('color: var(--ink);')
    expect(rule('.juke')).toContain('pointer-events: none;')
  })

  it('도서명: 굵기 800의 한 줄, 위첨자 권 번호', () => {
    const title = rule('.juke__title')
    expect(title).toContain('font-weight: 800;')
    expect(title).toContain('white-space: nowrap;')
    expect(title).toContain('line-height: 1.15;')
    expect(rule('.juke__title sup')).toContain('font-size: 0.34em;')
    expect(rule('.juke__title sup')).toContain('vertical-align: top;')
  })

  it('돌린 글: 글자째 90도 돌려 아래로 흐르는 한 줄. 부제 700, 소속과 저자는 0.68em·500이고 부제와 0.9em 떨어진다', () => {
    const side = rule('.juke__side')
    expect(side).toContain('writing-mode: vertical-rl;')
    expect(side).toContain('text-orientation: sideways;')
    expect(side).toContain('white-space: nowrap;')
    expect(rule('.juke__side p')).toContain('display: inline;')
    expect(rule('.juke__sub')).toContain('font-weight: 700;')
    expect(rule('.juke__by')).toContain('font-size: 0.68em;')
    expect(rule('.juke__by')).toContain('font-weight: 500;')
    expect(rule('.juke__sub + .juke__by')).toContain('margin-inline-start: 0.9em;')
  })

  it('문장: 고운 돋움(2026-12-07 편집자 지정. 한 굵기뿐이라 400, 가짜 굵기를 만들지 않는다), 왼쪽 위에서 시작하는 왼쪽 맞춤, 낱말 단위로 고르게 줄을 바꾼다', () => {
    const quote = rule('.juke__quote')
    expect(quote).toContain("font-family: 'Gowun Dodum', 'Pretendard', system-ui, sans-serif;")
    expect(quote).toContain('font-weight: 400;')
    expect(quote).toContain('font-synthesis: none;')
    expect(quote).not.toContain('font-weight: 800;')
    expect(quote).toContain('place-items: start;')
    expect(quote).toContain('text-align: left;')
    expect(quote).toContain('text-wrap: balance;')
    expect(quote).toContain('word-break: keep-all;')
  })

  it('문장의 타이핑: 아직 나오지 않은 글자는 자리를 차지한 채 보이지 않는다(줄바꿈이 흔들리지 않는다). 문장은 떠오르지 않는다', () => {
    expect(rule('.juke__untyped')).toContain('visibility: hidden;')
    expect(rule('.juke__untyped')).not.toMatch(/display:\s*none/)
    expect(rule('.juke__quote-text')).not.toContain('animation')
  })

  it('고운 돋움은 주크박스에서 문장에만 쓴다(그 밖의 글은 Pretendard)', () => {
    const juke = css.slice(css.indexOf('── 주크박스의 글과 영상'))
    expect(juke.match(/font-family/g)).toHaveLength(1)
  })

  it('편집자의 한 마디: Pretendard(서체를 따로 정하지 않는다), 위에 가는 선·이름표·한 문단(신간 소개와 같은 표기). 치수의 비율은 계산(JUKEBOX_NOTE)과 같다', () => {
    const body = rule('.juke__note-body')
    expect(body).toContain('border-top: 1px solid var(--rule);')
    expect(body).toContain(`padding-top: ${JUKEBOX_NOTE.padTop}em;`)
    expect(JUKEBOX_NOTE.rulePx).toBe(1)
    const label = rule('.juke__note-label')
    expect(label).toContain(`font-size: ${JUKEBOX_NOTE.labelScale}em;`)
    expect(label).toContain(`line-height: ${JUKEBOX_NOTE.labelLine};`)
    expect(label).toContain('font-weight: 600;')
    expect(label).toContain('white-space: nowrap;')
    const text = rule('.juke__note-text')
    expect(text).toContain(`margin: ${JUKEBOX_NOTE.gap}em 0 0;`)
    expect(text).toContain(`line-height: ${JUKEBOX_NOTE.lineHeight};`)
    expect(text).toContain('font-weight: 400;')
    expect(text).toContain('word-break: keep-all;')
    // 계산이 넉넉히 잡은 글자 폭보다 넓어지지 않게: 글자 사이를 벌리지 않는다
    expect(text).not.toContain('letter-spacing')
    // 넘치는 글은 상자가 자른다(계산으로는 넘치지 않는다)
    expect(rule('.juke__note')).toContain('overflow: hidden;')
  })

  it('편집자의 한 마디와 영상은 같은 방식으로 떠오른다(영상이 한 박자 뒤)', () => {
    expect(rule('.juke__note-body')).toContain('animation: juke-fade var(--juke-fade-ms, 460ms) var(--ease-shelf) var(--juke-fade-at, 500ms) backwards;')
    expect(rule('.juke__video')).toMatch(/animation: juke-fade var\(--juke-fade-ms, 460ms\) var\(--ease-shelf\)\s+calc\(var\(--juke-fade-at, 500ms\) \+ var\(--juke-fade-step, 140ms\)\) backwards;/)
    expect(rule('.juke__title')).toContain('animation: juke-title var(--juke-title-ms, 600ms) var(--ease-shelf) var(--juke-title-at, 500ms) backwards;')
    expect(rule('.juke__side')).toContain('animation: juke-side var(--juke-side-ms, 600ms) var(--ease-shelf) var(--juke-side-at, 500ms) backwards;')
  })

  it('걷힐 때는 걷히는 시간(--juke-out-ms)에 걸쳐 흐려진다', () => {
    const out = rule('.juke[data-out]')
    expect(out).toContain('opacity: 0;')
    expect(out).toContain('transition: opacity var(--juke-out-ms, 260ms) linear;')
  })

  it('글에 이탤릭·그라데이션·hex 색을 쓰지 않는다', () => {
    const juke = css.slice(css.indexOf('── 주크박스의 글과 영상'))
    expect(juke).not.toMatch(/italic|gradient|#[0-9a-fA-F]{3,8}\b/)
  })
})

describe('주크박스의 영상 (intro.css)', () => {
  it('모서리는 신간 소개의 영상과 같은 --corner이고, 그 밖에는 둥근 모서리가 없다', () => {
    expect(rule('.juke__video')).toContain('border-radius: var(--corner);')
    const juke = css.slice(css.indexOf('── 주크박스의 글과 영상'))
    expect(juke.match(/border-radius/g)).toHaveLength(1)
  })

  it('썸네일은 16:9 상자를 채우게 자른다', () => {
    expect(rule('.juke__video img,\n.juke__video iframe')).toContain('object-fit: cover;')
  })

  it('재생 표시는 평소에 없고, 포인터를 올리거나 키보드 포커스가 오면 ▶ 하나가 나타난다(2026-12-08 편집자 요청: 깔린 네모 없음)', () => {
    const play = rule('.juke__play')
    expect(play).toContain('opacity: 0;')
    expect(play).toContain('clip-path: polygon(0 0, 100% 50%, 0 100%);')
    expect(play).toContain('transition: opacity 200ms var(--ease-shelf);')
    expect(css).not.toContain('.juke__play::after')
    expect(rule('  .juke__video:hover .juke__play')).toContain('opacity: 1;')
    expect(rule('.juke__video:focus-visible .juke__play')).toContain('opacity: 1;')
  })

  it('어두운 그림에는 흰 ▶(기본·잴 수 없을 때도), 밝은 그림(data-tone=light)에는 어두운 ▶. 책 페이지에서도 바뀌지 않는 서가용 색', () => {
    expect(rule('.juke__play')).toContain('background: var(--shelf-paper);')
    expect(rule(".juke__video[data-tone='light'] .juke__play")).toContain('background: var(--shelf-ink);')
  })
})

describe('주크박스가 도는 동안의 헤더 (intro.css)', () => {
  it('바탕을 칠하지 않고 누름을 받지 않는다: 맨 윗선의 글(도서명·돌린 글·로고)을 덮지 않는다', () => {
    const header = rule('.app.app[data-jukebox] > .header')
    expect(header).toContain('background-color: transparent;')
    expect(header).toContain('background-image: none;')
    expect(header).toContain('pointer-events: none;')
  })
})

describe("헤더 로고의 '명' 덮개 (intro.css)", () => {
  it('웰컴에서는 큰 로고의 색을 따라가 두고, 떠나면 화면 전환의 시간에 걸쳐 원래 색으로 돌아간 뒤 걷힌다', () => {
    const cover = rule('.logo__pair > .logo__myeong')
    expect(cover).toContain('background-color: var(--myeong-tint, var(--myeong-sky, transparent));')
    expect(cover).toContain('opacity: 0;')
    expect(cover).toMatch(/transition:\s*background-color var\(--dur-screen\) var\(--ease-shelf\),\s*opacity 0s linear var\(--dur-screen\);/)
    const onIntro = rule(".app:has(> .screens[data-screen='intro']) > .header .logo[data-show='ink'] .logo__myeong")
    expect(onIntro).toContain('opacity: 1;')
    expect(onIntro).toContain('transition: none;')
  })
})

describe('주크박스의 영상 닫기 버튼 (intro.css. 2026-12-07 편집자 요청)', () => {
  it('대괄호·상자 없는 글자 버튼: 평소 --ink-2, 포인터·포커스에서 바탕은 그대로이고 글자만 --ink로 짙어진다', () => {
    // 같은 선택자가 자리 잡기의 묶음 끝에도 있다: 버튼의 모양은 뒤의 규칙
    const close = css.slice(css.lastIndexOf(String.fromCharCode(10) + '.juke__close {')).split('}')[0]
    expect(close).toContain('background: none;')
    expect(close).toContain('border: 0;')
    expect(close).toContain('color: var(--ink-2);')
    expect(close).toContain('min-height: 44px;')
    expect(close).toContain('translate: 0 -100%;')
    expect(css).toMatch(/@media \(hover: hover\) \{\s*\.juke__close:hover \{\s*color: var\(--ink\);\s*\}\s*\}/)
    const focus = rule('.juke__close:focus-visible')
    expect(focus).toContain('color: var(--ink);')
    expect(focus).not.toContain('background')
  })
})

describe('주크박스의 조작부: 일시정지 · 다음 (intro.css. 2026-12-08 편집자 요청)', () => {
  const part = css.slice(css.indexOf('── 주크박스의 조작부')).split('주크박스가 도는 동안 헤더')[0]

  it('상자·대괄호 없는 버튼 둘이 가로로 나란하다: 평소 --ink-2, 높이는 배치가 준 높이', () => {
    const row = rule('.juke__controls')
    expect(row).toContain('position: absolute;')
    expect(row).toContain('display: flex;')
    expect(rule('.juke__controls[data-on]')).toContain('pointer-events: auto;')
    const button = rule('.juke__controls > button')
    expect(button).toContain('height: 100%;')
    expect(button).toContain('background: none;')
    expect(button).toContain('border: 0;')
    expect(button).toContain('color: var(--ink-2);')
    // 같은 화면의 `영상 닫기`와 같은 전환
    expect(button).toContain('transition: color 160ms linear;')
  })

  it('일시정지: 누르는 영역 44px 안의 세로 막대 둘(11×14px 자리에 4px 막대 둘, 테두리로 그린다)', () => {
    expect(rule('.juke__pause')).toContain(`width: ${JUKEBOX_CONTROLS.hit}px;`)
    const bars = rule('.juke__pause::before')
    expect(bars).toContain('box-sizing: border-box;')
    expect(bars).toContain(`width: ${JUKEBOX_CONTROLS.glyphW}px;`)
    expect(bars).toContain(`height: ${JUKEBOX_CONTROLS.glyphH}px;`)
    expect(bars).toContain('border-inline: 4px solid currentColor;')
    expect(bars).not.toContain('background')
  })

  it('일시정지 중에는 같은 자리의 재생 삼각형(오른쪽을 가리킨다)으로 바뀐다. 색은 다른 버튼과 같다(눌린 색으로 남기지 않는다)', () => {
    const play = rule('.juke__pause[data-paused]::before')
    expect(play).toContain('border: 0;')
    expect(play).toContain('background: currentColor;')
    expect(play).toContain('clip-path: polygon(0 0, 100% 50%, 0 100%);')
    expect(part).not.toContain('aria-pressed')
    expect(part).not.toMatch(/\.juke__pause\[data-paused\] \{/)
  })

  it('다음: `영상 닫기`와 같은 글자 버튼(14px·500), 누르는 영역은 적어도 44px', () => {
    const next = rule('.juke__next')
    expect(next).toContain(`min-width: ${JUKEBOX_CONTROLS.hit}px;`)
    expect(next).toContain('font: inherit;')
    expect(next).toContain('font-size: 14px;')
    expect(next).toContain('font-weight: 500;')
    expect(next).toContain('letter-spacing: 0.02em;')
    expect(next).toContain('white-space: nowrap;')
  })

  it('포인터를 올리거나 키보드 포커스가 오면 그림·글자만 --ink가 된다(바탕 반전 없음)', () => {
    expect(part).toMatch(/@media \(hover: hover\) \{\s*\.juke__pause:hover,\s*\.juke__next:hover \{\s*color: var\(--ink\);\s*\}\s*\}/)
    const focus = rule('.juke__pause:focus-visible,\n.juke__next:focus-visible')
    expect(focus).toContain('color: var(--ink);')
    expect(focus).toContain('outline: 2px solid var(--ink);')
    expect(focus).not.toContain('background')
  })

  it('문장이 다 타이핑된 뒤에 나타난다(2026-12-08 3차 편집자 요청): 그 전에는 보이지도 눌리지도 않고, 켜지면(data-on) 옅게 떠오른다', () => {
    const row = rule('.juke__controls')
    expect(row).toContain('opacity: 0;')
    expect(row).toContain('visibility: hidden;')
    expect(row).toContain('pointer-events: none;')
    expect(row).toContain('transition: opacity 320ms var(--ease-shelf);')
    expect(row).not.toContain('animation')
    const on = rule('.juke__controls[data-on]')
    expect(on).toContain('opacity: 1;')
    expect(on).toContain('visibility: visible;')
  })

  it('삼각형 넘기기 버튼(◀·▶)은 없다. 둥근 모서리·그라데이션·hex 색·이탤릭도 쓰지 않는다', () => {
    expect(part.length).toBeGreaterThan(200)
    expect(css).not.toContain('.juke__arrow')
    expect(part).not.toMatch(/border-radius|italic|gradient|#[0-9a-fA-F]{3,8}\b/)
  })
})
