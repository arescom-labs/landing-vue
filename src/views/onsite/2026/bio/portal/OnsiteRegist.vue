<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { isAxiosError } from 'axios'
import { portalApi } from '@/api/axios'
import titleImage from '@/assets/images/onsite/2026/bio/title.png'

/*
 * 2026 바이오헬스 미래인재 AWARDS & FORUM 현장등록
 * - unboxday 현장등록 화면을 템플릿으로 사용
 * - 저장: project.ts dbName DB의 tb_adhrnc_manage, 행사는 사용 중(USE_AT='Y') 행사
 *
 * API 계약 (portalApi = /api/portal)
 *   POST /onsite/regist  { adhrncNm, posit, dept, clsf, moblphon, email, ext1 }
 *        → { result: 'S' | 'exist' | 'F', qrCode?: base64 png, msg? }
 *   POST /onsite/qr      { adhrncNm, moblphon }   (성명 + 휴대폰 모두 맞아야 조회)
 *        → { result: 'S' | 'N' | 'F', qrCode?: base64 png, adhrncNm?, msg? }
 *
 * 컬럼 매핑: 성명 ADHRNC_NM / 소속 POSIT / 세부 소속 DEPT / 직위 CLSF / 이메일 EMAIL
 *           / 휴대전화 MOBLPHON(숫자만) / 성과교류회 참석 EXT1 ('참석' | '불참', 선택)
 */

type FieldKey =
  'adhrncNm' | 'posit' | 'dept' | 'clsf' | 'email' | 'moblphon' | 'agreePrivacy' | 'agreeThirdParty'

const emptyForm = () => ({
  adhrncNm: '',
  posit: '',
  dept: '',
  clsf: '',
  email: '',
  moblphon: '',
  attend: false, // 바이오헬스 인재양성 성과교류회 참석 (선택)
  agreePrivacy: false,
  agreeThirdParty: false,
})

const form = ref(emptyForm())

const errors = reactive<Record<FieldKey, boolean>>({
  adhrncNm: false,
  posit: false,
  dept: false,
  clsf: false,
  email: false,
  moblphon: false,
  agreePrivacy: false,
  agreeThirdParty: false,
})

// 전체 동의: 두 동의를 한 번에 체크·해제
const agreeAll = computed({
  get: () => form.value.agreePrivacy && form.value.agreeThirdParty,
  set: (value: boolean) => {
    form.value.agreePrivacy = value
    form.value.agreeThirdParty = value
    if (value) {
      errors.agreePrivacy = false
      errors.agreeThirdParty = false
    }
  },
})

// 오류 시 이동할 위치 (입력칸 또는 묶음 영역)
const fieldRefs: Partial<Record<FieldKey, HTMLElement | null>> = {}
const setFieldRef = (key: FieldKey) => (el: unknown) => {
  fieldRefs[key] = (el as HTMLElement | null) ?? null
}

const loading = ref(false)

// QR 팝업
const qrVisible = ref(false)
const qrImage = ref('')
const qrName = ref('')
const qrCloseButton = ref<HTMLButtonElement | null>(null)

// 등록 확인 팝업 (QR 다시 보기)
const lookupVisible = ref(false)
const lookup = reactive({ adhrncNm: '', moblphon: '' })
const lookupError = ref('')
const lookupLoading = ref(false)
const lookupNameInput = ref<HTMLInputElement | null>(null)
const lookupPhoneInput = ref<HTMLInputElement | null>(null)

// Toast
const toastMessage = ref('')
const toastType = ref<'success' | 'error'>('error')
const toastVisible = ref(false)
let toastTimer: ReturnType<typeof setTimeout> | undefined

const showToast = (message: string, type: 'success' | 'error' = 'error') => {
  toastMessage.value = message
  toastType.value = type
  toastVisible.value = true

  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toastVisible.value = false
  }, 2600)
}

// 해당 항목으로 이동 후 안내
const focusAndToast = async (key: FieldKey, message: string) => {
  errors[key] = true
  const el = fieldRefs[key]

  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const focusTarget =
      el instanceof HTMLInputElement ? el : el.querySelector<HTMLInputElement>('input')
    focusTarget?.focus({ preventScroll: true })
    await new Promise((resolve) => window.setTimeout(resolve, 500))
  }

  showToast(message)
}

