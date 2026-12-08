/**
 * 서가의 바탕색(2026-12-03 편집자 요청): 가운데 책이 앞표지를 보이고 있을 때, 그 책의 대표색(책 페이지의 바탕색
 * `bookColors[N].background`)을 종이색에 옅게 섞은 색을 서가에 깐다. 책 페이지의 색은 그대로 두어,
 * 책을 누르면 같은 색이 옅은 데서 진하게 차오른다. 권마다 따로 정하는 값은 없다(규칙 하나, 신간도 저절로 따라온다).
 * 순수 계산이고 단위 테스트는 `tests/shelfTint.test.tsx`.
 */
import { bookColors } from './bookColors'
import { PAPER, hexToRgb, rgbToHex } from './colorMath'
import type { Screen } from '../app/screen'

/**
 * 사이트에 반영하는가. 켰다(2026-12-04 편집자: "(`?tint=50`) 이 버전을 개발 서버에 반영해주세요. 앞으로 이게 기본값입니다".
 * 2026-12-03에는 "개발 자료만 남겨두고 반영은 롤백"이라 꺼 두었었다). 끄려면 이 값만 false로 바꾼다
 * (그리고 `tests/shelfTint.test.tsx`·`tests/BookPage.test.tsx`의 켜짐 단언을 함께 고친다)
 */
export const SHELF_TINT_ON = true

/** 편집자가 고른 농도: 대표색 50% + 종이색 50%(2026-12-03). 농도는 이것 하나다 */
export const SHELF_TINT = 0.5

/** 그 권의 서가 바탕색: 종이색에 대표색을 `strength`(0~1)만큼 섞는다(sRGB 채널별). 색이 없는 권이면 null */
export function shelfTintFor(no: number, strength: number = SHELF_TINT): string | null {
  const color = bookColors[no]
  if (!color) return null
  const from = hexToRgb(PAPER)
  const to = hexToRgb(color.background)
  return rgbToHex(from.map((v, i) => v + (to[i] - v) * strength))
}

/**
 * 지금 서가에 바탕색을 까는가: 서가 화면이고, 가운데 책이 앞표지를 보이고 있고(책장이 지나가는 중·웰컴의 책등 줄이 아님),
 * 책 페이지가 보이지 않을 때(책 페이지는 제 색을 깐다)
 */
export function shelfTintOn({ screen, closed, pageShown }: { screen: Screen; closed: boolean; pageShown: boolean }): boolean {
  return screen === 'shelf' && !closed && !pageShown
}

/**
 * 분류 보기에 바탕색을 까는가(2026-12-08 7차 편집자 "서가에서는 책마다 배경색이 있죠? 여기서도 상단 제목에 검은색이 칠해진
 * 가장 메인 책의 배경색으로 화면 색이 바뀌게"): 분류 보기이고, 책 페이지가 보이지 않고, 서가 ↔ 분류로 보기가 바뀌거나 책 페이지로 날아가고 날아오는 중이 아닐 때(그동안은 캔버스가 제 바탕색을 칠한다:
 * 날아온 책이 놓인 뒤 색이 스며든다).
 * 어느 책의 색인지는 App이 `Fields`의 `onLead`(빨간 선에 가장 가까운 책)로 안다. 농도는 서가와 같다
 */
export function fieldsTintOn({ screen, pageShown, shifting }: { screen: Screen; pageShown: boolean; shifting: boolean }): boolean {
  return screen === 'fields' && !pageShown && !shifting
}

/**
 * 서가에 깔 농도(0이면 깔지 않는다): 스위치가 켜져 있으면 고른 농도 50% 하나다.
 * 다른 농도의 후보와 주소(`?tint=`)로 바꿔 보던 것은 없앴다(2026-12-07 편집자: "tint=50 외에 다른 진하기 비율은 필요 없습니다")
 */
export function shelfTintStrength(): number {
  return SHELF_TINT_ON ? SHELF_TINT : 0
}
