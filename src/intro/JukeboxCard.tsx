import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FocusEvent, type RefObject } from 'react'
import { TABBED_ATTR } from '../app/tabbing'
import { SHELF_HINT, usePointerHint } from '../chrome/PointerHint'
import { blurbs as allBlurbs, type Blurb } from '../data/blurbs'
import { books, volumeNo } from '../data/books'
import { quotes as allQuotes } from '../data/quotes'
import { lectureThumbFallbackSrc, lectureThumbSrc, lectureVideoFor, lectureVideoSrc } from '../data/lectureVideos'
import { thumbToneOf, type ThumbTone } from './thumbTone'
import { JUKEBOX, jukeboxPlayerBox, quoteChars, typedChars, type JukeboxBox, type JukeboxLayout } from './jukebox'
import {
  JUKEBOX_NOTE,
  JUKEBOX_QUOTE_MIN_PX,
  fitOneLine,
  jukeboxByline,
  jukeboxNoteFor,
  jukeboxNoteSize,
  jukeboxQuoteFor,
  jukeboxTextVars,
  shrinkToFit,
} from './jukeboxText'

interface Props {
  /** 뽑힌 책의 권 번호 */
  no: number
  /** 기준선 넷의 배치(`jukeboxLayoutFor`): 글·영상의 자리와 글자 크기는 모두 여기서 온다 */
  layout: JukeboxLayout
  /** 걷히는 중인가(책이 내려가기 시작했다): 흐려지며 사라지고 그동안 누를 수도 읽을 수도 없다 */
  leaving: boolean
  /** 책이 상자에 놓였는가(다 올라와 앞표지로 돌았다): 그때부터 문장이 한 글자씩 타이핑된다 */
  placed: boolean
  /**
   * 그 책의 문장. 주크박스(`useJukebox`)가 골라 넘긴다: 머무는 시간을 이 문장의 길이로 잰다. null이면 문장이 없다.
   * 주지 않으면(undefined: 이 글만 따로 그릴 때) 여기서 `random`으로 하나 고른다
   */
  quote?: string | null
  /** `quote`를 주지 않았을 때 그 책의 문장을 고르는 0~1의 무작위(테스트에서 바꿔 넣는다). 주지 않으면 `Math.random` */
  random?: () => number
  /** 권별 부제(테스트에서 바꿔 넣는다). 주지 않으면 `data/blurbs.ts` */
  blurbs?: Readonly<Record<number, Blurb>>
  /** 앞표지나 도서명을 눌렀다: 그 책의 책 페이지로 */
  onOpenBook?: (no: number) => void
  /** 잡았다(true)·놓았다(false)를 알린다(Q13): 포인터가 앞표지·도서명·문장·편집자의 한 마디·영상 위에 있다, 키보드 포커스가 안에 있다, 영상을 튼다 */
  onHold?: (held: boolean) => void
  /** 일시정지 중인가(2026-12-08): 일시정지 버튼의 그림이 재생 삼각형으로 바뀌고 이름이 "다시 재생"이 된다 */
  paused?: boolean
  /** 조작부의 `다음`을 눌렀다. `byKeys`: 키보드로 다니다 눌렀는가(다음 책의 `다음`으로 포커스를 잇는다) */
  onSkip?: (byKeys: boolean) => void
  /** 조작부의 일시정지(멈춘 동안에는 재생 삼각형)를 눌렀다: 일시정지를 켜고 끈다 */
  onPause?: () => void
  /**
   * 처음 놓일 때 `다음` 버튼이 포커스를 받는가(`Intro`가 들고 있다): 키보드로 `다음`을 눌러 넘어온 책이면 그 버튼으로 포커스를
   * 잇는다(걷힌 글과 함께 포커스가 사라지지 않게). 받으면 끈다
   */
  refocus?: RefObject<boolean>
}

const px = (n: number) => `${Math.round(n * 10) / 10}px`
const boxStyle = (box: JukeboxBox): CSSProperties => ({ left: px(box.left), top: px(box.top), width: px(box.width), height: px(box.height) })
const TEXT_VARS = jukeboxTextVars()

/** 포인터가 올라가 있으면 멈추는 곳(Q13) */
type Zone = 'cover' | 'title' | 'quote' | 'note' | 'video' | 'controls'

/** 키보드로 다니는 중인가(`app/tabbing.ts`): 마우스로 눌러 생긴 포커스로는 멈추지 않는다 */
const tabbing = () => document.documentElement.hasAttribute(TABBED_ATTR)