const clearError = (key: FieldKey) => {
  errors[key] = false
}

const resetErrors = () => {
  ;(Object.keys(errors) as FieldKey[]).forEach((key) => {
    errors[key] = false
  })
}

// 휴대폰 번호 자동 하이픈
const formatPhone = (raw: string) => {
  let value = raw.replace(/\D/g, '').slice(0, 11)

  if (value.length > 7) {
    value =
      value.length === 11
        ? value.replace(/^(\d{3})(\d{4})(\d{4})$/, '$1-$2-$3')
        : value.replace(/^(\d{3})(\d{3,4})(\d{0,4})$/, '$1-$2-$3')
  } else if (value.length > 3) {
    value = value.slice(0, 3) + '-' + value.slice(3)
  }

  return value
}

const onPhoneInput = (event: Event) => {
  const target = event.target as HTMLInputElement
  const value = formatPhone(target.value)
  form.value.moblphon = value
  target.value = value
  clearError('moblphon')
}

const onLookupPhoneInput = (event: Event) => {
  const target = event.target as HTMLInputElement
  const value = formatPhone(target.value)
  lookup.moblphon = value
  target.value = value
  lookupError.value = ''
}

const phoneDigits = () => form.value.moblphon.replace(/\D/g, '')
const isValidPhone = (digits: string) => /^01[016789]\d{7,8}$/.test(digits)
const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)

// 입력 검사 (화면 순서대로)
const validate = async (): Promise<boolean> => {
  resetErrors()
  const f = form.value

  if (!f.adhrncNm.trim())
    return focusAndToast('adhrncNm', '성명을 입력해 주세요.').then(() => false)
  if (!f.posit.trim()) return focusAndToast('posit', '소속을 입력해 주세요.').then(() => false)
  if (!f.dept.trim()) return focusAndToast('dept', '세부 소속을 입력해 주세요.').then(() => false)
  if (!f.clsf.trim()) return focusAndToast('clsf', '직위를 입력해 주세요.').then(() => false)

  if (!f.email.trim())
    return focusAndToast('email', '이메일 주소를 입력해 주세요.').then(() => false)
  if (!isValidEmail(f.email.trim()))
    return focusAndToast('email', '이메일 주소를 다시 확인해 주세요.').then(() => false)

  const digits = phoneDigits()
  if (!digits) return focusAndToast('moblphon', '휴대전화 번호를 입력해 주세요.').then(() => false)
  if (!isValidPhone(digits))
    return focusAndToast('moblphon', '휴대전화 번호를 다시 확인해 주세요.').then(() => false)

  if (!f.agreePrivacy)
    return focusAndToast('agreePrivacy', '개인정보 수집·이용에 동의해 주세요.').then(() => false)
  if (!f.agreeThirdParty)
    return focusAndToast('agreeThirdParty', '개인정보 제3자 제공에 동의해 주세요.').then(
      () => false,
    )

  return true
}

const openQr = async (base64: string, name = '') => {
  qrImage.value = `data:image/png;base64,${base64}`
  qrName.value = name
  qrVisible.value = true
  await nextTick()
  qrCloseButton.value?.focus()
}

const closeQr = () => {
  qrVisible.value = false
}

const errorMessage = (error: unknown, fallback: string) => {
  if (isAxiosError(error)) {
    const data = error.response?.data as { message?: unknown; msg?: unknown } | undefined
    if (typeof data?.message === 'string') return data.message
    if (typeof data?.msg === 'string') return data.msg
    if (!error.response) return '서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.'
  }
  return fallback
}

// 현장 등록
const onSubmit = async () => {
  if (loading.value) return
  if (!(await validate())) return

  const f = form.value
  const requestData = {
    adhrncNm: f.adhrncNm.trim(),
    posit: f.posit.trim(),
    dept: f.dept.trim(),
    clsf: f.clsf.trim(),
    email: f.email.trim(),
    moblphon: phoneDigits(),
    ext1: f.attend ? '참석' : '불참', // 성과교류회 참석 (선택)
  }

  try {
    loading.value = true
    const { data } = await portalApi.post('/onsite/regist', requestData)

    if (data?.result === 'exist') {
      // 이미 등록된 번호 → 입력한 성명·번호를 채운 등록 확인 팝업으로 바로 안내
      await openLookup('이미 등록된 휴대전화 번호입니다. [QR 확인]을 눌러 주세요.')
      return
    }

    if (data?.result !== 'S' || !data?.qrCode) {
      showToast(typeof data?.msg === 'string' ? data.msg : '현장 등록에 실패했습니다.')
      return
    }

    const name = requestData.adhrncNm
    form.value = emptyForm()
    resetErrors()
    showToast('현장 등록이 완료되었습니다.', 'success')
    await openQr(data.qrCode, name)
  } catch (error: unknown) {
    showToast(errorMessage(error, '현장 등록 중 오류가 발생했습니다.'))
  } finally {
    loading.value = false
  }
}

