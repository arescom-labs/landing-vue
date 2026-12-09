import { fileURLToPath, URL } from 'node:url'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import tailwindcss from '@tailwindcss/vite'

import { PROJECT_CONFIG, type ProjectConfig } from './src/core/config/project'

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

/**
 * 빌드 대상 프로젝트(project.ts)의 제목을 index.html에 넣는다.
 * 카톡 등 링크 미리보기는 스크립트를 실행하지 않으므로 HTML에 직접 있어야 보인다.
 * 설명·이미지(og:description, og:image)는 넣지 않는다 → 미리보기는 제목만 표시.
 */
const projectMetaPlugin = (config: ProjectConfig): Plugin => ({
  name: 'project-meta',
  transformIndexHtml(html) {
    const title = escapeHtml(config.title)

    const tags = [
      `<title>${title}</title>`,
      `<meta property="og:type" content="website" />`,
      `<meta property="og:title" content="${title}" />`,
    ].join('\n    ')

    return html.replace(/<title>[\s\S]*?<\/title>/, tags)
  },
})

/**
 * 빌드할 때 project.ts의 dbName·eventId·scanKey로 백엔드 배포 설정 파일을 만든다.
 * 백엔드 build.gradle이 이 파일을 WAR(WEB-INF/classes)에만 넣는다 → 로컬 bootRun에는 영향 없음.
 * eventId가 없으면 빈 값으로 써서 application.yml의 로컬 event-id를 덮는다(현장등록은 사용 중 행사로 대체).
 */
const projectConfPlugin = (config: ProjectConfig, outDir: string): Plugin => ({
  name: 'project-conf',
  apply: 'build',
  buildStart() {
    if (!/^[A-Za-z0-9_]+$/.test(config.dbName ?? '')) {
      this.error(`project.ts dbName은 영문·숫자·밑줄만 쓸 수 있습니다: "${config.dbName}"`)
    }
    const { eventId } = config
    if (eventId !== undefined && !(Number.isInteger(eventId) && eventId > 0)) {
      this.error(`project.ts eventId는 1 이상의 정수여야 합니다: ${eventId}`)
    }
    if (config.category === 'advance' && eventId === undefined) {
      this.error('사전등록(advance)은 project.ts에 eventId를 적어야 합니다.')
    }
    const scanKey = config.scanKey ?? 'phone'
    if (scanKey !== 'phone' && scanKey !== 'email') {
      this.error(`project.ts scanKey는 'phone' 또는 'email'이어야 합니다: ${scanKey}`)
    }

    const yml = [
      '# 자동 생성: landing-vue src/core/config/project.ts (직접 수정하지 마세요)',
      `# ${config.category}/${config.year}/${config.projectName}`,
      'landing:',
      `  event-id: ${eventId === undefined ? '""' : eventId}`,
      `  db-name: ${config.dbName}`,
      `  scan-key: ${scanKey}`,
      '',
    ].join('\n')

    mkdirSync(outDir, { recursive: true })
    writeFileSync(join(outDir, 'landing-project.yml'), yml, 'utf8')
  },
})

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const projectConfDir = env.VITE_PROJECT_CONF_DIR || 'D:/dev/0.src/0.arescom/Landing/src/main/project'

  return {
    // WAR 파일명에 관계없이 상대 경로 사용
    base: './',

    plugins: [
      vue(),
      vueDevTools(),
      tailwindcss(),
      projectMetaPlugin(PROJECT_CONFIG),
      projectConfPlugin(PROJECT_CONFIG, projectConfDir),
    ],

    // Spring Boot API 연동
    server: {
      proxy: {
        '/api': {
          target: 'http://localhost:8080',
          changeOrigin: true,
        },
      },
    },

    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },

    // Spring Boot 정적 리소스 경로로 빌드
    build: {
      outDir: env.VITE_BUILD_OUT_DIR || 'D:/dev/0.src/0.arescom/Landing/src/main/resources/static',
      emptyOutDir: true,
    },
  }
})
