<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { isAxiosError } from 'axios'
import { portalApi } from '@/api/axios'

import './sound.css'

import icClose from '@/assets/images/advance/2026/sound/ic-close.svg'
import icCheck from '@/assets/images/advance/2026/sound/ic-check.svg'

type FieldKey = 'name' | 'org' | 'title' | 'tel' | 'email'

const router = useRouter()

const TYPES = ['스타트업', '투자사', '기관', '기타'] as const
const SESSIONS = ['12.8 오전', '12.8 오후', '12.9 오전', '12.9 오후'] as const

const form = reactive({
  name: '',
  org: '',
  title: '',
  tel: '',
  email: '',
  type: '',
  sessions: [] as string[],
  agree: false,
})

/* 화면 구성은 원본 HTML, 동작(입력 확인·토스트·완료 이동)은 cj2027 사전등록 방식 */

/* 빨간 테두리는 입력칸에만 */
const errors = reactive<Record<FieldKey, boolean>>({
  name: false,
  org: false,
  title: false,
  tel: false,
  email: false,
})

const loading = ref(false)

const toastMessage = ref('')
const toastVisible = ref(false)
const toastType = ref('')
let toastTimer: ReturnType<typeof setTimeout> | undefined

const fieldRefs: Record<string, HTMLElement | null> = {}
const setRef = (key: string) => (el: unknown) => {
  fieldRefs[key] = el as HTMLElement | null
}

const isValidPhone = computed(() => /^01[016789]\d{7,8}$/.test(form.tel.replace(/\D/g, '')))
const isValidEmail = computed(() => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim()))

/* 토스트 (cj2027과 같음: 2.4초 뒤 사라짐) */
const showToast = (message: string, type = '') => {
  toastMessage.value = message
  toastType.value = type
  toastVisible.value = true

  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toastVisible.value = false
  }, 2400)
}

/* 휴대폰 자동 하이픈 (cj2027과 같음) */
const onTelInput = () => {
  let digits = form.tel.replace(/\D/g, '').slice(0, 11)

  if (digits.length > 7) {
    digits =
      digits.length === 11
        ? digits.replace(/^(\d{3})(\d{4})(\d{4})$/, '$1-$2-$3')
        : digits.replace(/^(\d{3})(\d{3,4})(\d{0,4})$/, '$1-$2-$3')
  } else if (digits.length > 3) {
    digits = digits.slice(0, 3) + '-' + digits.slice(3)
  }

  form.tel = digits
}

/* 입력하면 해당 칸 오류 해제 */
const clearError = (key: FieldKey) => {
  errors[key] = false
}

/* 닫기: 메인으로 (앞 화면이 메인이면 뒤로 가기) */
const goMain = () => {
  if (window.history.state?.back) {
    router.back()
  } else {
    router.replace('/')
  }
}

/* 입력 확인: 모든 입력칸 오류 표시 후 첫 오류만 토스트 (cj2027 방식) */
const validate = (): { message: string; target: string } | null => {
  errors.name = !form.name.trim()
  errors.org = !form.org.trim()
  errors.title = !form.title.trim()
  errors.tel = !isValidPhone.value
  errors.email = !isValidEmail.value

  if (errors.name) return { message: '성명을 입력해 주세요.', target: 'name' }
  if (errors.org) return { message: '소속을 입력해 주세요.', target: 'org' }
  if (errors.title) return { message: '직함을 입력해 주세요.', target: 'title' }
  if (errors.tel) return { message: '휴대전화 번호를 확인해 주세요.', target: 'tel' }
  if (errors.email) return { message: '이메일 주소를 확인해 주세요.', target: 'email' }
  if (!form.type) return { message: '참가 유형을 선택해 주세요.', target: 'types' }
  if (form.sessions.length === 0) return { message: '참가 희망 세션을 선택해 주세요.', target: 'sess' }
  if (!form.agree) return { message: '개인정보 수집 및 이용에 동의해 주세요.', target: 'agree' }

  return null
}

const resetForm = () => {
  Object.assign(form, { name: '', org: '', title: '', tel: '', email: '', type: '', sessions: [], agree: false })
}

/* 신청 */
const onSubmit = async () => {
  if (loading.value) return

  const error = validate()
  if (error) {
    showToast(error.message)
    // 신청서가 길어 오류 칸이 화면 밖일 수 있으므로 그 위치로 이동
    await nextTick()
    fieldRefs[error.target]?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    return
  }

  // 세션은 화면 순서대로 저장
  const sessions = SESSIONS.filter((s) => form.sessions.includes(s))

  const requestData = {
    adhrncNm: form.name.trim(),
    moblphon: form.tel.replace(/\D/g, ''),
    email: form.email.trim(),
    custNm01: form.org.trim(), // 소속
    custNm02: form.title.trim(), // 직함
    custNm03: form.type, // 참가 유형
    custNm04: sessions.join(', '), // 참가 희망 세션
  }

  try {
    loading.value = true
    await portalApi.post('/adhrnc/regist', requestData)
    resetForm()
    showToast('참가 신청이 완료되었습니다.', 'success')
    await router.push('/complete')
  } catch (error: unknown) {
    const responseMessage = isAxiosError(error) ? error.response?.data?.message : undefined
    showToast(typeof responseMessage === 'string' && responseMessage ? responseMessage : '참가 신청 중 오류가 발생했습니다.')
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  window.scrollTo(0, 0)
})