// 등록 확인 팝업 열기 (신청서에 적어 둔 성명·번호가 있으면 채워 둠)
const openLookup = async (message = '') => {
  lookup.adhrncNm = form.value.adhrncNm.trim()
  lookup.moblphon = form.value.moblphon
  lookupError.value = message
  lookupVisible.value = true
  await nextTick()
  if (!lookup.adhrncNm) lookupNameInput.value?.focus()
  else if (!lookup.moblphon) lookupPhoneInput.value?.focus()
}

const closeLookup = () => {
  lookupVisible.value = false
  lookup.adhrncNm = ''
  lookup.moblphon = ''
  lookupError.value = ''
}

// 등록 확인: 성명 + 휴대폰 번호로 QR 조회
const submitLookup = async () => {
  if (lookupLoading.value) return

  const adhrncNm = lookup.adhrncNm.trim()
  const digits = lookup.moblphon.replace(/\D/g, '')

  if (!adhrncNm) {
    lookupError.value = '성명을 입력해 주세요.'
    lookupNameInput.value?.focus()
    return
  }
  if (!isValidPhone(digits)) {
    lookupError.value = digits
      ? '휴대전화 번호를 다시 확인해 주세요.'
      : '휴대전화 번호를 입력해 주세요.'
    lookupPhoneInput.value?.focus()
    return
  }

  try {
    lookupLoading.value = true
    const { data } = await portalApi.post('/onsite/qr', { adhrncNm, moblphon: digits })

    if (data?.result === 'S' && data?.qrCode) {
      closeLookup()
      await openQr(data.qrCode, typeof data.adhrncNm === 'string' ? data.adhrncNm : adhrncNm)
    } else if (data?.result === 'N') {
      lookupError.value = '입력하신 성명과 휴대전화 번호로 등록된 내역이 없습니다.'
    } else {
      lookupError.value =
        typeof data?.msg === 'string' ? data.msg : 'QR 조회 중 오류가 발생했습니다.'
    }
  } catch (error: unknown) {
    lookupError.value = errorMessage(error, 'QR 조회 중 오류가 발생했습니다.')
  } finally {
    lookupLoading.value = false
  }
}

const onKeydown = (event: KeyboardEvent) => {
  if (event.key !== 'Escape') return
  if (qrVisible.value) closeQr()
  else if (lookupVisible.value) closeLookup()
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  if (toastTimer) clearTimeout(toastTimer)
})
</script>

