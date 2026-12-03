import { fileURLToPath, URL } from 'node:url'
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

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  return {
    // WAR 파일명에 관계없이 상대 경로 사용
    base: './',

    plugins: [vue(), vueDevTools(), tailwindcss(), projectMetaPlugin(PROJECT_CONFIG)],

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
