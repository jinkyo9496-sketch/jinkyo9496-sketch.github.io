import { render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { About } from '../src/about/About'
import { SITE_INFO } from '../src/data/siteInfo'
import { YOUTUBE_URL } from '../src/menu/Menu'

describe('About: 사이트 소개(2026-12-08)', () => {
  it('보이지 않는 제목(포커스 자리)과 footer가 있다', () => {
    const { container } = render(<About shown />)
    const anchor = container.querySelector('.about__anchor')!
    expect(anchor).toHaveAttribute('tabindex', '-1')
    expect(anchor).toHaveClass('sr-only')
    expect(screen.getByRole('contentinfo')).toBeInTheDocument()
  })

  it('왼쪽: 서가명강 로고(어두운 바탕용 흰 글자) + 그 오른쪽의 작은 캐치프레이즈, 그 아래 두 줄 안내(2026-12-08 편집자)', () => {
    const { container } = render(<About shown />)
    const name = container.querySelector('.about__name')!
    const logo = name.querySelector('img.about__logo')!
    expect(logo).toHaveAttribute('src', '/logo-paper.png')
    expect(logo).toHaveAttribute('alt', '서가명강')
    expect(name.querySelector('.about__catch')).toHaveTextContent('서울대 가지 않아도 들을 수 있는 명강의')
    const lines = [...container.querySelectorAll('.about__note')].map((el) => el.textContent)
    expect(lines).toEqual(['서가명강은 (주)북이십일의 도서 시리즈입니다.', '매달 첫 번째 주 수요일 신간이 출간됩니다.'])
    expect(container).not.toHaveTextContent('21세기북스 인문 교양 시리즈')
    expect(container.querySelector('.about__label')).toBeNull()
  })

  it('캐치프레이즈의 서·가·명·강 위에 강조점(웰컴 화면처럼)', () => {
    const { container } = render(<About shown />)
    const dots = [...container.querySelectorAll('.about__catch .about__dot')].map((el) => el.textContent)
    expect(dots).toEqual(['서', '가', '명', '강'])
    const css = readFileSync('src/about/about.css', 'utf8')
    expect(css).toMatch(/\.about__dot::before \{[^}]*content:\s*'•'/)
  })

  it('가운데: 문의 메일과 그 아래 전화. 글자일 뿐 링크가 아니다(누르지도, 반응하지도 않는다. 2026-12-08 편집자)', () => {
    const { container } = render(<About shown />)
    const rows = [...container.querySelectorAll('.about__contact > p')].map((el) => el.textContent)
    expect(rows).toEqual(['Inquiries book21@book21.co.kr', 'Tel. 031-955-2746'])
    expect(container.querySelector('.about__contact a')).toBeNull()
    expect(screen.queryByRole('link', { name: 'book21@book21.co.kr' })).toBeNull()
    expect(screen.queryByRole('link', { name: '031-955-2746' })).toBeNull()
  })

  it('밑선: 1행은 로고·캐치프레이즈·Inquiries, 2행은 첫 안내 문장·Tel.이 한 줄에 놓인다(격자의 같은 행, 글줄 맞춤)', () => {
    const css = readFileSync('src/about/about.css', 'utf8')
    expect(css).toMatch(/\.about__grid \{[^}]*align-items:\s*baseline/)
    expect(css).toMatch(/\.about__brand,\s*\.about__contact \{[^}]*display:\s*contents/)
    expect(css).toMatch(/\.about__name \{[^}]*grid-row:\s*1/)
    expect(css).toMatch(/\.about__contact > p:first-child \{[^}]*grid-row:\s*1/)
    expect(css).toMatch(/\.about__brand > \.about__note:nth-child\(2\) \{[^}]*grid-row:\s*2/)
    expect(css).toMatch(/\.about__contact > p:last-child \{[^}]*grid-row:\s*2/)
  })

  it('글자는 Inquiries·Tel.처럼 회색이 든 색이다(흰색이 아니다)', () => {
    const css = readFileSync('src/about/about.css', 'utf8')
    expect(css).toMatch(/\.about__note \{[^}]*color:\s*var\(--about-soft\)/)
    expect(css).toMatch(/\.about__value \{[^}]*color:\s*var\(--about-soft\)/)
  })

  it('오른쪽: 유튜브·인스타그램·X 로고가 차례로, 각자의 주소를 새 창으로 연다', () => {
    const { container } = render(<About shown />)
    const links = [...container.querySelectorAll<HTMLAnchorElement>('.about__social > a')]
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      YOUTUBE_URL,
      'https://www.instagram.com/21c_sgmk/',
      'https://x.com/sgmk21',
    ])
    expect(links.map((a) => a.getAttribute('aria-label'))).toEqual(['유튜브, 새 창', '인스타그램, 새 창', 'X, 새 창'])
    for (const a of links) {
      expect(a).toHaveAttribute('target', '_blank')
      expect(a).toHaveAttribute('rel', expect.stringContaining('noopener'))
      expect(a.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    }
  })

  it('맨 아래: 저작권 줄', () => {
    const { container } = render(<About shown />)
    expect(container.querySelector('.about__copyright')).toHaveTextContent('© (주)북이십일. All rights reserved.')
    expect(SITE_INFO.copyright).toBe('© (주)북이십일. All rights reserved.')
  })

  it('로고는 평소 회색, 마우스를 대면 흰색(종이색)이다: 어두운 바탕이라 먹색은 보이지 않는다(2026-12-08 편집자)', () => {
    const css = readFileSync('src/about/about.css', 'utf8')
    expect(css).toMatch(/\.about__social > a \{[^}]*color:\s*var\(--about-icon\)/)
    expect(css).toMatch(/\.about__social > a:hover[^{]*\{[^}]*color:\s*var\(--shelf-paper\)/)
  })

  it('사이트 소개 화면에서는 링크가 눌린다: 저자 화면 틀의 pointer-events: none을 되살린다', () => {
    const css = readFileSync('src/about/about.css', 'utf8')
    expect(css).toMatch(/\.screens\[data-screen='about'\] \.about \{[^}]*pointer-events:\s*auto/)
  })

  it('사이트 소개 화면이 아닐 때(저자 화면)는 inert라 Tab이 보이지 않는 링크에 가지 않는다', () => {
    const { container, rerender } = render(<About shown={false} />)
    const footer = container.querySelector('.about')!
    expect(footer).toHaveAttribute('inert')
    expect(footer).toHaveAttribute('aria-hidden', 'true')
    rerender(<About shown />)
    expect(footer).not.toHaveAttribute('inert')
    expect(footer).not.toHaveAttribute('aria-hidden')
  })

  it('사이트 소개 칸은 저자 칸 바로 아래에 놓이고, 올린 만큼(--about-lift)의 높이다', () => {
    const css = readFileSync('src/about/about.css', 'utf8')
    expect(css).toMatch(/\.about \{[^}]*top:\s*calc\(var\(--authors-top, 0px\) \+ var\(--authors-h, 50vh\) - var\(--about-squeeze, 0px\)\)/)
    expect(css).toMatch(/\.about \{[^}]*height:\s*calc\(var\(--about-lift, 160px\) \+ var\(--about-squeeze, 0px\)\)/)
    const authors = readFileSync('src/authors/authors.css', 'utf8')
    expect(authors).toMatch(/\.screens\[data-screen='about'\] \.authors \{[^}]*height:\s*calc\(var\(--authors-h, 50vh\) - var\(--about-squeeze, 0px\)\)/)
  })
})
