import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { BracketButton } from '../chrome/BracketButton'
import { LOGO_ALT, logoSrc } from '../chrome/logoSrc'
import type { Blurb } from '../data/blurbs'
import { myeongColorFor } from '../data/myeongColors'
import { JUKEBOX_MOTION } from './jukebox'
import { JukeboxCard } from './JukeboxCard'
import { makeMyeongMask, type MyeongMask } from './myeongMask'
import type { JukeboxView } from './useJukebox'
import '../app/fonts.css'
import './intro.css'

interface Props {
  /**
   * 서가로 내려간다: 키보드로 `[ 서가 보기 ]`를 눌렀거나(`'button'`: 포커스가 서가의 가운데 책으로 간다),
   * 아래에 비치는 책 자리를 마우스로 눌렀다(`'peek'`: 휠처럼 포커스는 그대로 둔다)
   */
  onOpenShelf: (from: 'button' | 'peek') => void
  /**
   * 웰컴의 주크박스(2026-12-07. `useJukebox.ts`): 단계, 뽑힌 책, 색을 입힌 책, 로고 묶음을 옮길 양, 기준선 넷의 배치.
   * 주지 않으면(넣지 않는 환경) 지금의 웰컴 그대로다. 로고 묶음의 자리와 '명'의 색, 그리고 뽑힌 책의 글·영상(`JukeboxCard`)에 쓴다:
   * 책이 올라와 있는 동안(단계 lift·hold)에 글과 영상이 놓이고, 내려가기 시작하면(drop) 걷힌다
   */
  jukebox?: JukeboxView
  /** 주크박스에서 뽑힌 책의 앞표지나 도서명을 눌렀다: 그 책의 책 페이지로(Q3) */
  onOpenBook?: (no: number) => void
  /** 주크박스의 멈춤(Q13): 포인터·키보드 포커스·영상 재생으로 잡았다(true)·놓았다(false) */
  onJukeboxHold?: (held: boolean) => void
  /** 주크박스의 조작부 `다음`을 눌렀다(2026-12-08): 다음 책으로 넘긴다 */
  onJukeboxSkip?: () => void
  /** 주크박스의 조작부 일시정지(멈춘 동안에는 재생 삼각형)를 눌렀다: 일시정지를 켜고 끈다(상태는 `jukebox.paused`) */
  onJukeboxPause?: () => void
  /** 뽑힌 책의 문장을 고르는 0~1의 무작위(테스트용). 주지 않으면 `Math.random` */
  random?: () => number
  /** 권별 부제(테스트용). 주지 않으면 `data/blurbs.ts` */
  blurbs?: Readonly<Record<number, Blurb>>
  /** 로고의 '명' 마스크가 준비됐다: App이 헤더의 로고에도 같은 덮개를 건다(웰컴을 떠날 때 날아가는 로고의 '명' 색) */
  onMyeong?: (mask: MyeongMask) => void
  /**
   * 뽑힌 책이 책 페이지로 날아가는 중(`'out'`: 로고 묶음이 걷힌다) / 날아서 돌아오는 중(`'in'`: 로고 묶음이 다시 나타난다).
   * 2026-12-07 3차. 그 밖에는 주지 않는다
   */
  hop?: 'out' | 'in'
}

/** 주크박스의 시간을 CSS에 넘긴다(`intro.css`의 로고 묶음과 '명' 덮개) */
const JUKEBOX_STYLE = { '--lockup-ms': `${JUKEBOX_MOTION.lockupMs}ms`, '--myeong-ms': `${JUKEBOX_MOTION.colorMs}ms` }

const px = (n: number) => `${Math.round(n * 10) / 10}px`

/** 주크박스의 문장이 쓰는 서체(`intro.css`의 `.juke__quote`. 선언은 `app/fonts.css`): 첫 책이 올라오기 전에 미리 받아 둔다 */
const QUOTE_FONT = "400 1em 'Gowun Dodum'"

/** 시리즈의 캐치프레이즈. 서 · 가 · 명 · 강 네 글자 위에 점을 찍어 시리즈 이름을 읽어 낸다 */
export const CATCHPHRASE = '서울대 가지 않아도 들을 수 있는 명강의'

/** 캐치프레이즈를 조각으로: 점을 찍는 글자(`dot`)와 그 사이의 글 */
const PHRASE: readonly { text: string; dot?: true }[] = [
  { text: '서', dot: true },
  { text: '울대 ' },
  { text: '가', dot: true },
  { text: '지 않아도 들을 수 있는 ' },
  { text: '명', dot: true },
  { text: '강', dot: true },
  { text: '의' },
]

/** 인트로의 큰 로고: 밝은 바탕용 두 색 로고. 로고가 한 벌이 아니면 그 그림, 없으면 글자 */
const BIG_LOGO = logoSrc === null ? null : typeof logoSrc === 'string' ? logoSrc : logoSrc.ink
/** `public/logo-ink.png`의 크기(그림이 오기 전에도 자리가 튀지 않게 적어 둔다) */
const BIG_LOGO_SIZE = { width: 552, height: 159 }

