import { LOGO_ALT, logoSrc } from './logoSrc'
import './gpuWall.css'

/** 큰 문구: 무엇을 해 달라는지 한 줄 */
export const GPU_WALL_TITLE = '그래픽 가속을 켜고 봐 주세요.'

/** 그 아래의 설명. Chrome·Edge의 설정에 적힌 이름이 "그래픽 가속" 또는 "하드웨어 가속"이라 두 말을 함께 적는다 */
export const GPU_WALL_BODY =
  '이 사이트는 3D 서가로 만들어져, 그래픽 가속(하드웨어 가속)이 꺼진 브라우저에서는 열리지 않습니다. 브라우저 설정의 시스템 항목에서 그래픽 가속 사용을 켜고 브라우저를 다시 시작해 주세요.'

/** 밝은 바탕용 로고 그림(없으면 글자 워드마크) */
const LOGO = typeof logoSrc === 'string' ? logoSrc : (logoSrc?.ink ?? null)

/**
 * 그래픽 가속이 꺼진 환경에서 사이트 대신 뜨는 화면(2026-11-26 편집자 요청): 로고와 큰 문구, 설명 한 문단뿐이다.
 * 누를 것이 없다(가속을 켜고 다시 여는 수밖에 없다). 언제 뜨는가는 `shelf3d/renderer.ts`의 `accelerationOff`, 그리는 것은 App.
 */
export function GpuWall() {
  return (
    <main className="gpuwall">
      {LOGO ? <img className="gpuwall__logo" src={LOGO} alt={LOGO_ALT} /> : <p className="gpuwall__logo">{LOGO_ALT}</p>}
      <h1 className="gpuwall__title">{GPU_WALL_TITLE}</h1>
      <p className="gpuwall__body">{GPU_WALL_BODY}</p>
    </main>
  )
}
