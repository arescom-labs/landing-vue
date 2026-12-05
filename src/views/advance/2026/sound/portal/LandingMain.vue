<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'

import './sound.css'

import heroArt from '@/assets/images/advance/2026/sound/hero-art.jpg'
import logoMini from '@/assets/images/advance/2026/sound/logo-mini.svg'
import lockup from '@/assets/images/advance/2026/sound/lockup.svg'

import kisti from '@/assets/images/advance/2026/sound/logo/kisti.png'
import krx from '@/assets/images/advance/2026/sound/logo/krx.png'
import sbva from '@/assets/images/advance/2026/sound/logo/sbva.png'
import mobydick from '@/assets/images/advance/2026/sound/logo/mobydick.png'
import bluepoint from '@/assets/images/advance/2026/sound/logo/bluepoint.png'
import futureplay from '@/assets/images/advance/2026/sound/logo/futureplay.png'
import tap from '@/assets/images/advance/2026/sound/logo/tap.png'
import vntg from '@/assets/images/advance/2026/sound/logo/vntg.png'
import bern from '@/assets/images/advance/2026/sound/logo/bern.png'
import pksha from '@/assets/images/advance/2026/sound/logo/pksha.png'
import garrison from '@/assets/images/advance/2026/sound/logo/garrison.png'
import start2 from '@/assets/images/advance/2026/sound/logo/start2.png'
import aju from '@/assets/images/advance/2026/sound/logo/aju.png'
import hanwha from '@/assets/images/advance/2026/sound/logo/hanwha.png'
import dsc from '@/assets/images/advance/2026/sound/logo/dsc.png'
import jb from '@/assets/images/advance/2026/sound/logo/jb.png'
import bnk from '@/assets/images/advance/2026/sound/logo/bnk.png'

type Logo = { src: string; alt: string }
type MeetUp = { num: string; title: string; ko?: boolean; desc: string; wide?: boolean; logos: Logo[] }

const router = useRouter()

const meetUps: MeetUp[] = [
  {
    num: '01',
    title: 'Tech 1:1 Meet-up',
    desc: '기술 지원사업·기술 협력 등 1:1 상담',
    logos: [
      { src: kisti, alt: 'KISTI' },
      { src: krx, alt: 'KRX' },
      { src: sbva, alt: 'SBVA' },
    ],
  },
  {
    num: '02',
    title: '소그룹 네트워킹',
    ko: true,
    desc: '그룹별 테이블에서 투자자와 투자 유치·<br>사업 확장 논의',
    logos: [
      { src: mobydick, alt: 'mobydick ventures' },
      { src: bluepoint, alt: 'bluepoint' },
      { src: futureplay, alt: 'futureplay' },
      { src: tap, alt: 'TAP Angel Partners' },
      { src: vntg, alt: 'vntg ventures' },
    ],
  },
  {
    num: '03',
    title: 'Global 1:1 Meet-up',
    desc: '해외 특화 투자자와 현지 시장 진출 등<br>1:1 상담',
    wide: true,
    logos: [
      { src: bern, alt: '베른글로벌' },
      { src: pksha, alt: 'PKSHA Algorithm Fund' },
      { src: garrison, alt: 'The Garrison' },
      { src: start2, alt: 'Start2' },
    ],
  },
  {
    num: '04',
    title: '자율 네트워킹',
    ko: true,
    desc: '매 타임별 50명 내외의 유수 투자자,<br>지원기관등이 참여',
    logos: [
      { src: aju, alt: 'AJU IB Investment' },
      { src: hanwha, alt: '한화투자증권' },
      { src: dsc, alt: 'DSC Investment' },
      { src: jb, alt: 'JB인베스트먼트' },
      { src: bnk, alt: 'BNK벤처투자' },
    ],
  },
]

/* 프로그램 위치로 부드럽게 이동 */
const scrollToProgram = () => {
  document.getElementById('program')?.scrollIntoView({ behavior: 'smooth' })
}

/* 참가 신청 화면으로 */
const goApply = () => {
  router.push('/apply')
}

onMounted(() => {
  window.scrollTo(0, 0)
})
</script>