/**
 * 웰컴의 주크박스에서 뽑힌 책 위에 놓이는 글과 영상(2026-12-07, 슬라이스 5·6·7. 화면의 기준은 `prototype/intro-jukebox.html`).
 * `Intro`가 책이 올라와 있는 동안(올라오는 중·머무는 중·내려가기 시작한 때)에만 그린다. 책마다 새로 만들어진다.
 * - 도서명: 앞표지 위, 오른쪽 끝을 앞표지의 오른쪽 선에 맞춘 한 줄. 뒤에 위첨자 권 번호. 쓸 수 있는 폭(`titleRoom`)을 넘으면 글자를 줄인다
 * - 돌린 글: 오른쪽 끝에서 90도 돌아 아래로 흐르는 한 줄. 부제 뒤에 소속과 저자(길어도 줄이지 않는다)
 * - 문장: 그 책의 문장 하나. 서체는 고운 돋움. 문장 상자의 높이를 넘으면 5%씩 줄인다(문장 전체로 잰다). 책이 놓인 뒤 앞에서부터
 *   한 글자씩 타이핑되듯 나온다(`JUKEBOX.typeCharMs`): 문장 전체를 먼저 놓아 자리를 잡고, 아직 나오지 않은 글자는 자리를 차지한 채
 *   보이지 않는다(줄바꿈이 흔들리지 않는다)
 * - 편집자의 한 마디: 문장 아래, 영상과 같은 높이의 상자에 이름표와 한 문단(Pretendard). 글자 크기는 상자에 들게 계산한다
 *   (`jukeboxNoteSize`: 화면에서 재지 않는다)
 * - 앞표지: 3D 책은 캔버스 안에 있어 누를 수 없으니, 앞표지 상자 위에 보이지 않는 버튼을 얹는다(키보드·읽기 도구의 길).
 *   그 위에서 마우스 포인터가 멈추면 포인터 옆에 "자세히 보기"가 나온다(서가의 정면 책과 같다)
 *   도서명도 마우스로 눌린다(같은 일을 하는 버튼이 이미 있어 탭 순서에는 넣지 않는다)
 * - 영상: 왼쪽 아래에 유튜브 썸네일과 재생 표시. 저절로 틀지 않는다. 누르면 그 자리에서 플레이어로 바뀌고 왼쪽 위 바깥에
 *   `영상 닫기`(대괄호 없는 글자 버튼)가 생긴다(닫으면 플레이어를 통째로 없앤다: 소리가 바로 멎는다). 영상이 없는 권에는 자리가 없다
 * - 조작부(2026-12-08 편집자 요청. 같은 날 2차: ◀를 없애고 둘로): 문장의 시작선, 편집자의 한 마디의 윗선 바로 위에 나란한 버튼 둘
 *   (상자·대괄호 없음). 일시정지(그림은 CSS가 그린다: 세로 막대 둘, 이름 `일시정지`. 멈춘 동안에는 재생 삼각형이고 이름은
 *   `다시 재생`: 누르면 풀린다. 이름이 바뀌는 방식이라 `aria-pressed`는 쓰지 않는다) · 글자 버튼 `다음`(읽기 도구용 이름 `다음 책`).
 *   넘기고 멈추는 것은 주크박스(`useJukebox`)가 한다. 포인터·키보드 포커스가 여기 있는 동안도 멈춤(Q13)이다.
 *   탭 순서는 읽는 순서: 앞표지 버튼 → 일시정지 → 다음 → 영상
 * 저절로 바뀌는 글이라 읽기 도구에 알리지 않는다(`aria-live` 없음). 글은 한 번씩만 읽힌다(권 번호의 위첨자는 장식: 버튼의 이름에 있다.
 * 타이핑되는 문장도 장식이고, 보이지 않는 글 하나가 문장 전체를 한 번 전한다)
 */
