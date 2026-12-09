import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { Screen } from '../app/screen'
import { shelfGapsFor } from '../shelf/metrics'
import { jukeboxFlightMs } from '../shelf3d/jukeboxMotion'
import type { SceneJukebox } from '../shelf3d/sceneTypes'
import {
  JUKEBOX_LOCKUP_SCALE,
  JUKEBOX_MOTION,
  JUKEBOX_OFF,
  jukeboxAfter,
  jukeboxEnabled,
  jukeboxLayoutFor,
  jukeboxOriginFor,
  jukeboxSceneFor,
  jukeboxWaitMs,
  quoteChars,
  type JukeboxEvent,
  type JukeboxLayout,
  type JukeboxPhase,
  type JukeboxState,
} from './jukebox'
import { lineupLeftFor } from './lineup'
import { jukeboxPickable, jukeboxQuoteFor } from './jukeboxText'
import type { LockupMove } from './logoFlight'
import { PEEK_RATIO } from './peek'

/** 주크박스가 화면에서 재는 치수(px). 테스트에서는 재는 대신 넣는다(jsdom에서는 잴 수 없어 주크박스가 꺼져 있다) */
export interface JukeboxStage {
  /** 화면(웰컴 자리)의 폭과 높이 */
  width: number
  height: number
  /** 웰컴에서 서가 화면을 위로 당긴 양(`peek.ts`의 `shift`) */
  peekShift: number
  /** 서가의 책 높이 */
  bookHeight: number
  /** 줄어들기 전(가운데) 로고 묶음의 자리와 크기(화면 틀 안, 옮긴 것이 끼지 않은 배치의 자리) */
  lockup: { left: number; top: number; width: number; height: number }
}

interface JukeboxBook {
  no: number
  coverAspect: number
  spineAspect: number
}

export interface JukeboxOptions {
  screen: Screen
  /** 서가를 WebGL로 그리는가 */
  webgl: boolean
  books: readonly JukeboxBook[]
  /** 이 값이 바뀌면 다시 잰다(비치는 서가의 띠가 재어졌다, 서가를 그리는 방식이 바뀌었다) */
  watch?: unknown
  /** 화면에서 재는 대신 쓰는 치수(테스트용) */
  stage?: JukeboxStage
  /** 0~1의 무작위(테스트에서 바꿔 넣는다). 주지 않으면 `Math.random` */
  random?: () => number
  /** 뽑힌 책의 문장을 고르는 0~1의 무작위(책 고르기의 무작위와 따로 넣는다). 주지 않으면 `Math.random` */
  quoteRandom?: () => number
  /**
   * 뽑힌 책과 책 페이지 사이의 전환(2026-12-07 3차. App의 단계에서 만든다). 없으면(null) 평소대로다.
   * - `'out'`: 뽑힌 책이 책 페이지로 날아가는 중(화면의 상태는 이미 책 페이지다): 끄지 않고 떠나는 단계(`leave`)로 둔다.
   *   전환이 끝나 이 값이 없어지면 닿은 것으로 치고 끈다(`land`)
   * - `'wait'`: 책 페이지를 닫았지만 아직 책 페이지가 보인다(상태는 인트로다): 켜지 않는다
   * - `{ back }`: 그 책(순번)이 날아서 돌아온다: 그 책이 뽑힌 책인 채로 다시 켠다(`return`)
   */
  book?: JukeboxBookHop | null
}

export type JukeboxBookHop = 'out' | 'wait' | { back: number }

/** 로고 '명'과 뽑힌 책의 글·영상(`JukeboxCard.tsx`)이 받는 것 */
export interface JukeboxView {
  /** 돌고 있는가 */
  on: boolean
  phase: JukeboxPhase
  /** 뽑는 자리의 책(권 번호와 순번). 첫 책을 고르기 전에는 null */
  picked: { no: number; index: number } | null
  /**
   * 그 책의 문장(`quotes`에서 고른 하나. 문장이 없는 권이면 null): 한 권에 머무는 시간을 이 문장의 길이로 잰다.
   * 없으면(undefined: 화면만 따로 그릴 때) 글(`JukeboxCard`)이 스스로 고른다
   */
  quote?: string | null
  /** 바탕과 '명'에 색을 입힌 책의 권 번호. 없으면 null */
  tinted: number | null
  /** 로고 묶음이 왼쪽 위로 빠져 있는가 */
  away: boolean
  /** 빠진 묶음을 배치의 자리에서 옮기는 양(px)과 줄이는 비율. 잴 수 없으면 null */
  shift: { x: number; y: number; scale: number } | null
  /** 기준선 넷의 배치(`jukeboxLayoutFor`). 잴 수 없으면 null */
  layout: JukeboxLayout | null
  /** 일시정지 중인가(조작부의 일시정지 버튼. 2026-12-08) */
  paused?: boolean
}

