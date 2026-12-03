import type { RouteRecordRaw } from 'vue-router'

// Portal
import OnsiteRegist from './portal/OnsiteRegist.vue'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'OnsiteRegist',
    component: OnsiteRegist,
  },
  {
    // 잘못된 주소로 들어오면 등록 화면으로
    path: '/:pathMatch(.*)*',
    redirect: '/',
  },
]

export default routes