export function JukeboxCard({
  no,
  layout,
  leaving,
  placed,
  quote: given,
  random,
  blurbs = allBlurbs,
  onOpenBook,
  onHold,
  paused = false,
  onSkip,
  onPause,
  refocus,
}: Props) {
  const book = books.find((b) => b.no === no)
  const rootRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLParagraphElement>(null)
  const quoteRef = useRef<HTMLSpanElement>(null)
  const measureRef = useRef<HTMLSpanElement>(null)
  const videoRef = useRef<HTMLButtonElement>(null)
  // 그 책의 한 줄: 주크박스가 고른 것. 받지 않았으면 처음 그려질 때 한 번 고른다(머무는 동안 바뀌지 않는다)
  const [own] = useState(() => (given === undefined ? jukeboxQuoteFor(no, (random ?? Math.random)()) : null))
  const quote = given === undefined ? own : given
  const note = jukeboxNoteFor(no)
  const videoId = lectureVideoFor(no)
  const [thumbFailed, setThumbFailed] = useState(false)
  /** 썸네일의 밝기: 재생 표시(▶)의 색을 정한다(어두우면 흰 ▶, 밝으면 어두운 ▶). 그림이 오기 전·잴 수 없으면 null */
  const [thumbTone, setThumbTone] = useState<ThumbTone | null>(null)
  const [playing, setPlaying] = useState(false)
  /** 한 번이라도 틀었는가: 닫고 돌아온 썸네일은 등장 움직임을 다시 돌리지 않는다 */
  const [played, setPlayed] = useState(false)

  // 글꼴(도서명의 굵기 800과 문장의 고운 돋움은 여기서 처음 쓰인다)이 도착하면 글자의 폭·높이가 달라진다: 다시 맞춘다
  const [fonts, setFonts] = useState(0)
  useEffect(() => {
    const set = document.fonts
    if (!set?.addEventListener) return
    const again = () => setFonts((n) => n + 1)
    set.addEventListener('loadingdone', again)
    return () => set.removeEventListener('loadingdone', again)
  }, [])

  // 도서명: 한 줄이 쓸 수 있는 폭을 넘으면 넘지 않게 글자를 줄인다
  const { titleSize, titleRoom, quoteSize } = layout
  const quoteHeight = layout.quote.height
  const quoteWidth = layout.quote.width
  useLayoutEffect(() => {
    const el = titleRef.current
    if (!el) return
    el.style.fontSize = px(titleSize)
    el.style.fontSize = px(fitOneLine(titleSize, titleRoom, el.scrollWidth))
  }, [titleSize, titleRoom, fonts])

  // 문장: 상자의 높이를 넘으면 넘지 않을 때까지 조금씩 줄인다. 타이핑 중에도 글 전체(나온 글자 + 아직 나오지 않은 글자)가
  // 놓여 있어 늘 문장 전체로 잰다
  // 이 화면의 문장 크기(2026-12-09 편집자 "1440x900이면 글자 크기를 좀 줄여주세요"): 모든 문장의 가장 긴 줄이 상자 폭에 들게
  // 기본 크기에서 줄인다. 모든 문장이 같은 크기다(그 문장의 길이로 정하지 않는다). 가장 긴 줄이 들어가는 넓은 화면에서는 기본 크기 그대로
  useLayoutEffect(() => {
    const el = quoteRef.current
    if (!el) return
    const start = quoteCap(measureRef.current, quoteSize, quoteWidth)
    shrinkToFit(start, (size) => {
      el.style.fontSize = px(size)
      // 여기서는 높이만 본다: 폭은 위의 `quoteCap`이 모든 문장에 같은 크기로 맞췄다(문장마다 폭으로 줄이지 않는다. 2026-12-09 편집자)
      return el.offsetHeight <= quoteHeight
    })
  }, [quoteSize, quoteHeight, quoteWidth, quote, fonts])

  // 타이핑: 책이 놓이면 앞에서부터 한 글자씩. 시작한 때부터 흐른 시간으로 센다(타이머가 밀려도 끝나는 때가 늦어지지 않는다)
  const total = quoteChars(quote)
  const [typed, setTyped] = useState(0)
  useEffect(() => {
    if (!placed || total === 0) return
    const start = Date.now()
    let id: ReturnType<typeof setTimeout> | undefined
    const step = () => {
      const now = typedChars(Date.now() - start, total)
      setTyped(now)
      if (now < total) id = setTimeout(step, JUKEBOX.typeCharMs)
    }
    step()
    return () => clearTimeout(id)
  }, [placed, total])

  // 멈춤(Q13): 포인터가 올라가 있는 곳, 키보드 포커스, 영상 재생
  const [over, setOver] = useState<Zone | null>(null)
  const [focused, setFocused] = useState(false)
  const holding = !leaving && (over !== null || focused || playing)
  const report = useRef(onHold)
  report.current = onHold
  useEffect(() => {
    report.current?.(holding)
  }, [holding])
  // 잡은 채로 사라지면(웰컴을 떠났다) 놓았다고 알린다
  useEffect(() => () => report.current?.(false), [])

  const zone = (name: Zone) => ({
    onPointerEnter: () => setOver(name),
    onPointerLeave: () => setOver((now) => (now === name ? null : now)),
  })
  const onFocus = () => setFocused(tabbing())
  const onBlur = (e: FocusEvent) => {
    if (!(e.relatedTarget instanceof Node) || !rootRef.current?.contains(e.relatedTarget)) setFocused(false)
  }

  // 조작부(일시정지 · 다음)는 문장이 다 타이핑된 뒤에 나타난다(2026-12-08 3차 편집자 요청). 그 전에는 보이지도 눌리지도 않는다
  const ready = placed && typed >= total

  // 키보드로 `다음`을 눌러 넘어온 책: 그 버튼으로 포커스를 잇는다(한 번만). 버튼은 문장이 다 찍힌 뒤에 나타나므로 그때 옮긴다
  const wantFocus = useRef(false)
  useEffect(() => {
    if (!refocus?.current) return
    refocus.current = false
    wantFocus.current = true
  }, [refocus])
  useEffect(() => {
    if (!ready || !wantFocus.current) return
    wantFocus.current = false
    // 타이핑되는 동안 포커스를 다른 곳으로 옮겼으면(Tab으로 앞표지·영상에 갔다) 빼앗지 않는다
    const active = document.activeElement
    if (active && active !== document.body) return
    rootRef.current?.querySelector<HTMLElement>('.juke__next')?.focus({ preventScroll: true })
  }, [ready])

  // 영상을 틀면 닫기 버튼으로, 닫으면 썸네일로 포커스를 옮긴다(눌린 버튼이 사라져 포커스가 길을 잃지 않게)
  const wasPlaying = useRef(false)
  useEffect(() => {
    if (playing) rootRef.current?.querySelector<HTMLElement>('.juke__close')?.focus({ preventScroll: true })
    else if (wasPlaying.current) videoRef.current?.focus({ preventScroll: true })
    wasPlaying.current = playing
    // 포커스가 있던 버튼이 사라질 때는 blur가 오지 않는다: 지금의 포커스로 다시 본다
    setFocused(tabbing() && !!rootRef.current?.contains(document.activeElement))
  }, [playing])

  // 앞표지 위에서 마우스 포인터가 멈추면 포인터 옆에 "자세히 보기"가 나온다(2026-12-07 편집자 요청. 서가의 정면 책·신간 소개의
  // 목업과 같은 것: `chrome/PointerHint.tsx`). 책이 내려가기 시작하면 나와 있던 글을 거둔다
  const tip = usePointerHint(SHELF_HINT)
  const dropTip = tip.drop
  useEffect(() => {
    if (leaving) dropTip()
  }, [leaving])

  if (!book) return null
  const subtitle = blurbs[no]?.subtitle
  const open = () => {
    tip.drop()
    onOpenBook?.(no)
  }
  const play = () => {
    setOver(null)
    setPlayed(true)
    setPlaying(true)
  }
  const right = layout.edge + layout.sideW + layout.coverGap
  const glyphs = quote ? [...quote] : []
  const shown = glyphs.slice(0, typed).join('')
  const rest = glyphs.slice(typed).join('')

  return (
    <div
      ref={rootRef}
      className="juke"
      data-out={leaving ? '' : undefined}
      inert={leaving}
      style={TEXT_VARS as CSSProperties}
      onFocus={onFocus}
      onBlur={onBlur}
    >
      {/* 글자 크기는 위의 맞춤이 넣는다(React가 다시 그리며 되돌리지 않게 style에 적지 않는다) */}
      <p ref={titleRef} className="juke__title" style={{ right: px(right), top: px(layout.textTop) }} onClick={open} {...zone('title')}>
        {book.title}
        <sup aria-hidden="true">{volumeNo(no)}</sup>
      </p>
      <button
        type="button"
        className="juke__cover"
        aria-label={`${no}권 ${book.title} 자세히 보기`}
        style={boxStyle(layout.cover)}
        onClick={open}
        onPointerEnter={() => setOver('cover')}
        onPointerMove={(e) => {
          if (!leaving && e.pointerType === 'mouse') tip.rest(e.clientX, e.clientY)
        }}
        onPointerDown={tip.drop}
        onPointerLeave={() => {
          tip.drop()
          setOver((now) => (now === 'cover' ? null : now))
        }}
      />
      <div className="juke__side" style={{ right: px(layout.edge), top: px(layout.textTop), fontSize: px(layout.subSize) }}>
        {subtitle && <p className="juke__sub">{subtitle}</p>}
        <p className="juke__by">{jukeboxByline(book)}</p>
      </div>
      {quote && (
        <p className="juke__quote" style={boxStyle(layout.quote)}>
          <span ref={measureRef} className="juke__measure" aria-hidden="true" />
          <span className="sr-only">{quote.replace(/\n/g, ' ')}</span>
          <span ref={quoteRef} className="juke__quote-text" aria-hidden="true" {...zone('quote')}>
            <span className="juke__typed">{shown}</span>
            <span className="juke__untyped">{rest}</span>
          </span>
        </p>
      )}
      {/* 조작부(2026-12-08 편집자 요청): 상자·대괄호 없는 버튼 둘. 일시정지의 그림(막대 둘 ↔ 재생 삼각형)은 CSS가 그린다 */}
      <div
        className="juke__controls"
        role="group"
        aria-label="책 넘기기"
        data-on={ready ? '' : undefined}
        inert={!ready}
        style={{ left: px(layout.controls.left), top: px(layout.controls.top), height: px(layout.controls.height) }}
        {...zone('controls')}
      >
        <button
          type="button"
          className="juke__pause"
          aria-label={paused ? '다시 재생' : '일시정지'}
          data-paused={paused ? '' : undefined}
          onClick={onPause}
        />
        <button
          type="button"
          className="juke__next"
          aria-label="다음 책"
          onClick={(e) => onSkip?.(tabbing() && document.activeElement === e.currentTarget)}
        >
          다음
        </button>
      </div>
      {note && (
        <div className="juke__note" style={{ ...boxStyle(layout.note), fontSize: px(jukeboxNoteSize(note, layout.note, layout.width)) }}>
          <div className="juke__note-body" {...zone('note')}>
            <p className="juke__note-label">{JUKEBOX_NOTE.label}</p>
            <p className="juke__note-text">{note}</p>
          </div>
        </div>
      )}
      {videoId && playing && (
        // 대괄호·상자 없는 글자 버튼(2026-12-07 편집자 요청): 평소 `--ink-2`, 포인터·포커스에서 글자만 `--ink`
        <button
          type="button"
          className="juke__close"
          style={{ left: px(layout.video.left), top: px(layout.video.top) }}
          onClick={() => setPlaying(false)}
        >
          영상 닫기
        </button>
      )}
      {videoId &&
        (playing ? (
          <div className="juke__video" data-still="" style={boxStyle(jukeboxPlayerBox(layout.video))}>
            <iframe
              src={lectureVideoSrc(videoId)}
              title={`${book.author} 강의 영상`}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        ) : (
          <button
            ref={videoRef}
            type="button"
            className="juke__video"
            aria-label={`${book.author} 강의 영상 재생`}
            data-still={played ? '' : undefined}
            data-tone={thumbTone ?? undefined}
            style={boxStyle(layout.video)}
            onClick={play}
            {...zone('video')}
          >
            <img
              src={thumbFailed ? lectureThumbFallbackSrc(videoId) : lectureThumbSrc(videoId)}
              alt=""
              draggable={false}
              // 픽셀을 읽어 밝기를 재려면 CORS로 받는다(i.ytimg.com은 모든 출처를 허락한다)
              crossOrigin="anonymous"
              onLoad={(e) => setThumbTone(thumbToneOf(e.currentTarget))}
              // 640×480 그림이 없는 영상은 480×360으로(한 번만 바꾼다)
              onError={() => setThumbFailed(true)}
            />
            <span className="juke__play" aria-hidden="true" />
          </button>
        ))}
      {tip.node}
    </div>
  )
}

