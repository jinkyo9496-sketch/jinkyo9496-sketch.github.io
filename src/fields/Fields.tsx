import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ViewToggle } from '../chrome/ViewToggle'
import { VolumeDial } from '../chrome/VolumeDial'
import { bandShift } from './bandFollow'
import { volumeNo } from '../data/books'
import { fieldBooks, fieldLabel, fields } from '../data/fields'
import type { FlightPhase, FlyReturner, FlyStarter } from '../fields3d/FieldBooks3D'
import type { FieldsSceneFactory } from '../fields3d/sceneTypes'
import { useFieldBooks3D } from '../fields3d/useFieldBooks3D'
import type { Renderer } from '../shelf3d/renderer'
import { FieldCovers } from './FieldCovers'
import { FieldDial } from './FieldDial'
import './fields.css'

interface Props {
  /** 지금 가리키는 학문의 index(`data/fields.ts`). 상태는 App이 가진다(`app/screen.ts`의 `field`) */
  currentField: number
  /** 학문 이름을 누르면 그 index로 부른다 */
  onFieldChange: (index: number) => void
  /**
   * 책 자리를 무엇으로 그릴지. App이 서가와 같은 판정(`chooseRenderer`: WebGL 가능 여부·폭 900px)의 결과를 내려 준다.
   * 'webgl'이면 3D 책(`fields3d/FieldBooks3D`), 'css'(기본)면 평면 표지(`FieldCovers`)
   */
  renderer?: Renderer
  /** 이 화면이 보이는가(3D 책은 보일 때 처음부터 등장하고, 보이지 않는 동안에는 그리지 않는다). 기본 true */
  active?: boolean
  /** `서가로 보기`로 떠나는 중인가(2026-12-08): 3D 책이 서랍으로 들어간다. 그동안 `active`는 켜 둔다 */
  leaving?: boolean
  /**
   * 분류 보기의 끝에서 저자 화면으로 내려가 책이 화면 위에 남는 동안인가(2026-12-08): 서랍 입구에 걸린 맨 앞 책이 다 보이게
   * 3D 책의 줄이 오른쪽으로 밀린다(`fields3d/FieldBooks3D`의 `rest`)
   */
  rest?: boolean
  /** 3D 책의 장면을 만드는 함수(테스트에서 가짜 장면을 넣는다) */
  createBooksScene?: FieldsSceneFactory
  /**
   * 책(3D)을 골랐다: 그 책의 번호. App이 책 페이지를 연다. fly를 부르면 그 책이 들려서 책 페이지의 자리로 날아간다
   * (`fields3d/FieldBooks3D`의 `FlyStarter`)
   */
  onOpenBook?: (no: number, fly: FlyStarter) => void
  /**
   * 책 페이지로 날아가는·돌아오는 전환의 단계(App이 정한다). 그동안 다이얼은 옅어지고(`data-flight`.
   * 돌아올 때는 책이 날아오는 동안 다시 나타난다), 캔버스는 화면 위로 올라온다
   */
  flight?: FlightPhase
  /** App이 "돌아오게 하기"를 받아 갈 곳(`fields3d/FieldBooks3D`의 `FlyReturner`). 3D 책이 그려져 있는 동안에만 들어 있다 */
  returner?: { current: FlyReturner | null }
  /** 평면 표지를 눌렀다: 그 책의 번호와 누른 버튼. App이 상세 창을 연다(닫히면 그 버튼으로 포커스) */
  onOpenDetail?: (no: number, opener: HTMLElement) => void
  /** 왼쪽 아래의 `서가로 보기`를 눌렀다(2026-12-08): App이 서가로 보기로 바꾼다 */
  onOpenShelf?: () => void
  /**
   * 메인 책(빨간 선에 가장 가까운 책)의 권 번호가 바뀌었다(2026-12-08 7차): App이 그 책의 옅은 대표색을 바탕에 깐다.
   * 3D 책이 아니면(평면 표지·받는 중) null
   */
  onLead?: (no: number | null) => void
}

/** 보기를 바꾸는 버튼의 글(서가의 하단 바에는 `chrome/BottomBar`의 `분류로 보기`가 같은 자리에 있다) */
export const SHELF_VIEW_LABEL = '서가로 보기'

let lastLogged: string | null = null
/** 평면 표지로 물러난 이유를 한 줄 남긴다(같은 이유는 한 번만) */
function logFallback(reason: string) {
  if (reason === lastLogged) return
  lastLogged = reason
  console.info(`[학제별 분류] 3D 책 대신 평면 표지로 표시: ${reason}`)
}

