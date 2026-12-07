import type { RouteRecordRaw } from 'vue-router'

import { isRegistClosed } from './closing'

// Portal
import RegistAgree from './portal/RegistAgree.vue'
import CmpltView from './portal/CmpltView.vue'
import ClosedView from './portal/ClosedView.vue'

// Admin
import AdminAuth from './admin/AdminAuth.vue'
import AdminMain from './admin/AdminMain.vue'

// 마감 시각(closing.ts CLOSE_AT)이 지나면 마감 이미지 화면으로
const redirectIfClosed = async () => ((await isRegistClosed()) ? { name: 'ClosedView' } : true)

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'RegistAgree',
    component: RegistAgree,
    beforeEnter: redirectIfClosed,
  },
  {
    path: '/complete',
    name: 'CmpltView',
    component: CmpltView,
    beforeEnter: redirectIfClosed,
  },
  {
    path: '/closed',
    name: 'ClosedView',
    component: ClosedView,
  },
  {
    path: '/admin',
    name: 'AdminAuth',
    component: AdminAuth,
  },
  {
    path: '/admin/main',
    name: 'AdminMain',
    component: AdminMain,
    meta: {
      requiresAuth: true,
    },
  },
]

export default routes
