/**
 * cj2027 사전등록 마감 전환
 * - CLOSE_AT 이후에는 신청(/)·완료(/complete) 화면 대신 마감 이미지(/closed)를 보여 준다. 관리자 화면은 그대로.
 * - 휴대폰 시계가 틀려도 맞도록 서버 응답의 Date 헤더로 시각을 보정한다(페이지당 한 번만 조회).
 * - 마감을 풀려면 CLOSE_AT을 null로 바꾼다.
 */
export const CLOSE_AT: string | null = '2026-12-08T00:00:00+09:00'

// 서버 시각 - 브라우저 시각 (ms). 조회 실패 시 0 → 브라우저 시각 사용
let offsetPromise: Promise<number> | null = null

const loadServerOffset = async (): Promise<number> => {
  try {
    const res = await fetch(window.location.href, { method: 'HEAD', cache: 'no-store' })
    const serverDate = res.headers.get('Date')
    const serverTime = serverDate ? Date.parse(serverDate) : NaN
    return Number.isNaN(serverTime) ? 0 : serverTime - Date.now()
  } catch {
    return 0
  }
}

export const isRegistClosed = async (): Promise<boolean> => {
  if (!CLOSE_AT) return false
  offsetPromise ??= loadServerOffset()
  const now = Date.now() + (await offsetPromise)
  return now >= Date.parse(CLOSE_AT)
}
