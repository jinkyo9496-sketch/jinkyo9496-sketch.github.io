import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { SHELF_HINT, usePointerHint } from '../chrome/PointerHint'
import { affiliations } from '../data/affiliations'
import { blurbs } from '../data/blurbs'
import { books, volumeNo } from '../data/books'
import { editorNotes } from '../data/editorNotes'
import { FEATURE_FINAL, featureCssVars, stepReached, type FeatureStep } from './timeline'
import './feature.css'

interface Props {
  /** 지금 단계(`timeline.ts`). App이 `useFeature`로 시간에 따라 넘긴다 */
  step: FeatureStep
  /** 전환 없이 그 모습으로 놓는다(서가에서 올라왔을 때: 애니메이션을 다시 돌리지 않는다) */
  instant?: boolean
  /** 이 화면이 보이는가. 보이지 않는 동안에는 영상을 멈추고, 한 번도 보인 적이 없으면 영상을 받지 않는다 */
  active: boolean
  /** 아래에 비치는 책 자리를 마우스로 눌렀다: 서가로 내려간다(휠처럼 포커스는 그대로 둔다) */
  onOpenShelf: () => void
  /** 다 펼쳐진 마지막 모습에서 목업을 눌렀다: 그 책(권 번호)의 상세 화면으로 간다 */
  onOpenBook?: (no: number) => void
  /** "다시 보기"를 눌렀다: 처음(말풍선)부터 다시 돈다(2026-12-08). 없으면 버튼을 두지 않는다 */
  onReplay?: () => void
}

/** 소개하는 신간의 번호. 도서명·부제·저자·소속·편집자의 한 마디는 이 번호로 데이터에서 읽는다 */
export const FEATURE_BOOK_NO = 48

/** 말풍선 셋(위에서부터). 편집자가 준 문구와 줄바꿈 그대로다 */
export const FEATURE_BUBBLES: readonly (readonly [string, string])[] = [
  ['AI는 어떻게 인간처럼', '이해하고 대답하는 걸까?'],
  ['AI가 말하는 원리를 알면', '생각의 탄생을 알 수 있을까?'],
  ['최전선 AI 연구자들이', '플라톤 철학을 주목하고 있다?'],
]

/** 말풍선을 밀어내고 올라오는 큰 문구(두 줄) */
export const FEATURE_CLAIM: readonly [string, string] = ['우리는 생각의 탄생을 목격한', '첫 세대가 될 것이다!']

/** 큰 문구에서 표지의 분홍 별색으로 칠하는 낱말(2026-12-04, 편집자 요청) */
export const FEATURE_CLAIM_SPOT = '생각의 탄생'

/**
 * 책 소개 문구(저자 아래, 편집자의 한 마디 위). 편집자가 준 글 그대로이고 신간 소개에만 쓴다
 * (전용 상수다: 책 페이지의 소개 `blurbs[48].summary`를 고쳐도 따라 바뀌지 않는다)
 */
export const FEATURE_PITCH =
  "'내가 이해 못해도 어쨌든 정답이긴 한' 결과를 내주는 기계와 함께하는 우리의 삶은 앞으로 어떻게 달라지게 될까? 한 권으로 살피는 인공지능 인식론의 최전선."

/**
 * 그림과 영상. 목업은 `public/feature/`의 투명 배경 816×1200, 영상은 유튜브에 올린 것의 ID다(2026-12-04, 편집자가 줬다.
 * 그 전에는 `public/feature/`의 영상 파일을 직접 틀었다: 그 파일은 지웠다)
 */
export const FEATURE_MEDIA = {
  mockup: '/feature/48_mockup.webp',
  mockupSize: { width: 816, height: 1200 },
  youtubeId: '6NF0NBKnbY8',
} as const

/** 유튜브 플레이어의 주소(쿠키를 심지 않는 주소). 조작 명령도 이 출처로만 보낸다 */
const YOUTUBE_ORIGIN = 'https://www.youtube-nocookie.com'

/**
 * 영상 자리에 넣는 유튜브 주소: 소리 없이 자동 재생(`autoplay`·`mute`: 소리가 있으면 브라우저가 자동 재생을 막는다),
 * 휴대폰에서도 제자리에서(`playsinline`), 끝난 뒤의 추천은 같은 채널 것만(`rel=0`), 밖에서 멈추고 틀 수 있게(`enablejsapi`)
 */
export const featureVideoSrc = (id: string) =>
  `${YOUTUBE_ORIGIN}/embed/${id}?autoplay=1&mute=1&playsinline=1&rel=0&enablejsapi=1`

