import { describe, expect, it } from 'vitest'
import { books } from '../src/data/books'
import { lectureThumbFallbackSrc, lectureThumbSrc, lectureVideoFor, lectureVideoSrc, lectureVideos } from '../src/data/lectureVideos'

const nos = Object.keys(lectureVideos).map(Number)

describe('lectureVideos: 권별 서가명강 유튜브 영상', () => {
  it('표의 권 번호는 모두 실제 책이다', () => {
    const real = new Set(books.map((b) => b.no))
    expect(nos.filter((no) => !real.has(no))).toEqual([])
  })

  it('영상이 없는 23·25·39·43권은 표에 없고, 나머지 권은 모두 있다', () => {
    const missing = books.map((b) => b.no).filter((no) => !(no in lectureVideos))
    expect(missing).toEqual([23, 25, 39, 43])
    expect(nos).toHaveLength(44)
  })

  it('id는 유튜브의 11자 형식이고 겹치는 것이 없다', () => {
    const ids = Object.values(lectureVideos)
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9_-]{11}$/)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('lectureVideoFor: 그 권의 id, 영상이 없는 권이면 null', () => {
    expect(lectureVideoFor(1)).toBe('J_wwwY5zRUg')
    expect(lectureVideoFor(24)).toBe('-Rgtmku82qw')
    expect(lectureVideoFor(23)).toBeNull()
    expect(lectureVideoFor(999)).toBeNull()
  })

  it('썸네일 주소: 640×480 그림(sddefault), 없을 때의 대체는 480×360(hqdefault)', () => {
    expect(lectureThumbSrc('J_wwwY5zRUg')).toBe('https://i.ytimg.com/vi/J_wwwY5zRUg/sddefault.jpg')
    expect(lectureThumbFallbackSrc('J_wwwY5zRUg')).toBe('https://i.ytimg.com/vi/J_wwwY5zRUg/hqdefault.jpg')
  })

  it('재생 주소: 쿠키를 심지 않는 주소에서, 누르면 바로 틀고(autoplay) 추천은 같은 채널 것만(rel=0)', () => {
    expect(lectureVideoSrc('-Rgtmku82qw')).toBe('https://www.youtube-nocookie.com/embed/-Rgtmku82qw?autoplay=1&rel=0')
  })
})