const sameStage = (a: JukeboxStage | null, b: JukeboxStage | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.width === b.width &&
    a.height === b.height &&
    a.peekShift === b.peekShift &&
    a.bookHeight === b.bookHeight &&
    a.lockup.left === b.lockup.left &&
    a.lockup.top === b.lockup.top &&
    a.lockup.width === b.lockup.width &&
    a.lockup.height === b.lockup.height)

/** 화면 틀 안에서의 배치 자리(`offset*`: 옮기고 줄인 것이 끼지 않는다) */
function placeWithin(el: HTMLElement, root: HTMLElement) {
  let left = 0
  let top = 0
  let at: HTMLElement | null = el
  while (at && at !== root) {
    left += at.offsetLeft
    top += at.offsetTop
    at = at.offsetParent instanceof HTMLElement ? at.offsetParent : null
  }
  return at === root ? { left, top, width: el.offsetWidth, height: el.offsetHeight } : null
}

function measure(root: HTMLElement): JukeboxStage | null {
  const lockupEl = root.querySelector<HTMLElement>('.intro__lockup')
  const shelf = root.querySelector<HTMLElement>('.screen--shelf .shelf')
  if (!lockupEl || !shelf) return null
  const lockup = placeWithin(lockupEl, root)
  const stage = {
    width: root.clientWidth,
    height: root.clientHeight,
    peekShift: parseFloat(root.style.getPropertyValue('--peek-shift')),
    bookHeight: parseFloat(shelf.style.getPropertyValue('--book-h')),
  }
  if (!lockup || !(lockup.width > 0) || !Object.values(stage).every((n) => Number.isFinite(n) && n > 0)) return null
  return { ...stage, lockup }
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/**
 * 웰컴의 주크박스(`jukebox.ts`)의 단계를 시간에 따라 넘긴다. App이 쓴다(`useLineup.ts`와 같은 방식).
 * - 웰컴(intro)에 있고 넣는 환경(`jukeboxEnabled`)이면 켠다: 시작 지연 뒤 줄이 돌고 → 책이 올라오고 → 머물고 → 돌아가고 → 다음 책
 * - 웰컴을 떠나면 그 그리기에서 바로 끈다(뽑힌 책과 색을 거둔다). 넓혀 둔 캔버스는 책이 줄로 돌아간 뒤(`settleMs`)에 거둔다
 * - 탭이 가려져 있는 동안(`document.hidden`)에는 단계가 넘어가지 않고, 돌아오면 지금 단계의 시간을 처음부터 다시 잰다
 * - 한 권에 머무는 시간은 그 책의 문장이 다 타이핑된 뒤부터 `JUKEBOX.holdMs`다(`jukeboxStayMs`: 문장이 길수록 오래 머문다).
 *   문장은 책을 고를 때 함께 고른다(상태의 `quoteRoll`)
 * - 잡고 있는 동안(Q13. 화면이 `hold(true)`로 알린다: 포인터·키보드 포커스·영상 재생)에는 머무는 책이 내려가지 않고,
 *   놓으면(`hold(false)`) 남은 머무는 시간(적어도 `JUKEBOX_HOLD.resumeMs`) 뒤에 이어진다
 * - 조작부(일시정지 · `다음`. 2026-12-08): `skip()`은 머무는 책을 바로 내려보내 다음 책(평소의 무작위)으로 넘긴다(머무는 중에만
 *   듣는다). `togglePause()`는 일시정지를 켜고 끈다(끄면 놓았을 때와 같은 규칙으로 이어진다)
 * 돌려주는 값: 3D 서가에 넘길 `scene`·`raise`(캔버스를 위로 넓힐 양), 화면이 쓸 `view`, 로고 비행이 출발 자리를 맞출 `move`,
 * 화면이 잡고 놓는 것을 알리는 `hold`, 조작부의 `skip`·`togglePause`와 그 상태 `paused`
 */
export function useJukebox(
  rootRef: RefObject<HTMLElement | null>,
  { screen, webgl, books, watch, stage: given, random, quoteRandom, book = null }: JukeboxOptions,
) {
  const [measured, setMeasured] = useState<JukeboxStage | null>(null)
  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root || given) return
    const read = () => {
      const next = measure(root)
      setMeasured((prev) => (sameStage(prev, next) ? prev : next))
    }
    read()
    window.addEventListener('resize', read)
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(read) : null
    observer?.observe(root)
    const lockup = root.querySelector<HTMLElement>('.intro__lockup')
    if (lockup) observer?.observe(lockup)
    return () => {
      window.removeEventListener('resize', read)
      observer?.disconnect()
    }
  }, [rootRef, given, watch])
  const stage = given ?? measured

  // 움직임 줄이기는 뜰 때의 설정을 따르고, 바뀌면 따라간다
  const [reduced, setReduced] = useState(reducedMotion)
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!query?.addEventListener) return
    const onChange = () => setReduced(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  // 배치와 줄의 출발점: 치수에서 한 번에
  const setup = useMemo(() => {
    if (!stage || books.length === 0) return null
    const layout = jukeboxLayoutFor({
      width: stage.width,
      height: stage.height,
      peek: stage.bookHeight * PEEK_RATIO,
      // 앞표지 상자의 비율은 예시와 같이 1권의 것 하나다(책마다 상자가 달라지지 않는다)
      coverAspect: books[0].coverAspect,
      lockupWidth: stage.lockup.width,
      lockupHeight: stage.lockup.height,
    })
    // 서가와 같은 간격·줄의 시작 자리(`shelf/useShelfLayout.ts`)
    const widest = Math.max(0, ...books.map((b) => b.coverAspect))
    const spine = books.reduce((sum, b) => sum + b.spineAspect, 0) / books.length
    const { gap } = shelfGapsFor({ bookHeight: stage.bookHeight, viewportWidth: stage.width, coverAspect: widest, spineAspect: spine })
    const origin = jukeboxOriginFor(books, {
      bookHeight: stage.bookHeight,
      gap,
      lineupLeft: lineupLeftFor(stage.width),
      slotX: layout.slotX - stage.width / 2,
    })
    return {
      layout,
      origin,
      // 웰컴에서 서가 화면의 위는 화면 위에서 이만큼 아래에 있다: 캔버스를 이만큼 위로 넓히면 화면 전체를 덮는다
      // 정수 px로 맞춘다(캔버스·자르는 선·장면에 같은 값이 간다): 소수로 넓히면 다시 잰 캔버스의 치수가 흔들린다
      raise: Math.round(Math.max(0, stage.height - stage.peekShift)),
      move: { x: layout.away.x, y: layout.away.y, scale: JUKEBOX_LOCKUP_SCALE } satisfies LockupMove,
      shift: { x: layout.away.x - stage.lockup.left, y: layout.away.y - stage.lockup.top, scale: JUKEBOX_LOCKUP_SCALE },
    }
  }, [stage, books])

  const enabled = setup !== null && jukeboxEnabled({ reducedMotion: reduced, width: stage?.width ?? 0, webgl })
  const want = enabled && screen === 'intro' && book !== 'wait'
  const [state, setState] = useState<JukeboxState>(JUKEBOX_OFF)
  // 화면이 바뀐 바로 그 그리기에서 켜고 끈다(한 프레임이라도 뽑힌 책이 다른 화면에 끼지 않게)
  // 뽑힌 책이 책 페이지를 오가는 동안(`book`)에는 그 단계의 사건으로 바꾼다: 날아가는 동안에는 끄지 않고, 닿으면 끄고,
  // 돌아올 때는 그 책이 뽑힌 채로 켠다
  const back = typeof book === 'object' && book !== null ? book.back : null
  const lifted = state.on && (state.phase === 'lift' || state.phase === 'hold' || state.phase === 'leave')
  const event: JukeboxEvent =
    book === 'out' && enabled && lifted
      ? { type: 'leave' }
      : back !== null && want && (!state.on || state.phase === 'leave')
        ? { type: 'return', index: back, ms: jukeboxFlightMs(), randomQuote: (quoteRandom ?? Math.random)() }
        : !want && book === null && state.on && state.phase === 'leave'
          ? { type: 'land' }
          : { type: want ? 'on' : 'off' }
  const now = jukeboxAfter(state, event)
  if (now !== state) setState(now)

  const [hidden, setHidden] = useState(() => document.hidden)
  useEffect(() => {
    const onChange = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])

  // 뽑는 자리의 책과 그 책의 문장(책을 고를 때 받은 무작위로 고른다: 그 책에 머무는 동안 바뀌지 않는다)
  const picked = now.on && now.index !== null && books[now.index] ? { no: books[now.index].no, index: now.index } : null
  const quote = picked ? jukeboxQuoteFor(picked.no, now.quoteRoll ?? 0) : null
  const chars = quoteChars(quote)
  const charsRef = useRef(chars)
  charsRef.current = chars

  // 지금 단계의 시간이 다 되면 다음 단계로. 머무는 시간은 문장이 다 타이핑된 뒤부터 잰다
  const { on, phase, round, raised } = now
  const wait = jukeboxWaitMs(now, chars)
  const count = books.length
  const origin = setup?.origin ?? 0
  // 문장이 없는 책은 뽑지 않는다(2026-12-09 편집자 요청)
  const pickable = useMemo(() => jukeboxPickable(books), [books])
  useEffect(() => {
    if (!on || wait === null || hidden) return
    const id = setTimeout(() => {
      const roll = random ?? Math.random
      const tick = { type: 'tick', count, origin, randomSteps: roll(), randomSide: roll(), randomQuote: (quoteRandom ?? Math.random)(), pickable } as const
      setState((s) => (s.on && s.phase === phase && s.round === round ? jukeboxAfter(s, tick) : s))
    }, wait)
    return () => clearTimeout(id)
  }, [on, phase, round, wait, hidden, count, origin, random, quoteRandom, pickable])

  // 머물기 시작한 때: 잡았다 놓을 때 남은 머무는 시간을 여기서부터 잰다
  const holdAt = useRef(0)
  useEffect(() => {
    if (phase === 'hold') holdAt.current = Date.now()
  }, [phase, round])
  const hold = useCallback((held: boolean) => {
    setState((s) =>
      jukeboxAfter(s, held ? { type: 'grab' } : { type: 'release', elapsedMs: Date.now() - holdAt.current, chars: charsRef.current }),
    )
  }, [])
  // 조작부(2026-12-08): 넘기기와 일시정지
  const skip = useCallback(() => setState((s) => jukeboxAfter(s, { type: 'skip' })), [])
  const togglePause = useCallback(() => {
    setState((s) =>
      jukeboxAfter(s, s.paused ? { type: 'resume', elapsedMs: Date.now() - holdAt.current, chars: charsRef.current } : { type: 'pause' }),
    )
  }, [])
  const paused = now.paused === true

  // 떠난 뒤: 뽑힌 책이 줄로 돌아가고 화면 전환이 끝나면 넓혀 둔 캔버스를 거둔다
  useEffect(() => {
    if (on || !raised) return
    const id = setTimeout(() => setState((s) => jukeboxAfter(s, { type: 'settle' })), JUKEBOX_MOTION.settleMs)
    return () => clearTimeout(id)
  }, [on, raised])

  const scene: SceneJukebox | null = setup ? jukeboxSceneFor(now, setup.layout) : null
  const view: JukeboxView = {
    on: now.on,
    phase: now.phase,
    picked,
    quote,
    tinted: now.tinted !== null ? (books[now.tinted]?.no ?? null) : null,
    away: now.away && setup !== null,
    shift: setup?.shift ?? null,
    layout: setup?.layout ?? null,
    paused,
  }
  return {
    view,
    scene,
    /** 캔버스를 위로 넓힐 양(px). 넓히지 않을 때는 0 */
    raise: now.raised && setup ? setup.raise : 0,
    /** 로고 묶음이 빠져 있는 자리(큰 로고가 헤더로 날아갈 때 여기서 출발한다). 가운데에 있으면 null */
    move: now.away && setup ? setup.move : null,
    /** 화면이 알린다: 잡았다(true: 포인터가 글·앞표지·영상 위에 있다, 키보드 포커스가 그 안에 있다, 영상을 튼다) / 놓았다(false) */
    hold,
    /** 조작부의 `다음`: 머무는 책을 바로 내려보내 다음 책으로 넘긴다(머무는 중에만 듣는다) */
    skip,
    /** 조작부의 일시정지: 켜고 끈다 */
    togglePause,
    /** 일시정지 중인가 */
    paused,
    /** 주크박스를 넣는 환경인가(WebGL 서가, 폭 900px 이상, 움직임 줄이기 꺼짐, 치수를 쟀다): 뽑힌 책을 책 페이지로 날릴 수 있다 */
    ready: enabled,
  }
}