/**
 * 분류로 보기(학제별 분류. 2026-12-08 편집자 요청으로 서가 화면의 다른 보기가 됐다: 서가 화면 왼쪽 아래의 `분류로 보기`로
 * 들어오고, 같은 자리의 `서가로 보기`로 나간다). 서가 화면과 같은 틀이다: 위에 가리키는 학문의 책 이름이 놓인 제목 띠,
 * 가운데 왼쪽에 책과 같은 높이의 세로 다이얼(평면)·오른쪽에 그 학문의 책, 아래 줄 왼쪽에 `서가로 보기`.
 * 휠·키보드·쓸기는 App(`useScreen`)이 맡는다: 다이얼 위의 휠과 키·쓸기는 다이얼을 돌리고, 다이얼 밖(책 위)의 휠은 화면을
 * 옮긴다(아래 = 저자 화면, 위 = `서가로 보기`처럼 서가로 돌아온 뒤 신간 소개. 2026-12-08 5차·8차. 규칙은 `app/screen.ts`의 `fieldsReducer`). 책 줄을 끌어 넘기는
 * 것은 책 자리(`FieldBooks3D`)가 맡고, 책을 고르면 App에 알린다(3D는 책 페이지, 평면 표지는 상세 창). 탭 순서는 다이얼의
 * 지금 학문 → (`<`) → 그 학문의 책들 → (`>`) → `서가로 보기` → 권수 다이얼(3D 책일 때만).
 */
