/**
 * '자세히 보기'의 서점 로고(2026-11-26). 로고 그림은 `public/stores/`에 두고 여기에 주소와 가로/세로 비율을 적는다.
 * 그림의 색은 쓰지 않는다: 투명한 바탕 위의 모양만 읽어(CSS `mask`) 그 자리의 글자색으로 칠한다. 그래서 평소에는 흐리고
 * 포인터를 올리면 또렷해지는 것이 어느 로고에서나 같다. SVG나 바탕이 투명한 PNG여야 한다.
 * 적지 않은 서점은 로고 대신 이름을 글자로 보인다. 서점의 상표라 모양을 고쳐 그리지 않는다(색만 한 색으로).
 */
import type { StoreKey } from '../data/stores'

export interface StoreLogo {
  src: string
  /** 가로 / 세로 */
  aspect: number
  /** 화면에서의 높이(px). 로고마다 생김새가 달라 눈에 같은 크기로 보이게 따로 정한다 */
  height: number
}

/**
 * 그림은 2026-11-26에 각 서점의 공식 사이트 머리의 로고를 받아 모양만 남긴 것이다(검은 모양 + 투명한 바탕, 여백을 잘라 낸 세로 96px PNG).
 * 2026-11-27(편집자 요청): 낱말까지 든 로고가 아니라 심볼만 쓴다. 받아 둔 같은 로고에서 잘라 냈다(새로 받지 않았다).
 *   교보문고 https://contents.kyobobook.co.kr/resources/fo/images/common/ink/united/logo_book.svg (KYOBO 교보문고 글자 위의 그림만)
 *   예스24   https://image.yes24.com/sysimage/renew/gnb/logoN4.svg (첫 글자: 점 둘이 찍힌 y)
 *   알라딘   https://image.aladin.co.kr/img/header/2023/aladin_logo.jpg (램프. 면마다 다른 색을 한 색의 실루엣으로 바꿨다)
 * 크기는 브라우저 탭의 사이트 아이콘쯤이다(높이 16~20px).
 */
export const STORE_LOGOS: Readonly<Partial<Record<StoreKey, StoreLogo>>> = {
  kyobo: { src: '/stores/kyobo.png', aspect: 1.26, height: 20 },
  yes24: { src: '/stores/yes24.png', aspect: 0.667, height: 20 },
  aladin: { src: '/stores/aladin.png', aspect: 2.177, height: 16 },
}
