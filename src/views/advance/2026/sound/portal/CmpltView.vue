<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'

import './sound.css'

import icDone from '@/assets/images/advance/2026/sound/ic-done.svg'

const router = useRouter()

/* 확인: 메인으로 */
const goMain = () => {
  router.replace('/')
}

onMounted(() => {
  window.scrollTo(0, 0)
})
</script>

<template>
  <div class="snd">
    <div class="app">
      <section class="done">
        <div class="circle"><img :src="icDone" alt="" /></div>
        <h2>참가 신청이 완료되었습니다</h2>
        <p>행사 2~3일 전, 카카오톡으로<br />모바일 입장권을 보내드립니다.</p>
        <button type="button" class="btn" @click="goMain">확인</button>
      </section>
    </div>
  </div>
</template>
