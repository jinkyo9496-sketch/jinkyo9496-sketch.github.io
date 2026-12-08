/**
 * 사이트 소개 오른쪽의 로고 셋(2026-12-08 편집자 요청). 모두 한 색(`currentColor`)의 채운 그림이고 같은 높이(17px)에 놓인다.
 * 유튜브는 전체 메뉴의 로고(`menu/Menu.tsx`의 `YoutubeMark`)와 같은 그림이고, 인스타그램·X는 그 결(단색·채움·24 단위 상자)에 맞춰 그렸다.
 * 로고 그림의 둥근 모서리는 디자인 규칙의 예외다(메뉴의 유튜브와 같다).
 */
const svgProps = { 'aria-hidden': true, focusable: false } as const

export function YoutubeMark() {
  return (
    <svg className="about__mark" viewBox="0 0 24 17" width="24" height="17" {...svgProps}>
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M4 0h16a4 4 0 0 1 4 4v9a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4Zm5.6 4.6v7.8l6.8-3.9-6.8-3.9Z"
      />
    </svg>
  )
}

/** 인스타그램: 둥근 네모 테 + 렌즈 테 + 오른쪽 위의 점 */
export function InstagramMark() {
  return (
    <svg className="about__mark" viewBox="0 0 24 24" width="17" height="17" {...svgProps}>
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M7 0h10a7 7 0 0 1 7 7v10a7 7 0 0 1-7 7H7a7 7 0 0 1-7-7V7a7 7 0 0 1 7-7Zm0 2.4A4.6 4.6 0 0 0 2.4 7v10A4.6 4.6 0 0 0 7 21.6h10a4.6 4.6 0 0 0 4.6-4.6V7A4.6 4.6 0 0 0 17 2.4H7Zm5 3.9a5.7 5.7 0 1 1 0 11.4 5.7 5.7 0 0 1 0-11.4Zm0 2.4a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6Zm6-3.7a1.45 1.45 0 1 1 0 2.9 1.45 1.45 0 0 1 0-2.9Z"
      />
    </svg>
  )
}

/** X: 굵은 사선과 가는 사선이 엇갈린 글자 */
export function XMark() {
  return (
    <svg className="about__mark" viewBox="0 0 24 24" width="16" height="16" {...svgProps}>
      <path
        fill="currentColor"
        d="M18.9 1.15h3.68l-8.04 9.19L24 22.85h-7.4l-5.8-7.58-6.64 7.58H.47l8.6-9.83L0 1.15h7.59l5.25 6.93 6.06-6.93Zm-1.29 19.5h2.04L6.49 3.24H4.3l13.31 17.41Z"
      />
    </svg>
  )
}