onBeforeUnmount(() => {
  if (toastTimer) clearTimeout(toastTimer)
})
</script>

<template>
  <div class="snd">
    <div class="app">
      <section class="form">
        <form novalidate @submit.prevent="onSubmit">
          <div class="fhead">
            <p class="eyebrow">APPLICATION</p>
            <h2 class="h2">참가 신청</h2>
            <button type="button" class="close" aria-label="닫기" @click="goMain">
              <img :src="icClose" alt="" />
            </button>
          </div>

          <div class="fld">
            <label class="lab" for="f-name">성명</label>
            <input
              id="f-name"
              :ref="setRef('name')"
              v-model="form.name"
              class="inp"
              :class="{ err: errors.name }"
              placeholder="이름을 입력해 주세요"
              autocomplete="name"
              @input="clearError('name')"
            />
          </div>
          <div class="fld">
            <label class="lab" for="f-org">소속</label>
            <input
              id="f-org"
              :ref="setRef('org')"
              v-model="form.org"
              class="inp"
              :class="{ err: errors.org }"
              placeholder="회사 또는 기관명"
              autocomplete="organization"
              @input="clearError('org')"
            />
          </div>
          <div class="fld">
            <label class="lab" for="f-title">직함</label>
            <input
              id="f-title"
              :ref="setRef('title')"
              v-model="form.title"
              class="inp"
              :class="{ err: errors.title }"
              placeholder="직함을 입력해 주세요"
              autocomplete="organization-title"
              @input="clearError('title')"
            />
          </div>
          <div class="fld">
            <label class="lab" for="f-tel">휴대전화</label>
            <input
              id="f-tel"
              :ref="setRef('tel')"
              v-model="form.tel"
              class="inp"
              :class="{ err: errors.tel }"
              type="tel"
              inputmode="numeric"
              placeholder="010-0000-0000"
              autocomplete="tel"
              maxlength="13"
              @input="onTelInput(); clearError('tel')"
            />
          </div>
          <div class="fld">
            <label class="lab" for="f-mail">이메일</label>
            <input
              id="f-mail"
              :ref="setRef('email')"
              v-model="form.email"
              class="inp"
              :class="{ err: errors.email }"
              type="email"
              placeholder="example@email.com"
              autocomplete="email"
              @input="clearError('email')"
            />
          </div>

          <div class="fld">
            <span class="lab">참가 유형</span>
            <div :ref="setRef('types')" class="types">
              <label v-for="t in TYPES" :key="t" class="opt">
                <input v-model="form.type" type="radio" name="type" :value="t" />{{ t }}
              </label>
            </div>
          </div>

          <div class="fld">
            <span class="lab">참가 희망 세션<small>(복수 선택)</small></span>
            <div :ref="setRef('sess')" class="sess">
              <label v-for="s in SESSIONS" :key="s" class="opt">
                <input v-model="form.sessions" type="checkbox" name="session" :value="s" /><i
                  class="box"
                  ><img :src="icCheck" alt="" /></i
                >{{ s }}
              </label>
            </div>
          </div>

          <div class="priv">
            <h3>[개인정보 수집 및 이용 동의서]</h3>
            <p class="body">
              신용보증기금(이하 "기금")과 행사 운영기관은 귀하로부터 귀하의 〔이름, 소속, 직함, 휴대폰번호,
              이메일, 참여 희망 일자 등〕(이하 "개인정보")를 수집하며, 이 정보는 기금이 주최하는 「SOUND+
              2026」의 참가자 식별, 사전 등록 및 행사 안내, 현장 등록과 명찰 제작 등 행사 운영 활동의 수행을
              위하여 수집 및 이용합니다. 수집한 개인정보는 행사 종료 후 3개월까지 보유하며, 기간이 지나면
              파기합니다. 귀하는 위와 같은 개인정보의 수집 및 이용을 거부할 수 있습니다. 다만 동 개인정보의
              수집 및 이용에 동의하지 않으실 경우 본 행사 참석에 어려움이 발생할 수 있음을 알려 드립니다.
            </p>
            <hr />
            <label :ref="setRef('agree')" class="agree">
              <input id="f-agree" v-model="form.agree" type="checkbox" name="agree" /><i
                class="box"
                ><img :src="icCheck" alt="" /></i
              ><span>상기 '개인정보 수집 및 이용'에 관한 사항에<br />동의합니다.</span>
            </label>
          </div>

          <button type="submit" class="btn" :disabled="loading">
            {{ loading ? '신청 중...' : '신청하기' }}
          </button>
        </form>
      </section>
    </div>

    <!-- 토스트 (cj2027과 같은 방식) -->
    <Teleport to="body">
      <div
        class="snd-toast"
        :class="{ show: toastVisible, success: toastType === 'success' }"
        role="status"
        aria-live="polite"
      >
        {{ toastMessage }}
      </div>
    </Teleport>
  </div>
</template>