/** 한 줄의 글. `spot`이 그 줄에 있으면 그 낱말만 따로 싼다(별색으로 칠한다. 글은 그대로다) */
function Line({ line, spot }: { line: string; spot?: string }) {
  const at = spot ? line.indexOf(spot) : -1
  if (!spot || at < 0) return <>{line}</>
  return (
    <>
      {line.slice(0, at)}
      <span className="feature__spot">{spot}</span>
      {line.slice(at + spot.length)}
    </>
  )
}

/** 두 줄 글: 화면에서는 줄마다 한 줄, 읽을 때는 한 문장(줄 사이에 빈칸) */
function Lines({ lines, spot }: { lines: readonly string[]; spot?: string }) {
  return (
    <>
      {lines.map((line, i) => (
        <span key={i}>
          {i > 0 && ' '}
          <span className="feature__line">
            <Line line={line} spot={spot} />
          </span>
        </span>
      ))}
    </>
  )
}

/**
 * 유튜브 플레이어에 조작 명령을 보낸다(틀기·멈추기). 플레이어가 아직 준비되지 않았으면 명령은 버려진다:
 * 그때는 아직 재생 전이라 멈출 것이 없고, 처음 재생은 주소의 `autoplay`가 맡는다.
 */
function tellPlayer(frame: HTMLIFrameElement, func: 'playVideo' | 'pauseVideo' | 'unloadModule', args: readonly string[] = []) {
  frame.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), YOUTUBE_ORIGIN)
}

/** 플레이어에게 소식(준비됨 · 재생 상태)을 이 창으로 보내 달라고 알린다. 플레이어가 받을 준비가 되기 전이면 버려진다 */
function listenToPlayer(frame: HTMLIFrameElement) {
  frame.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 'feature-video', channel: 'widget' }), YOUTUBE_ORIGIN)
}

/** Tab을 누른 뒤 이 시간 안에 포커스가 영상으로 넘어갔으면 Tab으로 들어간 것으로 본다 */
const TAB_INTO_FRAME_MS = 200

/** 플레이어가 받을 준비가 될 때까지 소식을 청하는 간격과 횟수(5초쯤) */
const LISTEN_EVERY_MS = 250
const LISTEN_TRIES = 20

/** 플레이어가 보낸 소식이 "준비됐다"이거나 "재생 중이다"인가(유튜브의 재생 상태 1) */
function playerIsUp(data: unknown): boolean {
  if (typeof data !== 'string') return false
  try {
    const message = JSON.parse(data) as { event?: unknown; info?: { playerState?: unknown } | null } | null
    if (!message || typeof message !== 'object') return false
    return message.event === 'onReady' || (message.event === 'infoDelivery' && message.info?.playerState === 1)
  } catch {
    return false
  }
}

/**
 * 신간 소개 화면(웰컴 아래, 서가 위. 2026-11-24): 웰컴과 같은 자리(헤더 아래 ~ 비치는 책 위)에서 내용만 바뀐다.
 * 웰컴에서 내려오면 저절로 이어진다: 말풍선 셋 → 큰 문구 → 도서 목업 → 도서명·부제·저자 → 책 소개 문구 → 편집자의 한 마디 → 영상.
 * 단계는 App이 넘겨 주고(`useFeature`, 박자는 `timeline.ts`), 여기서는 단계마다 무엇이 보이는지를 속성으로 적는다
 * (`data-state`·`data-on`: 모습과 움직임은 `feature.css`).
 * 글은 모두 처음부터 DOM에 한 번씩, 읽는 순서대로 있다(말풍선 → 큰 문구 → 도서명 → …). 화면에서 사라진 글도 지우거나
 * 숨기지 않는다: 읽기 도구에는 어느 단계에서든 같은 글이 한 번씩 순서대로 읽힌다.
 * 영상은 유튜브 임베드다(2026-12-04): 영상 자리가 나타날 때 처음 만든다(그 전에는 유튜브에서 아무것도 받지 않는다).
 * 화면을 떠나면 멈추고 돌아오면 이어서 재생한다.
 * 화면의 바탕은 그 책의 책 페이지 바탕색이다(App이 `.app`에 넣는다. 2026-12-04). 내용은 그 바탕 위에 바로 놓인다
 * (같은 날 잠깐 깔았던 흰 종이 판 `.feature__sheet`와 창 `.feature__window`는 편집자 요청으로 없앴다).
 * 다 펼쳐진 뒤에는 목업이 버튼이다: 누르면 그 책의 상세 화면으로 간다(`onOpenBook`). 그 위에서 포인터가 멈추면 포인터 옆에
 * "자세히 보기"가 나온다(2026-12-07. 서가의 정면 책과 같다. 포인터를 올리면 떠오르던 움직임은 없앴다).
 */
