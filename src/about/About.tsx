import { SITE_INFO } from '../data/siteInfo'
import { logoSrc } from '../chrome/logoSrc'
import { YOUTUBE_URL } from '../menu/Menu'
import { InstagramMark, XMark, YoutubeMark } from './socialMarks'
import './about.css'

const SOCIAL = [
  { href: YOUTUBE_URL, label: '유튜브', Mark: YoutubeMark },
  { href: SITE_INFO.instagram, label: '인스타그램', Mark: InstagramMark },
  { href: SITE_INFO.x, label: 'X', Mark: XMark },
] as const

/** 어두운 바탕(암전)이라 흰 글자 로고 */
const LOGO = logoSrc && typeof logoSrc === 'object' ? logoSrc.paper : logoSrc

/**
 * 캐치프레이즈를 조각으로: 앞에서부터 `dotted`의 글자를 차례로 찾아 강조점을 찍는다
 * ('서울대'의 서, '가지'의 가, '명강의'의 명·강. 웰컴 화면의 캐치프레이즈와 같은 자리)
 */
function catchParts(text: string, dotted: readonly string[]) {
  const parts: { text: string; dot?: true }[] = []
  let rest = text
  for (const ch of dotted) {
    const at = rest.indexOf(ch)
    if (at < 0) break
    if (at > 0) parts.push({ text: rest.slice(0, at) })
    parts.push({ text: ch, dot: true })
    rest = rest.slice(at + ch.length)
  }
  if (rest) parts.push({ text: rest })
  return parts
}

const CATCH = catchParts(SITE_INFO.catchphrase, SITE_INFO.dotted)

/**
 * 사이트 소개(2026-12-08 편집자 요청): 저자 화면에서 한 번 더 내리면 '듣는 서가명강'이 헤더 바로 아래까지 올라가고,
 * 그 아래에 선 한 줄과 함께 나타나는 맨 아래 칸이다. 저자 자리 안에 놓인다(App).
 * 왼쪽 = 서가명강 로고 + 작은 캐치프레이즈(서·가·명·강 위에 강조점), 그 아래 안내 두 줄 / 가운데 = 문의 메일·전화(글자일 뿐, 링크 아님) /
 * 오른쪽 = 유튜브·인스타그램·X 로고(평소 회색, 마우스를 대면 흰색) / 맨 아래 = 저작권 줄. 선은 왼쪽에서 그어지고, 칸들은 차례로 떠오른다(about.css).
 * 글과 주소는 `data/siteInfo.ts`.
 */
export function About({ shown }: { shown: boolean }) {
  return (
    // 저자 화면에서는 화면 밖에 있다: Tab·읽기 프로그램이 보이지 않는 링크에 가지 않게 막는다
    <footer className="about" aria-labelledby="about-title" inert={!shown} aria-hidden={shown ? undefined : true}>
      <h2 id="about-title" className="about__anchor sr-only" tabIndex={-1}>
        사이트 소개
      </h2>
      <div className="about__rule" aria-hidden="true" />
      <div className="about__grid">
        <div className="about__col about__brand">
          <p className="about__name">
            {LOGO ? <img className="about__logo" src={LOGO} alt={SITE_INFO.name} /> : SITE_INFO.name}
            <span className="about__catch">
              {CATCH.map((part, i) =>
                part.dot ? (
                  <span key={i} className="about__dot">
                    {part.text}
                  </span>
                ) : (
                  part.text
                ),
              )}
            </span>
          </p>
          {SITE_INFO.note.map((line) => (
            <p key={line} className="about__note">
              {line}
            </p>
          ))}
        </div>
        <div className="about__col about__contact">
          <p>
            <span className="about__key">Inquiries</span>{' '}
            <span className="about__value">{SITE_INFO.email}</span>
          </p>
          <p>
            <span className="about__key">{SITE_INFO.telLabel}</span>{' '}
            <span className="about__value">{SITE_INFO.tel}</span>
          </p>
        </div>
        <div className="about__col about__social">
          {SOCIAL.map(({ href, label, Mark }) => (
            <a key={label} href={href} target="_blank" rel="noopener noreferrer" aria-label={`${label}, 새 창`}>
              <Mark />
            </a>
          ))}
        </div>
      </div>
      <p className="about__copyright">{SITE_INFO.copyright}</p>
    </footer>
  )
}
