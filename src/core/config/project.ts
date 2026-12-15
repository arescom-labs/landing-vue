/**
 * 프로젝트 기본 설정
 *
 * category    : 프로젝트 구분 (advance: 사전등록 / onsite: 현장등록)
 * year        : 프로젝트 연도
 * projectName : 실제 프로젝트 폴더명
 * title       : 브라우저 제목 + 링크 미리보기(카톡 등) 제목
 * dbName      : 운영 서버에서 접속할 DB 이름 (예: arescom, arescom2, arescom3 — 영문·숫자·밑줄)
 * eventId     : 행사 ID (TB_EVENT_MANAGE.EVENT_ID)
 *               - 사전등록(advance): 반드시 적는다
 *               - 현장등록(onsite) : 적으면 그 행사, 비우면 사용 중(USE_AT='Y')인 행사
 * scanKey     : 현장등록(onsite) 참가자 구분값 = QR 내용 · 중복 확인 · QR 다시 보기 기준
 *               - 'phone'(기본, 비우면 이것): 휴대폰 번호
 *               - 'email': 이메일 (휴대폰을 받지 않는 행사)
 *               화면도 같은 값을 써야 한다(QR 다시 보기 입력칸 등).
 *
 * title은 빌드할 때 index.html의 <title>·og:title에 직접 들어간다(vite.config.ts).
 * 카톡 미리보기는 스크립트를 실행하지 않으므로 index.html에 적힌 값만 보인다.
 *
 * dbName·eventId·scanKey는 빌드할 때 백엔드 Landing/src/main/project/landing-project.yml로 만들어지고
 * 백엔드 WAR에만 들어간다. 로컬 개발 서버(bootRun)는 application.yml의 로컬 값을 쓴다.
 */
// export const PROJECT_CONFIG = {
//   category: 'advance',
//   year: '2026',
//   projectName: 'cj2027',
//   title: 'CJ ENM 광고주설명회 MEET & GROW 2027',
//   dbName: 'arescom',
//   eventId: 18,
// } as const satisfies ProjectConfig

// export const PROJECT_CONFIG = {
//   category: 'onsite',
//   year: '2026',
//   projectName: 'unboxday',
//   title: 'UNBOXING DAY 2026 현장등록',
//   dbName: 'arescom',
//   // eventId 없음 → 사용 중(USE_AT='Y')인 행사
// } as const satisfies ProjectConfig

// export const PROJECT_CONFIG = {
//   category: 'advance',
//   year: '2026',
//   projectName: 'sound',
//   title: 'SOUND+ 2026 THE NEXT PLAYER',
//   dbName: 'arescom2',
//   eventId: 9,
// } as const satisfies ProjectConfig

// export const PROJECT_CONFIG = {
//   category: 'onsite',
//   year: '2026',
//   projectName: 'lha',
//   title: 'LHALALA PRISM 2026 현장등록',
//   dbName: 'arescom3',
//   // eventId 없음 → 사용 중(USE_AT='Y')인 행사
//   scanKey: 'email', // 휴대폰 없이 이메일로 QR·중복 확인
// } as const satisfies ProjectConfig

export const PROJECT_CONFIG = {
  category: 'onsite',
  year: '2026',
  projectName: 'bio',
  title: '2026 바이오헬스 미래인재 AWARDS & FORUM 현장등록',
  dbName: 'arescom3',
  // eventId 없음 → 사용 중(USE_AT='Y')인 행사
  // scanKey 없음 → 휴대전화 번호로 QR·중복 확인
} as const satisfies ProjectConfig

/**
 * 프로젝트 설정 타입
 */
export type ProjectCategory = 'advance' | 'onsite'

export type ScanKey = 'phone' | 'email'

export type ProjectConfig = {
  category: ProjectCategory
  year: string
  projectName: string
  title: string
  dbName: string
  eventId?: number
  scanKey?: ScanKey
}

/**
 * 프로젝트 경로 생성
 */
export const PROJECT_PATH = `/${PROJECT_CONFIG.category}/${PROJECT_CONFIG.year}/${PROJECT_CONFIG.projectName}`