<template>
  <main class="onsite-wrap">
    <section class="onsite-page">
      <!-- 타이틀 -->
      <img
        class="title-image"
        :src="titleImage"
        alt="2026 바이오헬스 미래인재 AWARDS & FORUM 현장등록"
      />

      <div class="intro">
        <p>
          등록 시 기재해 주신 개인정보는 행사 현장 등록 및 운영 목적으로 사용되며, 행사 종료 후
          1년이 지나면 파기됩니다.
        </p>
        <p class="intro-qr">이미 등록하셨다면 맨 아래 <b>[QR 다시 보기]</b>를 눌러 주세요.</p>
      </div>

      <form class="onsite-form" novalidate @submit.prevent="onSubmit">
        <h2 class="section-title">참가 정보 <span>Information</span></h2>

        <div class="field">
          <label for="adhrncNm" class="field-label"><em>*</em>성명</label>
          <input
            id="adhrncNm"
            :ref="setFieldRef('adhrncNm')"
            v-model="form.adhrncNm"
            class="form-input"
            :class="{ 'is-error': errors.adhrncNm }"
            autocomplete="name"
            placeholder="성명"
            maxlength="50"
            @input="clearError('adhrncNm')"
          />
        </div>

        <div class="field">
          <label for="posit" class="field-label"><em>*</em>소속</label>
          <input
            id="posit"
            :ref="setFieldRef('posit')"
            v-model="form.posit"
            class="form-input"
            :class="{ 'is-error': errors.posit }"
            autocomplete="organization"
            placeholder="기관·회사·학교명"
            maxlength="100"
            @input="clearError('posit')"
          />
        </div>

        <div class="field">
          <label for="dept" class="field-label"><em>*</em>세부 소속</label>
          <input
            id="dept"
            :ref="setFieldRef('dept')"
            v-model="form.dept"
            class="form-input"
            :class="{ 'is-error': errors.dept }"
            placeholder="부서·학과 등"
            maxlength="100"
            @input="clearError('dept')"
          />
        </div>

        <div class="field">
          <label for="clsf" class="field-label"><em>*</em>직위</label>
          <input
            id="clsf"
            :ref="setFieldRef('clsf')"
            v-model="form.clsf"
            class="form-input"
            :class="{ 'is-error': errors.clsf }"
            autocomplete="organization-title"
            placeholder="직위"
            maxlength="100"
            @input="clearError('clsf')"
          />
        </div>

        <div class="field">
          <label for="email" class="field-label"><em>*</em>이메일</label>
          <input
            id="email"
            :ref="setFieldRef('email')"
            v-model="form.email"
            class="form-input"
            :class="{ 'is-error': errors.email }"
            type="email"
            inputmode="email"
            autocomplete="email"
            placeholder="example@company.com"
            maxlength="100"
            @input="clearError('email')"
          />
        </div>

        <div class="field">
          <label for="moblphon" class="field-label"><em>*</em>휴대전화 번호</label>
          <input
            id="moblphon"
            :ref="setFieldRef('moblphon')"
            :value="form.moblphon"
            class="form-input"
            :class="{ 'is-error': errors.moblphon }"
            type="tel"
            inputmode="numeric"
            autocomplete="tel"
            placeholder="숫자만 입력 (010-0000-0000)"
            maxlength="13"
            @input="onPhoneInput"
          />
        </div>

        <!-- 성과교류회 참석 (선택) -->
        <label class="agree-box attend-box">
          <input v-model="form.attend" type="checkbox" />
          <span class="check-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          </span>
          <span>바이오헬스 인재양성 성과교류회에 참석합니다.</span>
        </label>

        <h2 class="section-title">개인정보 동의 <span>Privacy</span></h2>

        <!-- 개인정보 수집·이용 동의 (hwp 1~3, 5항) -->
        <div class="consent">
          <h3 class="consent-title">개인정보 수집·이용 동의 <em>(필수)</em></h3>
          <div class="consent-box">
            「2026 바이오헬스 미래인재 AWARDS &amp; FORUM」 참가 신청 및 행사 운영, 마케팅·홍보를
            위해 아래와 같이 개인정보를 수집·이용합니다.
            <dl>
              <dt>수집 항목</dt>
              <dd>성명, 소속, 세부 소속, 직위, 이메일, 휴대전화 번호, 성과교류회 참석 여부</dd>
              <dt>수집·이용 목적</dt>
              <dd>
                행사 현장 등록 및 본인 확인, 행사 안내(메일·문자) 발송, 식음 수요 파악, 행사 결과
                보고
              </dd>
              <dt>보유·이용 기간</dt>
              <dd>행사 종료 후 1년 (목적 달성 후 지체 없이 파기)</dd>
              <dt>동의 거부 권리</dt>
              <dd>동의를 거부할 수 있으나, 거부 시 현장 등록이 제한됩니다.</dd>
            </dl>
          </div>
          <label
            :ref="setFieldRef('agreePrivacy')"
            class="agree-box"
            :class="{ 'is-error': errors.agreePrivacy }"
          >
            <input
              v-model="form.agreePrivacy"
              type="checkbox"
              @change="clearError('agreePrivacy')"
            />
            <span class="check-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </span>
            <span>개인정보 수집·이용에 동의합니다.</span>
          </label>
        </div>

        <!-- 개인정보 제3자 제공 동의 (hwp 4항) -->
        <div class="consent">
          <h3 class="consent-title">개인정보 제3자 제공 동의 <em>(필수)</em></h3>
          <div class="consent-box">
            <dl class="no-top">
              <dt>제공받는 자</dt>
              <dd>
                보건복지부, 한국보건산업진흥원, 대한민국의학한림원(대한민국 의사과학자 어워드
                참석자에 한함)
              </dd>
              <dt>제공 항목</dt>
              <dd>위 수집 항목</dd>
              <dt>제공 목적</dt>
              <dd>행사 운영 및 결과 보고</dd>
              <dt>보유 기간</dt>
              <dd>위와 같음 (행사 종료 후 1년)</dd>
              <dt>동의 거부 권리</dt>
              <dd>동의를 거부할 수 있으나, 거부 시 현장 등록이 제한됩니다.</dd>
            </dl>
          </div>
          <label
            :ref="setFieldRef('agreeThirdParty')"
            class="agree-box"
            :class="{ 'is-error': errors.agreeThirdParty }"
          >
            <input
              v-model="form.agreeThirdParty"
              type="checkbox"
              @change="clearError('agreeThirdParty')"
            />
            <span class="check-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </span>
            <span>개인정보 제3자 제공에 동의합니다.</span>
          </label>
        </div>

        <!-- 전체 동의 -->
        <label class="agree-box agree-all">
          <input v-model="agreeAll" type="checkbox" />
          <span class="check-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          </span>
          <span>위 내용에 모두 동의합니다.</span>
        </label>

        <div class="actions">
          <button type="button" class="btn btn-qr" :disabled="loading" @click="openLookup()">
            QR 다시 보기
          </button>
          <button type="submit" class="btn btn-submit" :disabled="loading">
            {{ loading ? '처리 중...' : '현장 등록하기' }}
          </button>
        </div>
      </form>
    </section>

    <!-- 등록 확인 팝업 (QR 다시 보기) -->
    <Transition name="fade">
      <div
        v-if="lookupVisible"
        class="qr-overlay"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lookup-title"
        @click.self="closeLookup"
      >
        <form class="qr-card lookup-card" novalidate @submit.prevent="submitLookup">
          <h2 id="lookup-title" class="qr-title">등록 확인</h2>
          <p class="lookup-desc">등록하신 성명과 휴대전화 번호를 입력해 주세요.</p>

          <label for="lookupNm" class="lookup-label">성명</label>
          <input
            id="lookupNm"
            ref="lookupNameInput"
            v-model="lookup.adhrncNm"
            class="form-input"
            autocomplete="name"
            placeholder="성명"
            maxlength="50"
            @input="lookupError = ''"
          />

          <label for="lookupPhone" class="lookup-label">휴대전화 번호</label>
          <input
            id="lookupPhone"
            ref="lookupPhoneInput"
            :value="lookup.moblphon"
            class="form-input"
            type="tel"
            inputmode="numeric"
            autocomplete="tel"
            placeholder="숫자만 입력"
            maxlength="13"
            @input="onLookupPhoneInput"
          />

          <p v-if="lookupError" class="lookup-error" role="alert">{{ lookupError }}</p>

          <div class="lookup-actions">
            <button type="button" class="btn btn-qr" @click="closeLookup">닫기</button>
            <button type="submit" class="btn btn-submit" :disabled="lookupLoading">
              {{ lookupLoading ? '확인 중...' : 'QR 확인' }}
            </button>
          </div>
        </form>
      </div>
    </Transition>

    <!-- QR 팝업 -->
    <Transition name="fade">
      <div
        v-if="qrVisible"
        class="qr-overlay"
        role="dialog"
        aria-modal="true"
        aria-labelledby="qr-title"
        @click.self="closeQr"
      >
        <div class="qr-card">
          <h2 id="qr-title" class="qr-title">
            <template v-if="qrName">{{ qrName }} 님의 </template>입장 QR
          </h2>
          <img class="qr-image" :src="qrImage" alt="입장 QR 코드" />
          <p class="qr-guide">등록데스크에서 이 화면을 보여 주세요.</p>
          <p class="qr-sub">화면을 캡처해 두시면 편리합니다.</p>
          <button ref="qrCloseButton" type="button" class="btn btn-close" @click="closeQr">
            닫기
          </button>
        </div>
      </div>
    </Transition>

    <!-- Toast -->
    <Transition name="toast-slide">
      <div
        v-if="toastVisible"
        class="toast-message"
        :class="`toast-${toastType}`"
        role="alert"
        aria-live="assertive"
      >
        <span class="toast-icon">{{ toastType === 'error' ? '!' : '✓' }}</span>
        <span class="toast-text">{{ toastMessage }}</span>
      </div>
    </Transition>
  </main>
