/**
 * 프로젝트 기본 설정
 *
 * category    : 프로젝트 구분 (advance: 사전등록 / onsite: 현장등록)
 * year        : 프로젝트 연도
 * projectName : 실제 프로젝트 폴더명
 * title       : 브라우저 제목 + 링크 미리보기(카톡 등) 제목
 *
 * title은 빌드할 때 index.html의 <title>·og:title에 직접 들어간다(vite.config.ts).
 * 카톡 미리보기는 스크립트를 실행하지 않으므로 index.html에 적힌 값만 보인다.
 */
// export const PROJECT_CONFIG = {
//   category: 'advance',
//   year: '2026',
//   projectName: 'cj2027',
//   // title: '2026 한반도해상풍력 연말 초청 만찬',
//   title: 'CJ ENM 광고주설명회 MEET & GROW 2027',

// } as const

// export const PROJECT_CONFIG = {
//   category: 'onsite',
//   year: '2026',
//   projectName: 'unboxday',
//   title: 'UNBOXING DAY 2026 현장등록',
// } as const satisfies ProjectConfig

export const PROJECT_CONFIG = {
  category: 'advance',
  year: '2026',
  projectName: 'sound',
  title: 'SOUND+ 2026 THE NEXT PLAYER',
} as const satisfies ProjectConfig

/**
 * 프로젝트 설정 타입
 */
export type ProjectCategory = 'advance' | 'onsite'

export type ProjectConfig = {
  category: ProjectCategory
  year: string
  projectName: string
  title: string
}

/**
 * 프로젝트 경로 생성
 */
export const PROJECT_PATH = `/${PROJECT_CONFIG.category}/${PROJECT_CONFIG.year}/${PROJECT_CONFIG.projectName}`
