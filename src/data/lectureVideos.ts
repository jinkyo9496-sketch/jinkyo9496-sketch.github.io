/**
 * 웰컴의 주크박스(2026-12-07): 책이 뽑혀 올라오면 왼쪽 아래에 그 책 저자의 서가명강 강의 영상(유튜브)을 놓는다.
 * 그 권별 영상 id(유튜브 주소의 `v=` 뒤 11자).
 * - 임시 표다: 채널 youtube.com/@sgmk 의 영상 제목(저자 이름·책 제목)으로 맞췄다. 영상을 열어 내용을 확인하지는 않았다.
 *   편집자가 권별로 바꿀 수 있다: 권마다 한 줄.
 * - 영상이 없는 권 23·25·39·43은 넣지 않는다(그 권에서는 영상 자리가 비어 있다).
 * - 24·32권(박찬국)은 그 책을 제목에 단 영상이 없어 같은 저자의 다른 강의를 넣었다.
 * 저자 화면의 사진이 여는 영상(`authorPhotos.ts`의 `video`: 편집자가 준 주소 그대로)과는 따로 둔 표다(45·47권은 영상이 다르다).
 * 테스트 `tests/lectureVideos.test.ts`.
 */
export const lectureVideos: Readonly<Record<number, string>> = {
  1: 'J_wwwY5zRUg',
  2: 't5nI_7sXCfU',
  3: 'NN6Rupp1FDY',
  4: 'sZ4_PwIvFn0',
  5: 'FKB-uRryri8',
  6: 'ENP0cDULbSs',
  7: '1GGrMAYnb3s',
  8: 'eHKAi9VfdNg',
  9: 'aSqyisvL0Dw',
  10: 'tGdozEAiQsw',
  11: 'LFTWsN1Szu0',
  12: 'VhAZopVZYik',
  13: 'Qngzkh2wWco',
  14: 'I2cu8hyupnk',
  15: 'LDJSq7IMsPo',
  16: '4ZbwOEZloDM',
  17: 'bV4JmfsDUuY',
  18: '76zKb7jcxL4',
  19: 'Qui664g25xU',
  20: 'KMSA07lGHIg',
  21: 'ZbJqmz2Wujg',
  22: 'kFMC_oMChco',
  // 23권: 영상 없음
  24: '-Rgtmku82qw', // 박찬국: 이 책을 제목에 단 영상이 없어 같은 저자의 다른 강의
  // 25권: 영상 없음
  26: 'T-OHDC8q9ps',
  27: 'pku92Rfbqv8',
  28: 'kfyxZCbKiVc',
  29: 'jt-4xA1keYM',
  30: 'aRcOj1_iR_4',
  31: '22751vT9CiM',
  32: '6ojgPMwBhUg', // 박찬국: 이 책을 제목에 단 영상이 없어 같은 저자의 다른 강의
  33: 'l3402W-60LE',
  34: 'SNys6iGIPcs',
  35: 'Geo_7HarxUA',
  36: '5DNjaKg1n5s',
  37: 'J6dfVrotQ7M',
  38: 'OTiGAvk9L-w',
  // 39권: 영상 없음
  40: '7oCh1v0UmkY',
  41: 'FNBFzOgqIQ8',
  42: 'VDzNQYjuTmY',
  // 43권: 영상 없음
  44: 'aGwdth3FymY',
  45: 'Hnyvuewpilw',
  46: '68Cce8vDFgY',
  47: 'B0_qkjX6aOg',
  48: '6NF0NBKnbY8',
}

/** 그 권의 영상 id. 영상이 없는 권이면 null */
export function lectureVideoFor(no: number): string | null {
  return lectureVideos[no] ?? null
}

/** 유튜브 썸네일 그림의 출처 */
const THUMB_ORIGIN = 'https://i.ytimg.com'
/** 유튜브 플레이어의 주소(쿠키를 심지 않는 주소). 신간 소개의 `featureVideoSrc`(`feature/Feature.tsx`)와 같은 출처다 */
const PLAYER_ORIGIN = 'https://www.youtube-nocookie.com'

/** 썸네일 그림(640×480. 위아래에 검은 띠가 있어 화면에서 16:9로 잘라 쓴다) */
export const lectureThumbSrc = (id: string) => `${THUMB_ORIGIN}/vi/${id}/sddefault.jpg`

/** 640×480 그림이 없는 영상일 때의 대체 그림(480×360. 모든 영상에 있다) */
export const lectureThumbFallbackSrc = (id: string) => `${THUMB_ORIGIN}/vi/${id}/hqdefault.jpg`

/**
 * 썸네일을 눌렀을 때 그 자리에 넣는 플레이어의 주소: 누른 것이라 소리와 함께 바로 틀고(`autoplay`),
 * 끝난 뒤의 추천은 같은 채널 것만(`rel=0`). 신간 소개와 달리 소리를 끄지 않고 밖에서 조작하지도 않는다
 * (`mute`·`enablejsapi` 없음: 닫을 때는 플레이어를 통째로 없앤다)
 */
export const lectureVideoSrc = (id: string) => `${PLAYER_ORIGIN}/embed/${id}?autoplay=1&rel=0`