</template>

<style scoped>
.onsite-wrap {
  --navy: #101b4d;
  --blue: #b08a3e;
  --blue-dark: #86672a;
  --mint: #7fe3f0;
  --text: #111827;
  --muted: #6b7280;
  --line: #dfe3ea;
  --danger: #d93838;

  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  justify-content: center;
  background: linear-gradient(180deg, #1b2a6b 0%, #0b1438 100%);
  color: var(--text);
  font-family: 'Pretendard', system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
}

.onsite-page {
  width: 100%;
  max-width: 640px;
  background: #fff;
  box-shadow: 0 0 40px rgba(0, 0, 0, 0.25);
}

.title-image {
  display: block;
  width: 100%;
  height: auto;
}

.intro {
  margin: 0;
  padding: 18px 20px;
  background: #f8f5ee;
  border-bottom: 1px solid var(--line);
  color: #4b5563;
  font-size: 13px;
  line-height: 1.6;
  word-break: keep-all;
}

.intro p {
  margin: 0;
}

.intro p + p {
  margin-top: 4px;
}

.intro .intro-qr {
  margin-top: 10px;
  color: var(--blue-dark);
}

.onsite-form {
  padding: 8px 20px 32px;
}

.section-title {
  margin: 28px 0 14px;
  padding-bottom: 10px;
  border-bottom: 2px solid var(--blue);
  color: var(--blue-dark);
  font-size: 19px;
  font-weight: 800;
}

.section-title span {
  margin-left: 8px;
  color: #c9b48a;
  font-size: 14px;
  font-weight: 600;
}

.field {
  margin: 0 0 18px;
  padding: 0;
  border: 0;
  min-width: 0;
}

.field-label {
  display: block;
  margin-bottom: 8px;
  padding: 0;
  font-size: 15px;
  font-weight: 700;
}

.field-label em {
  margin-right: 4px;
  color: var(--danger);
  font-style: normal;
}

.form-input {
  width: 100%;
  height: 50px;
  padding: 0 14px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: #f6f7f9;
  color: var(--text);
  font-family: inherit;
  font-size: 16px;
  outline: none;
  transition:
    border-color 0.15s,
    background 0.15s;
}

.form-input::placeholder {
  color: #a3acb9;
}

.form-input:focus {
  border-color: var(--blue);
  background: #fff;
  box-shadow: 0 0 0 3px rgba(176, 138, 62, 0.15);
}

.form-input.is-error {
  border-color: var(--danger);
  background: #fff5f5;
}

/* 동의 */
.consent + .consent {
  margin-top: 20px;
}

.consent-title {
  margin: 0 0 8px;
  font-size: 15px;
  font-weight: 700;
}

.consent-title em {
  color: var(--danger);
  font-size: 13px;
  font-style: normal;
}

.consent-box {
  max-height: 180px;
  overflow-y: auto;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: #f6f7f9;
  color: #4b5563;
  font-size: 13px;
  line-height: 1.65;
  word-break: keep-all;
}

.consent-box dl {
  margin: 10px 0 0;
}

.consent-box dt {
  margin-top: 8px;
  color: var(--text);
  font-weight: 700;
}

.consent-box dd {
  margin: 2px 0 0;
}

.agree-box {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 10px;
  min-height: 52px;
  padding: 0 16px;
  border: 2px solid #e6d6b3;
  border-radius: 10px;
  background: #faf6ee;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}

.agree-box input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.check-icon {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: 2px solid #8d9bb0;
  border-radius: 6px;
  background: #fff;
}

.check-icon svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: #fff;
  stroke-width: 3.6;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0;
}

.agree-box input:checked + .check-icon {
  border-color: var(--blue);
  background: var(--blue);
}

.agree-box input:checked + .check-icon svg {
  opacity: 1;
}

.agree-box input:focus-visible + .check-icon {
  outline: 3px solid rgba(176, 138, 62, 0.35);
  outline-offset: 2px;
}

.agree-box.is-error {
  border-color: var(--danger);
  background: #fff2f2;
}

/* 성과교류회 참석 (선택) */
.attend-box {
  margin: 4px 0 0;
  border-color: var(--line);
  background: #fff;
  font-weight: 600;
}

.attend-box:has(input:checked) {
  border-color: var(--blue);
  background: #f8f2e6;
  font-weight: 700;
}

/* 전체 동의 */
.agree-all {
  margin-top: 20px;
  border-color: var(--blue);
  background: #f8f2e6;
}

.consent-box dl.no-top {
  margin-top: 0;
}

.consent-box dl.no-top dt:first-child {
  margin-top: 0;
}
/* 버튼 */
.actions {
  display: grid;
  grid-template-columns: 1fr 2fr;
  gap: 10px;
  margin-top: 28px;
}

.btn {
  height: 56px;
  border: 0;
  border-radius: 28px;
  font-family: inherit;
  font-size: 17px;
  font-weight: 800;
  cursor: pointer;
  transition:
    filter 0.2s,
    transform 0.1s;
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn:not(:disabled):active {
  transform: scale(0.985);
}

.btn:not(:disabled):hover {
  filter: brightness(1.05);
}

.btn-qr {
  border: 2px solid var(--blue);
  background: #fff;
  color: var(--blue);
}

.btn-submit {
  background: var(--navy);
  color: #fff;
}

/* QR 팝업 */
.qr-overlay {
  position: fixed;
  inset: 0;
  z-index: 9000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(10, 18, 40, 0.7);
}

.qr-card {
  width: 100%;
  max-width: 340px;
  padding: 26px 22px 22px;
  border-radius: 16px;
  background: #fff;
  text-align: center;
}

.qr-title {
  margin: 0 0 16px;
  color: var(--navy);
  font-size: 19px;
  font-weight: 800;
  word-break: keep-all;
}

.qr-image {
  display: block;
  width: 240px;
  max-width: 70vw;
  height: auto;
  margin: 0 auto;
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: #fff;
  image-rendering: pixelated;
}

.qr-guide {
  margin: 16px 0 4px;
  font-size: 15px;
  font-weight: 700;
}

.qr-sub {
  margin: 0 0 18px;
  color: var(--muted);
  font-size: 13px;
}

/* 등록 확인 팝업 */
.lookup-card {
  text-align: left;
}

.lookup-card .qr-title {
  margin-bottom: 6px;
  text-align: center;
}

.lookup-desc {
  margin: 0 0 16px;
  color: var(--muted);
  font-size: 13px;
  text-align: center;
  word-break: keep-all;
}

.lookup-label {
  display: block;
  margin: 12px 0 6px;
  font-size: 14px;
  font-weight: 700;
}

.lookup-error {
  margin: 12px 0 0;
  color: var(--danger);
  font-size: 13px;
  font-weight: 600;
  word-break: keep-all;
}

.lookup-actions {
  display: grid;
  grid-template-columns: 1fr 2fr;
  gap: 8px;
  margin-top: 20px;
}

.lookup-actions .btn {
  height: 50px;
  font-size: 16px;
}

.btn-close {
  width: 100%;
  background: var(--navy);
  color: #fff;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

/* Toast */
.toast-message {
  position: fixed;
  z-index: 9999;
  left: 50%;
  bottom: max(32px, env(safe-area-inset-bottom));
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 12px;
  width: max-content;
  max-width: calc(100vw - 32px);
  padding: 15px 22px;
  border-radius: 12px;
  background: var(--navy);
  color: #fff;
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.22);
  font-size: 15px;
  font-weight: 600;
  word-break: keep-all;
}

.toast-icon {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 23px;
  height: 23px;
  border-radius: 50%;
  color: #fff;
  font-size: 14px;
  font-weight: 800;
}

.toast-error .toast-icon {
  background: #e05252;
}

.toast-success .toast-icon {
  background: #269b70;
}

.toast-text {
  line-height: 1.5;
}

.toast-slide-enter-active,
.toast-slide-leave-active {
  transition:
    opacity 0.3s ease,
    transform 0.3s ease;
}

.toast-slide-enter-from,
.toast-slide-leave-to {
  opacity: 0;
  transform: translate(-50%, 30px);
}
</style>