<template>
  <div class="snd">
    <div class="app">
      <main>
        <!-- HERO -->
        <section class="hero">
          <img class="art" :src="heroArt" alt="" />
          <img class="mini" :src="logoMini" alt="SOUND+2026" />
          <div class="badge">Start-up NEST 10th Anniversary</div>
          <h1><img class="lockup" :src="lockup" alt="SOUND+2026 THE NEXT PLAYER" /></h1>
          <div class="info">
            <p class="date">2026. 12. 8.(화) – 9.(수)</p>
            <p class="venue">NEST 광진</p>
            <p class="invite">신용보증기금이<br />다음 10년의 주인공을 초대합니다.</p>
          </div>
          <div class="cta2">
            <button type="button" class="btn ghost" @click="scrollToProgram">프로그램 보기</button>
          </div>
        </section>

        <!-- BENEFIT -->
        <section class="sec">
          <p class="eyebrow">BENEFIT</p>
          <h2 class="h2">오는 순간부터 시작되는 혜택</h2>
          <div class="cards">
            <div class="card">
              <div class="head"><span class="num">01</span><span class="ttl">STAMP TOUR</span></div>
              <p class="desc">행사장 곳곳의 스탬프를 모두 모으면<br />기념품 증정</p>
              <p class="note">(선착순 한정)</p>
            </div>
            <div class="card">
              <div class="head"><span class="num">02</span><span class="ttl">LUCKY DRAW</span></div>
              <p class="desc">12. 8.(화) · 12. 9.(수) 매일 마지막 순서에<br />경품 추첨</p>
              <p class="note">(현장 참가자 대상)</p>
            </div>
          </div>
        </section>

        <!-- PROGRAM -->
        <section id="program" class="sec alt">
          <p class="eyebrow">PROGRAM</p>
          <h2 class="h2">프로그램</h2>
          <div class="day"><span class="pill">DAY 1</span><b>12. 8.(화)</b></div>
          <div class="cards">
            <div class="card prog">
              <span class="t">10:30</span>
              <div>
                <p class="n">Tech Alliance</p>
                <p class="d">기술 지원사업·투자 동향부터<br />라이브 데모까지</p>
              </div>
            </div>
            <div class="card prog">
              <span class="t">14:00</span>
              <div>
                <p class="n">NEST Networking</p>
                <p class="d">NEST 10주년 기념식 · 투자자<br />리버스 피칭</p>
              </div>
            </div>
          </div>
          <div class="day"><span class="pill">DAY 2</span><b>12. 9.(수)</b></div>
          <div class="cards">
            <div class="card prog">
              <span class="t">10:30</span>
              <div>
                <p class="n">Global Expedition</p>
                <p class="d">글로벌 연사와 해외 투자자를<br />만나는 시간</p>
              </div>
            </div>
            <div class="card prog">
              <span class="t">14:00</span>
              <div>
                <p class="n">U-CONNECT FINAL</p>
                <p class="d">월별 우승 7개사,<br />왕중왕을 가리는 결선</p>
              </div>
            </div>
          </div>
          <div class="always">
            <p class="k">상시 운영</p>
            <p class="v">전시부스 · 상담부스 · 투자자 네트워킹</p>
          </div>
        </section>

        <!-- GUEST -->
        <section class="sec">
          <p class="eyebrow">GUEST</p>
          <h2 class="h2">SOUND+를 채울 목소리</h2>
          <div class="cards">
            <div class="card guest">
              <p class="role">초청 강연</p>
              <p class="name">이근상 대표</p>
              <p class="org">KS'IDEA</p>
            </div>
            <div class="card guest">
              <p class="role">글로벌 강연</p>
              <p class="name en">Jeremy Lai</p>
              <p class="org">Plug and Play Tech Center</p>
            </div>
            <div class="card guest">
              <p class="role">선배기업 멘토링</p>
              <p class="name">강귀선 대표</p>
              <p class="org">(주)위밋모빌리티</p>
            </div>
            <div class="card guest">
              <p class="role">기술 지원사업 및 투자 동향 설명회</p>
              <p class="name en">KISTI, KRX, SBVA</p>
            </div>
            <div class="card guest">
              <p class="role">Tech Live Demo</p>
              <p class="name">(주)스튜디오메타케이 / (주)이플로우</p>
            </div>
            <div class="card guest">
              <p class="role">해외 진출 선배기업 멘토링</p>
              <p class="name">이관형 대표</p>
              <p class="org">(주)누코드</p>
              <p class="name">장용석 CFO</p>
              <p class="org">(주)매니패스트</p>
            </div>
          </div>
        </section>

        <!-- MEET-UP -->
        <section class="sec alt">
          <p class="eyebrow">MEET-UP</p>
          <h2 class="h2">Meet-up</h2>
          <div class="cards">
            <div v-for="item in meetUps" :key="item.num" class="card meet">
              <div class="head">
                <span class="num">{{ item.num }}</span>
                <span class="ttl" :class="{ ko: item.ko }">{{ item.title }}</span>
              </div>
              <p class="desc" v-html="item.desc"></p>
              <div class="logos" :class="{ w4: item.wide }">
                <span v-for="logo in item.logos" :key="logo.alt"><img :src="logo.src" :alt="logo.alt" /></span>
              </div>
            </div>
          </div>
        </section>

        <!-- CLOSING -->
        <section class="closing">
          <img class="cl-logo" :src="lockup" alt="SOUND+2026 THE NEXT PLAYER" />
          <p class="cl-date">2026. 12. 8.(화) – 9.(수)</p>
          <p class="cl-venue">NEST 광진</p>
        </section>

        <footer class="foot">
          <p><span>주최</span><b>신용보증기금</b></p>
          <p>
            <span>문의</span><a href="mailto:yohan.do@koreabridging.com">yohan.do@koreabridging.com</a>
          </p>
        </footer>
      </main>

      <!-- 하단 고정 신청 버튼 -->
      <div class="dock">
        <button type="button" class="btn" @click="goApply">참가 신청하기</button>
      </div>
    </div>
  </div>
</template>
