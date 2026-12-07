<script setup lang="ts">
import closedImage from '@/assets/images/advance/2026/cj2027/closed.webp'

/*
 * 사전등록 마감 화면 (2026-12-08 00:00 이후 신청·완료 화면 대신 표시)
 * 전환 시각·판단은 ../closing.ts
 */
</script>

<template>
  <main class="closed-wrap">
    <img
      class="closed-image"
      :src="closedImage"
      alt="MEET & GROW 2027 사전 등록 마감되었습니다. 귀한 시간 내주심에 감사합니다."
    />
  </main>
</template>

<style scoped>
.closed-wrap {
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #000;
}

.closed-image {
  display: block;
  width: 100%;
  max-width: 640px;
  height: auto;
}
</style>
