/**
 * 책 페이지의 글 칸 '내지 한 장'의 스크롤(2026-11-27).
 * 글은 종이 안의 상자(`.bookpage__column`)에서만 스크롤된다. 글이 그 상자보다 길 때 종이 위의 휠은 글의 것이고
 * (끝에 닿은 뒤에도 권을 넘기지 않는다: 읽다가 책이 바뀌지 않게), 그 밖의 휠은 전처럼 권을 넘긴다(`app/useScreen.ts`).
 */
const SCROLLER = '.bookpage__column'

/** 이 자리의 휠은 글을 내리는 데 쓰는가: 종이의 스크롤 상자 안이고, 글이 상자보다 길다 */
export const wheelBelongsToSheet = (target: EventTarget | null): boolean => {
  const box = target instanceof Element ? target.closest<HTMLElement>(SCROLLER) : null
  return box !== null && box.scrollHeight > box.clientHeight + 1
}