export function Fields({
  currentField,
  onFieldChange,
  renderer = 'css',
  active = true,
  leaving = false,
  rest = false,
  createBooksScene,
  onOpenBook,
  onOpenDetail,
  onOpenShelf,
  onLead,
  flight = null,
  returner,
}: Props) {
  const field = fields[currentField] ?? fields[0]

  // 책 자리: WebGL을 쓸 수 있으면 3D 책(three는 따로 받는다), 받지 못했거나 그리다 문제가 생기면 평면 표지
  const books3d = useFieldBooks3D(renderer === 'webgl')
  const [sceneFailure, setSceneFailure] = useState<string | null>(null)
  const failure = sceneFailure ?? (books3d.failed ? '3D 책 묶음을 받지 못함' : null)
  const Books3D = renderer === 'webgl' && !failure ? books3d.FieldBooks3D : null
  useEffect(() => {
    if (failure) logFallback(failure)
  }, [failure])

  // 제목 띠가 가리키는 책(2026-12-08): 포인터를 올린 책, 없으면 빨간 선에 가장 가까운 책(5차). 3D 책 자리가 알려 준다(`onPoint`)
  const [point, setPoint] = useState<{ field: string; lead: number; hover: number | null }>({ field: field.name, lead: 0, hover: null })
  const pointNow = point.field === field.name ? point : { field: field.name, lead: 0, hover: null }
  const onPoint = useCallback((next: { lead: number; hover: number | null }) => setPoint({ field: field.name, ...next }), [field.name])
  const pointed = pointNow.hover ?? pointNow.lead
  // 메인 책(빨간 선에 가장 가까운 책)을 App에 알린다: 바탕색(2026-12-08 7차). 포인터를 올린 책은 바탕을 바꾸지 않는다
  const leadNo = Books3D ? (fieldBooks(field)[pointNow.lead]?.no ?? null) : null
  useEffect(() => {
    onLead?.(leadNo)
  }, [onLead, leadNo])
  // 띠는 책 줄을 따라 밀린다(2026-12-08 5차): 빨간 선에 있는 책의 제목이 그 선의 가운데에 오고, 끄는 만큼 함께 움직인다
  // (`bandFollow.ts`). 프레임마다 오므로 다시 그리지 않고 띠의 줄에 바로 적는다
  const trackRef = useRef<HTMLDivElement>(null)
  const track = useRef<{ pos: number; stops: number[]; focus: number }>({ pos: 0, stops: [], focus: 0 })
  const followTrack = useCallback(() => {
    const el = trackRef.current
    if (!el) return
    const { pos, stops, focus } = track.current
    // 첫 제목의 왼쪽 끝에서 잰 가운데들(빨간 선 focus도 첫 책의 왼쪽 끝에서 잰다. 띠의 안쪽 여백과 상관없게)
    const items = Array.from(el.children as HTMLCollectionOf<HTMLElement>)
    const origin = items[0]?.offsetLeft ?? 0
    const centers = items.map((item) => item.offsetLeft - origin + item.offsetWidth / 2)
    el.style.setProperty('--ftitles-x', `${bandShift(pos, stops, centers, focus).toFixed(1)}px`)
  }, [])
  const onScroll = useCallback(
    (next: { pos: number; stops: number[]; focus: number }) => {
      track.current = next
      followTrack()
    },
    [followTrack],
  )
  // 학문이 바뀌면 새 띠가 그려진다: 지금 자리를 다시 적는다
  useLayoutEffect(followTrack, [followTrack, field.name])
  // 책 아래의 권수 다이얼로 그 책에 가기(3D 책 자리가 채운다)
  const seek = useRef<((index: number) => void) | null>(null)

  // 학문이 바뀌면 보조 기술에 한 번 알린다. 포커스가 다이얼에 있으면 포커스가 새 학문으로 옮겨 가며
  // 이미 읽히므로 알리지 않는다(서가의 책 알림과 같은 방식). 처음에는 알리지 않는다.
  const label = fieldLabel(field)
  const [announcement, setAnnouncement] = useState('')
  const announced = useRef(label)
  useEffect(() => {
    if (announced.current === label) return
    announced.current = label
    const focusOnDial = document.activeElement?.closest('.fdial') != null
    setAnnouncement(focusOnDial ? '' : label)
  }, [label])
  // 화면을 떠나 있는 동안에는 알림을 비워 둔다: 돌아왔을 때 같은 학문이어도 다시 읽힌다
  useEffect(() => {
    if (!active) setAnnouncement('')
  }, [active])

  return (
    <section className="fields" aria-labelledby="fields-title" data-flight={flight ?? undefined}>
      {/*
        책 페이지를 닫고 돌아오면 포커스가 여기에 온다(`app/useScreen.ts`): 책에 두지 않아 책 둘레에 포커스 링이 생기지 않고,
        다음 Tab은 다이얼의 지금 학문부터다. 포커스가 오면 지금 학문을 한 번 알린다(떠나면 비운다)
      */}
      <h1
        id="fields-title"
        className="fields__anchor sr-only"
        tabIndex={-1}
        onFocus={() => setAnnouncement(label)}
        onBlur={() => setAnnouncement('')}
      >
        학제별 분류
      </h1>
      {/* 제목 띠: 가리키는 학문의 책 이름(서가의 타이틀 띠와 같은 글자). 장식이다: 책의 이름은 책 버튼이 읽어 준다 */}
      <div className="fields__band">
        <div key={field.name} className="ftitles" aria-hidden="true" data-pointing={Books3D ? '' : undefined}>
          <div ref={trackRef} className="ftitles__track">
            {fieldBooks(field).map((book, i) => (
              // 3D 책이면 제목을 누르면 그 책이 빨간 선으로 온다(2026-12-08 7차 편집자 요청. 띠는 따라 움직인다). 장식이라
              // 읽기 도구·키보드에는 같은 일을 하는 권수 다이얼이 있다
              <span
                key={book.no}
                className="ftitles__item"
                data-on={i === pointed ? '' : undefined}
                data-go={Books3D ? '' : undefined}
                onClick={Books3D ? () => seek.current?.(i) : undefined}
              >
                <span className="ftitles__title">{book.title}</span>
                <sup className="ftitles__no">{volumeNo(book.no)}</sup>
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="fields__content">
        <FieldDial fields={fields} current={currentField} onChange={onFieldChange} />
        {Books3D ? (
          <Books3D
            field={field}
            active={active}
            leaving={leaving}
            rest={rest}
            onPoint={onPoint}
            onScroll={onScroll}
            seek={seek}
            onFail={setSceneFailure}
            onOpenBook={(book, fly) => onOpenBook?.(book.no, fly)}
            flight={flight}
            returner={returner}
            {...(createBooksScene && { createScene: createBooksScene })}
          />
        ) : renderer === 'webgl' && !failure ? (
          // 3D 책을 받는 동안: 자리만 잡아 둔다(평면 표지를 잠깐 보였다가 바꾸지 않는다)
          <div className="fbooks3d" />
        ) : (
          <FieldCovers field={field} onOpen={onOpenDetail} />
        )}
        <div className="sr-only" role="status" aria-atomic="true">
          {announcement}
        </div>
      </div>
      <div className="fields__foot">
        <ViewToggle onClick={onOpenShelf}>{SHELF_VIEW_LABEL}</ViewToggle>
        {/*
          책 아래의 권수 다이얼(2026-12-08 5차 편집자 요청 "서가와 같이 빠른 이동", 모양은 서가의 하단 바와 같다): 그 학문의 책마다 선,
          지금 책 = 빨간 선에 가장 가까운 책. 누르면 그 책이 빨간 선으로 온다. 3D 책일 때만(평면 표지는 가로 스크롤로 넘긴다)
        */}
        {Books3D && (
          <VolumeDial className="fields__dial" books={fieldBooks(field)} currentIndex={pointNow.lead} onGo={(i) => seek.current?.(i)} />
        )}
      </div>
    </section>
  )
}