/**
 * 인트로 화면(서가 위의 첫 화면): 큰 로고와 그 아래의 캐치프레이즈가 한 묶음(로고의 폭에 맞춘 한 줄).
 * 캐치프레이즈의 점은 글자 위에 놓는 글꼴의 점 `•`이다(`.intro__dot::before`). 페이지가 처음 뜰 때 한 번,
 * 로고 → 캐치프레이즈 → 점(서 → 가 → 명 → 강) 순서로 등장한다(`intro.css`).
 * 화면 맨 아래에는 서가의 책 머리가 비친다(2026-11-24): 이 화면이 그리는 것이 아니라 서가 화면을 위로 당겨 놓은 것이다
 * (`intro.css`, 치수는 `peek.ts`). 아래에 무언가 있다는 신호는 그것뿐이다(화살표·글자 없음).
 * 휠·키보드·쓸기로 서가로 내려가는 것은 App이 맡는다. 여기에는 같은 일을 하는 것 둘을 둔다:
 * - `.intro__peek`: 비치는 책 자리를 덮는 보이지 않는 판. 마우스로 누르면 서가로 내려간다(장식이라 읽기 도구에는 없다.
 *   그 위의 서가 화면은 `inert`라 누름이 이 판으로 내려온다)
 * - `[ 서가 보기 ]`: 평소에는 보이지 않고 키보드 포커스가 왔을 때만 보인다(건너뛰기 링크 방식). 키보드·읽기 도구의 길이고,
 *   로고를 눌러 인트로에 왔을 때 포커스가 오는 곳이다
 * 주크박스(2026-12-07): 줄이 돌기 시작하면 로고 묶음이 왼쪽 위로 옮겨 가며 줄어들고(`data-away`), 책이 올라오면 로고의 '명'만
 * 그 권의 색이 된다. '명'은 로고 그림에서 뽑은 마스크로 덮은 색 면(`.intro__myeong`)이고 밑그림에서는 '명'을 지운다
 * (`myeongMask.ts`). 마스크가 준비되기 전에는 덮개를 보이지 않고 원래 로고를 그대로 둔다. 준비된 뒤 책이 올라오기 전과
 * 웰컴을 떠난 뒤에는 원래의 하늘색으로 칠한다('명'이 비는 순간이 없다).
 * 책이 올라와 있는 동안에는 그 책의 글과 영상(`JukeboxCard`: 도서명·돌린 부제와 저자·한 줄·편집자의 한 마디·앞표지 버튼·영상)이
 * 놓인다. 문장(한 줄)은 책이 상자에 놓인 뒤(단계 hold부터)에 타이핑된다
 */
