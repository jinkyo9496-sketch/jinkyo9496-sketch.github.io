import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'pretendard/dist/web/static/pretendard-dynamic-subset.css'
import './index.css'
import App from './App'
import { rendererFromQuery } from './shelf3d/renderer'
import { isQuoteReview } from './dev/reviewState'

const root = createRoot(document.getElementById('root')!)

// 개발 서버의 `?quotes=review`: 사이트 대신 문장 거르기 화면(2026-12-09).
// 바깥의 `import.meta.env.DEV`는 빌드가 이 갈래(와 동적 import)를 통째로 지우게 하는 상수라 남겨 둔다

if (import.meta.env.DEV && isQuoteReview(window.location.search, import.meta.env.DEV)) {
  void import('./dev/QuoteReview').then(({ QuoteReview }) =>
    root.render(
      <StrictMode>
        <QuoteReview />
      </StrictMode>,
    ),
  )
} else {
  root.render(
    <StrictMode>
      {/* `?shelf=css`로 CSS 서가를, `?shelf=webgl`로 WebGL 서가를 강제할 수 있다 */}
      {/* 개발 서버에서는 `?shelf=nogpu`로 그래픽 가속이 없는 기기를 흉내 낸다(사이트 대신 뜨는 큰 안내 확인용) */}
      <App renderer={rendererFromQuery(window.location.search, import.meta.env.DEV)} />
    </StrictMode>,
  )
}