export function Feature({ step, instant = false, active, onOpenShelf, onOpenBook, onReplay }: Props) {
  const regionRef = useRef<HTMLElement>(null)
  const book = books.find((b) => b.no === FEATURE_BOOK_NO)
  const vars = useMemo(() => featureCssVars() as CSSProperties, [])
  const reached = (target: FeatureStep) => stepReached(step, target)
  const on = (target: FeatureStep) => (reached(target) ? '' : undefined)

  // 영상: 이 화면에서 영상 단계에 닿은 뒤에만 만든다. 한 번 만든 뒤에는 남겨 둔다(다시 받지 않는다)
  const showing = active && step === FEATURE_FINAL
  const [loaded, setLoaded] = useState(false)
  if (showing && !loaded) setLoaded(true)
  const frameRef = useRef<HTMLIFrameElement>(null)
  /** 플레이어를 한 번 보였는가: 처음에는 주소의 `autoplay`가 재생하므로 명령을 보내지 않는다 */
  const started = useRef(false)
  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    if (!started.current) {
      started.current = true
      return
    }
    tellPlayer(frame, showing ? 'playVideo' : 'pauseVideo')
  }, [showing, loaded])

  // 유튜브의 자막은 끈다: 이 영상에는 자막이 이미 들어 있어, 유튜브가 띄우는 자막(소리 없이 틀면 저절로 켜진다)과 겹친다.
  // 주소로 끄는 방법이 없어, 플레이어가 "준비됐다"·"재생 중이다"라고 알릴 때마다 자막 모듈을 내리라고 시킨다.
  const listenTimer = useRef<number | undefined>(undefined)
  const stopListening = () => {
    window.clearInterval(listenTimer.current)
    listenTimer.current = undefined
  }
  const startListening = () => {
    const frame = frameRef.current
    if (!frame) return
    stopListening()
    listenToPlayer(frame)
    let tries = 1
    listenTimer.current = window.setInterval(() => {
      if (tries++ >= LISTEN_TRIES) stopListening()
      else listenToPlayer(frame)
    }, LISTEN_EVERY_MS)
  }
  useEffect(() => {
    if (!loaded) return
    const onMessage = (e: MessageEvent) => {
      const frame = frameRef.current
      if (!frame || e.origin !== YOUTUBE_ORIGIN || e.source !== frame.contentWindow) return
      // 플레이어가 답했다: 더 청하지 않는다
      stopListening()
      if (playerIsUp(e.data)) tellPlayer(frame, 'unloadModule', ['captions'])
    }
    window.addEventListener('message', onMessage)
    return () => {
      window.removeEventListener('message', onMessage)
      stopListening()
    }
  }, [loaded])

  // 영상의 포커스 링: 다른 출처의 iframe에는 `:focus`·`:focus-visible`이 걸리지 않아 CSS만으로는 그릴 수 없다.
  // 포커스가 iframe 안으로 넘어가면 이 창이 blur되고 `activeElement`가 그 iframe이 된다: Tab 직후에 그랬을 때만 링을 그린다
  // (마우스로 영상을 눌렀을 때는 그리지 않는다. 다른 버튼의 `:focus-visible`과 같다).
  const [frameFocus, setFrameFocus] = useState(false)
  useEffect(() => {
    if (!loaded) return
    let tabAt = -Infinity
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab') tabAt = performance.now()
    }
    const onBlur = () => {
      const frame = frameRef.current
      setFrameFocus(!!frame && document.activeElement === frame && performance.now() - tabAt < TAB_INTO_FRAME_MS)
    }
    const onFocus = () => setFrameFocus(false)
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('blur', onBlur)
    window.addEventListener('focus', onFocus)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('focus', onFocus)
    }
  }, [loaded])

  // 목업 위에서 마우스 포인터가 멈추면 포인터 옆에 "자세히 보기"가 나온다(2026-12-07. 서가의 정면 책과 같은 것: `chrome/PointerHint.tsx`).
  // 목업이 눌리는 동안(다 펼쳐진 마지막 모습, 이 화면이 보이는 동안)에만 나오고, 그 모습을 떠나면 나와 있던 글을 거둔다
  const tip = usePointerHint(SHELF_HINT)
  const dropTip = tip.drop
  const canOpen = active && step === FEATURE_FINAL
  useEffect(() => {
    if (!canOpen) dropTip()
  }, [canOpen])

  if (!book) return null
  const subtitle = blurbs[book.no]?.subtitle
  const affiliation = affiliations[book.no]
  const note = editorNotes[book.no]

  return (
    <section ref={regionRef} className="feature" aria-label="신간 소개" tabIndex={-1} data-step={step} data-instant={instant ? '' : undefined} style={vars}>
      <div className="feature__stage">
        {/* 말풍선: 위에서부터 하나씩 생겨나고(in), 큰 문구가 올라오면 위로 밀려 사라진다(out) */}
        <div className="feature__bubbles" data-state={reached('claim') ? 'out' : reached('bubbles') ? 'in' : 'off'}>
          {FEATURE_BUBBLES.map((lines, i) => (
            <p key={i} className="feature__bubble" style={{ '--i': i } as CSSProperties}>
              <Lines lines={lines} />
            </p>
          ))}
        </div>
        <p className="feature__claim" data-state={reached('mockup') ? 'out' : reached('claim') ? 'in' : 'off'}>
          <Lines lines={FEATURE_CLAIM} spot={FEATURE_CLAIM_SPOT} />
        </p>
        {/* 목업 · 글 · 영상의 묶음: 가운데에 모여 있어, 글과 영상의 자리가 열리면 앞의 것이 왼쪽으로 밀린다 */}
        <div className="feature__row">
         <div className="feature__group">
          <div className="feature__book" data-on={on('mockup')}>
            {/* 다 펼쳐진 뒤에만 눌린다. 그림의 이름은 비우고 버튼이 이름을 갖는다 */}
            <button
              type="button"
              className="feature__open"
              aria-label={`${book.title} 자세히 보기`}
              disabled={step !== FEATURE_FINAL}
              onClick={() => {
                tip.drop()
                onOpenBook?.(book.no)
              }}
              onPointerMove={(e) => {
                if (canOpen && e.pointerType === 'mouse') tip.rest(e.clientX, e.clientY)
              }}
              onPointerDown={tip.drop}
              onPointerLeave={tip.drop}
            >
              <img className="feature__mockup" src={FEATURE_MEDIA.mockup} alt="" {...FEATURE_MEDIA.mockupSize} />
            </button>
          </div>
          <div className="feature__text" data-on={on('info')}>
            <div className="feature__copy">
              <div className="feature__info" data-on={on('info')}>
                <div className="feature__heading">
                  <h1 className="feature__title" tabIndex={-1}>
                    {book.title}
                  </h1>
                  <sup className="feature__no">{volumeNo(book.no)}</sup>
                </div>
                {subtitle && <p className="feature__subtitle">{subtitle}</p>}
                <p className="feature__meta">
                  <span className="feature__author">{book.author} 지음</span>
                  {affiliation && (
                    <>
                      {' '}
                      <span className="feature__affiliation">{affiliation}</span>
                    </>
                  )}
                </p>
              </div>
              <p className="feature__pitch" data-on={on('pitch')}>
                {FEATURE_PITCH}
              </p>
              {note && note.length > 0 && (
                <div className="feature__note" data-on={on('note')}>
                  <h2 className="feature__note-label">편집자의 한 마디</h2>
                  <p className="feature__note-text">{note.join(' ')}</p>
                </div>
              )}
              {/* 다시 보기(2026-12-08): 다 펼쳐진 마지막 모습에서만 보이고 눌린다. 누르면 처음부터 다시 돌고,
                  버튼이 사라지므로 포커스는 이 화면 자리로 옮긴다 */}
              {onReplay && (
                <div className="feature__replay" data-on={step === FEATURE_FINAL ? '' : undefined} inert={step !== FEATURE_FINAL}>
                  <button
                    type="button"
                    className="feature__replay-button"
                    onClick={() => {
                      regionRef.current?.focus({ preventScroll: true })
                      onReplay()
                    }}
                  >
                    다시 보기
                  </button>
                </div>
              )}
            </div>
          </div>
          {/* 자리가 닫혀 있는 동안(영상 단계 전)에는 남아 있는 영상에 포커스도 읽기도 가지 않게 한다 */}
          <div className="feature__video" data-on={on('video')} data-focus={frameFocus ? '' : undefined} inert={!reached('video')}>
            <div className="feature__frame">
              {loaded && (
                <iframe
                  ref={frameRef}
                  src={featureVideoSrc(FEATURE_MEDIA.youtubeId)}
                  title={`${book.title} 소개 영상`}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                  onLoad={startListening}
                />
              )}
            </div>
          </div>
         </div>
        </div>
      </div>
      {/* 비치는 책 자리를 덮는 보이지 않는 판(웰컴의 `.intro__peek`과 같다): 마우스로 누르면 서가로 */}
      <div className="feature__peek" aria-hidden="true" onClick={onOpenShelf} />
      {tip.node}
    </section>
  )
}
