/**
 * 서가 아래 저자 화면(2026-12-04)에 흐르는 사진과 그 위에 얹는 책 속 문장. 원본 사진은 `서가 아래 저자/`, 16:9로 자른 것이
 * `public/authors/NN.jpg`(`scripts/cropAuthorPhotos.py`). 사진을 더하려면 원본을 그 폴더에 넣고 스크립트의 `CROPS`와 여기에
 * 한 줄씩 더한다. 이름표(읽기 도구용)는 `books`에서 읽는다.
 * 문장과 줄바꿈은 편집자가 준 그대로다(2026-12-04). 놓는 쪽(`side`)은 사진에서 사람이 없는 쪽이다.
 */
export interface AuthorPhoto {
  /** 그 저자의 책(권 번호) */
  no: number
  src: string
  /** 사진 위에 얹는 문장: 줄마다 한 항목(편집자가 정한 줄바꿈) */
  quote: readonly string[]
  /** 문장을 놓는 쪽 */
  side: 'left' | 'right'
  /**
   * 책 제목과 저자를 적는 자리의 위(사진 높이 대비 %): 문장의 반대편에서 사람의 몸에 얹히지 않는 배경 자리를 사진마다 골랐다
   * (2026-12-04 편집자: "좌하단에 고정되니 딱딱"… "몸 위에 올라가지 않게, 배경 공간에 적당한 위치에")
   */
  creditTop: number
  /** 책 제목·저자 표기의 폭(사진 폭의 %). 사람이 가까워 한 줄로 두면 닿는 사진만 좁혀 줄을 나눈다. 없으면 22. */
  creditWidth?: number
  /** 책 제목·저자 표기를 그 쪽 끝에서 띄우는 양(사진 폭의 %). 없으면 3. */
  creditInset?: number
  /** 사진을 누르면 새 창으로 여는 그 저자의 유튜브 영상(2026-12-07 편집자가 준 주소 그대로) */
  video: string
}

const QUOTES: readonly Omit<AuthorPhoto, 'src'>[] = [
  {
    no: 45,
    video: 'https://www.youtube.com/watch?v=fkbU3D9UIYE',
    side: 'left',
    creditTop: 44,
    creditInset: 3.5,
    quote: ['"독성 폐기물을 최빈국 저소득 국가에', '내버리는 것에 대한 경제학적 논리는', '흠잡을 데 없이 완벽하다"는 말이 있다.', '과연 그럴까?'],
  },
  { no: 46, video: 'https://www.youtube.com/watch?v=68Cce8vDFgY', side: 'right', creditTop: 33, creditWidth: 19, quote: ['예로부터 리더들은', '겉으로는 공자와 맹자를 말하고', '뒤에서는 몰래 한비자를 읽었다.'] },
  {
    no: 47,
    video: 'https://www.youtube.com/watch?v=94WymgE8_mk&t=228s',
    side: 'right',
    creditTop: 54,
    creditInset: 13,
    quote: ['보통 외계인이라 하면', '지적 고등생명체를 떠올리지만,', '우리가 처음 접할 외계인은', '눈에 보이지 않는', '미생물일 가능성이 크다.'],
  },
  {
    no: 48,
    video: 'https://www.youtube.com/watch?v=6NF0NBKnbY8',
    side: 'right',
    creditTop: 50,
    creditWidth: 30,
    creditInset: 5,
    quote: ['CT 사진을 보고 병을 맞추는 건', '훈련된 비둘기도 가능하다.', 'AI가 정답을 알려주는 시대,', '인간의 일은 기계가 빠트린', '중간 과정을 채우는 일이다.'],
  },
]

export const authorPhotos: readonly AuthorPhoto[] = QUOTES.map((q) => ({ ...q, src: `/authors/${q.no}.jpg` }))
