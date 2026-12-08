/**
 * 사이트 소개(2026-12-08)의 문구와 주소. 화면은 `about/About.tsx`가 그린다.
 * 2026-12-08 편집자가 정한 값이다(처음의 Claude 추천안 ABOUT·CONTACT 칸과 '21세기북스 인문 교양 시리즈' 줄은 편집자 요청으로 없앴다).
 */
export const SITE_INFO = {
  /** 왼쪽: 시리즈 이름(화면에는 로고 그림, 이 글은 그 대체 글), 그 오른쪽의 작은 캐치프레이즈, 그 아래 안내 두 줄 */
  name: '서가명강',
  catchphrase: '서울대 가지 않아도 들을 수 있는 명강의',
  /** 캐치프레이즈에서 강조점을 찍는 글자(웰컴 화면의 캐치프레이즈와 같다) */
  dotted: ['서', '가', '명', '강'],
  note: ['서가명강은 (주)북이십일의 도서 시리즈입니다.', '매달 첫 번째 주 수요일 신간이 출간됩니다.'],
  /** 가운데: 문의 */
  email: 'book21@book21.co.kr',
  telLabel: 'Tel.',
  tel: '031-955-2746',
  /** 오른쪽: 로고 셋(차례대로) */
  instagram: 'https://www.instagram.com/21c_sgmk/',
  x: 'https://x.com/sgmk21',
  /** 맨 아래 줄 */
  copyright: '© (주)북이십일. All rights reserved.',
} as const