export function Intro({ onOpenShelf, jukebox, onOpenBook, onJukeboxHold, onJukeboxSkip, onJukeboxPause, random, blurbs, onMyeong, hop }: Props) {
  let dots = 0
  // '명'의 마스크: 큰 로고 그림이 도착하면 한 번 만든다(밑그림으로 바꾼 그림이 다시 도착해도 또 만들지 않는다)
  const [myeong, setMyeong] = useState<MyeongMask | null>(null)
  const masked = useRef(false)
  const makeMask = (img: HTMLImageElement) => {
    if (masked.current) return
    masked.current = true
    const made = makeMyeongMask(img)
    setMyeong(made)
    if (made) onMyeong?.(made)
  }
  // '명'의 색 전환은 덮개가 원래 색으로 칠해진 뒤에만 건다: 준비된 그리기의 모습(하늘색, 전환 없음)을 브라우저가 받아들이게
  // 한 다음(강제로 한 번 계산시킨다) 표시를 붙인다. 준비되는 순간이 '투명 → 하늘색'의 전환으로 돌지 않는다
  const coverRef = useRef<HTMLSpanElement>(null)
  const [armed, setArmed] = useState(false)
  useLayoutEffect(() => {
    if (!myeong || armed) return
    if (coverRef.current) void getComputedStyle(coverRef.current).backgroundColor
    setArmed(true)
  }, [myeong, armed])
  // 문장의 서체(고운 돋움)는 주크박스가 켜질 때 미리 받아 둔다: 첫 문장이 놓인 뒤에 글꼴이 바뀌어 줄바꿈이 달라지는 일을 줄인다
  // (늦게 와도 `JukeboxCard`가 글꼴이 도착하면 글자 크기를 다시 맞춘다)
  const jukeboxOn = jukebox?.on === true
  useEffect(() => {
    if (!jukeboxOn) return
    try {
      document.fonts?.load?.(QUOTE_FONT, '가')?.catch?.(() => {})
    } catch {
      // 글꼴 API가 없거나 막힌 환경: 글이 놓일 때 브라우저가 받는다
    }
  }, [jukeboxOn])
  const away = jukebox?.away === true && jukebox.shift !== null
  const shift = away ? jukebox.shift : null
  const tint = jukebox && jukebox.tinted !== null ? myeongColorFor(jukebox.tinted) : null
  // 뽑힌 책의 글과 영상: 책이 올라와 있는 동안(올라오는 중·머무는 중)에 놓이고, 내려가기 시작하면 걷힌다(그 뒤 줄이 돌면 없앤다)
  // 책이 책 페이지로 떠나는 동안(`leave`)에도 걷힌다
  const shown =
    jukebox?.on && (jukebox.phase === 'lift' || jukebox.phase === 'hold' || jukebox.phase === 'drop' || jukebox.phase === 'leave')
  const card = shown && jukebox.picked && jukebox.layout ? { no: jukebox.picked.no, layout: jukebox.layout } : null
  // 책 페이지로 날아가던 책이 도중에 돌아왔다(브라우저의 뒤로 가기: 단계가 leave에서 lift로 바로 간다): 걷혔던 글을 되살리지 않고
  // 새로 놓는다(2026-12-08 검수 지적). 평소의 닫기처럼 글이 등장의 박자로 다시 나오고 문장은 책이 놓인 뒤 처음부터 타이핑된다.
  // 같은 인스턴스로 두면 걷힘(불투명도 0)이 한 프레임에 풀리고 다 찍힌 문장이 그대로 보였다
  const toPage = jukebox?.on === true && jukebox.phase === 'leave'
  const [wasLeaving, setWasLeaving] = useState(false)
  const [visit, setVisit] = useState(0)
  if (toPage !== wasLeaving) {
    setWasLeaving(toPage)
    if (!toPage) setVisit(visit + 1)
  }
  // 키보드로 조작부의 `다음`을 눌러 넘겼으면 다음에 올라온 책의 `다음`으로 포커스를 잇는다(그 책의 글이 놓일 때 받아 간다).
  // 넘어가지 않을 누름(머무는 중이 아니다)은 적지 않고, 주크박스가 꺼지면 버린다
  const refocus = useRef(false)
  const canSkip = jukebox?.on === true && jukebox.phase === 'hold'
  const skip = (byKeys: boolean) => {
    refocus.current = byKeys && canSkip
    onJukeboxSkip?.()
  }
  useEffect(() => {
    if (!jukeboxOn) refocus.current = false
  }, [jukeboxOn])
  return (
    <section
      className="intro"
      aria-labelledby="intro-title"
      data-jukebox={jukebox?.on ? jukebox.phase : undefined}
      data-book={jukebox?.picked?.no}
      data-hop={hop}
      style={JUKEBOX_STYLE as CSSProperties}
    >
      <div className="intro__content">
        <div
          className="intro__lockup"
          data-away={away ? '' : undefined}
          style={
            shift
              ? ({ '--lockup-x': px(shift.x), '--lockup-y': px(shift.y), '--lockup-scale': `${shift.scale}` } as CSSProperties)
              : undefined
          }
        >
          {/* 책 페이지에서 돌아온 뒤 포커스를 받는다(`tabindex="-1"`, 테두리 없음: 포커스 링도 `[ 서가 보기 ]`도 나타나지 않는다) */}
          <h1 id="intro-title" className="intro__logo" tabIndex={-1}>
            {BIG_LOGO ? (
              <img
                src={myeong?.base ?? BIG_LOGO}
                alt={LOGO_ALT}
                {...BIG_LOGO_SIZE}
                // 이미 받아 둔 그림이면(다시 그려진 화면) load가 오지 않는다: 붙을 때 바로 본다
                ref={(img) => {
                  if (img?.complete && img.naturalWidth > 0) makeMask(img)
                }}
                onLoad={(e) => makeMask(e.currentTarget)}
              />
            ) : (
              LOGO_ALT
            )}
            {BIG_LOGO && (
              <span
                className="intro__myeong"
                aria-hidden="true"
                ref={coverRef}
                data-ready={myeong ? '' : undefined}
                data-armed={armed ? '' : undefined}
                style={
                  {
                    ...(myeong && { '--myeong-mask': `url("${myeong.mask}")`, '--myeong-sky': myeong.sky }),
                    ...(tint && { '--myeong-color': tint }),
                  } as CSSProperties
                }
              />
            )}
          </h1>
          <p className="intro__phrase">
            {PHRASE.map((part, i) =>
              part.dot ? (
                <span key={i} className="intro__dot" data-text={part.text} style={{ '--i': dots++ } as CSSProperties}>
                  {part.text}
                </span>
              ) : (
                part.text
              ),
            )}
          </p>
        </div>
      </div>
      {card && (
        <JukeboxCard
          key={`${card.no}:${visit}`}
          no={card.no}
          layout={card.layout}
          leaving={jukebox?.phase === 'drop' || jukebox?.phase === 'leave'}
          placed={jukebox?.phase !== 'lift'}
          quote={jukebox?.quote}
          random={random}
          blurbs={blurbs}
          onOpenBook={onOpenBook}
          onHold={onJukeboxHold}
          paused={jukebox?.paused === true}
          onSkip={skip}
          onPause={onJukeboxPause}
          refocus={refocus}
        />
      )}
      <BracketButton className="intro__enter" onClick={() => onOpenShelf('button')}>
        서가 보기
      </BracketButton>
      <div className="intro__peek" aria-hidden="true" onClick={() => onOpenShelf('peek')} />
    </section>
  )
}