/**
 * 이 화면의 문장 크기: 모든 문장의 줄 가운데 가장 긴 줄이 상자 폭을 넘으면, 비례로 어림해 줄인 뒤 아직 넘치는 줄이 있으면 0.1px씩 더 내린 크기.
 * 화면에 보이는 글과 같은 글꼴·자간(`.juke__quote`에서 물려받는다)으로 실제 크기에서 잰다. 잴 수 없으면 기본 크기
 */
function quoteCap(el: HTMLSpanElement | null, base: number, boxWidth: number): number {
  if (!el) return base
  const widthAt = (line: string, size: number) => {
    el.style.fontSize = px(size)
    el.textContent = line
    return el.offsetWidth
  }
  const lines = allQuotes.flatMap((quote) => quote.lines ?? [quote.text])
  const widestAt = (size: number) => Math.max(0, ...lines.map((line) => widthAt(line, size)))
  const longestPx = widestAt(base)
  let size = base
  if (longestPx > boxWidth) {
    // 비례로 어림한 뒤 넘치면 0.1px씩 더 내린다(자간은 글자 크기를 따라 줄지 않아 줄의 순위가 바뀔 수 있으니 모든 줄을 다시 잰다)
    size = Math.floor(((base * boxWidth) / longestPx) * 10) / 10
    while (size > JUKEBOX_QUOTE_MIN_PX && widestAt(size) > boxWidth) size = Math.round((size - 0.1) * 10) / 10
  }
  el.textContent = ''
  return size
}
