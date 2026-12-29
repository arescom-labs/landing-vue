<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { isAxiosError } from 'axios'
import { portalApi } from '@/api/axios'
import titleImage from '@/assets/images/onsite/2026/lha/title.webp'

/*
 * LHALALA PRISM 2026 WELCOME GALA : EVE RECEPTION 현장등록
 * - 입력 3개(성함·국적·이메일, 모두 필수) + 개인정보 수집·이용 동의(필수)
 * - 휴대폰을 받지 않으므로 project.ts scanKey: 'email' → 이메일이 QR 내용·중복 확인·QR 다시 보기 기준
 * - 저장: project.ts dbName DB의 tb_adhrnc_manage, 행사는 사용 중(USE_AT='Y') 행사
 *
 * API 계약 (portalApi = /api/portal)
 *   POST /onsite/regist  { adhrncNm, posit, email }   (posit = 국적 입력값)
 *        → { result: 'S' | 'exist' | 'F', qrCode?: base64 png, msg? }
 *   POST /onsite/qr      { adhrncNm, email }   (성함 + 이메일 모두 맞아야 조회)
 *        → { result: 'S' | 'N' | 'F', qrCode?: base64 png, adhrncNm?, msg? }
 *
 * 컬럼 매핑: 성함 ADHRNC_NM / 국적 POSIT(소속 컬럼) / 이메일 EMAIL(= BRCD_DATA, QR 내용)
 */

type FieldKey = 'adhrncNm' | 'natn' | 'email' | 'agreePrivacy'

const emptyForm = () => ({
  adhrncNm: '',
  natn: '',
  email: '',
  agreePrivacy: false,
})

const form = ref(emptyForm())

const errors = reactive<Record<FieldKey, boolean>>({
  adhrncNm: false,
  natn: false,
  email: false,
  agreePrivacy: false,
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
const lookup = reactive({ adhrncNm: '', email: '' })
const lookupError = ref('')
const lookupLoading = ref(false)
const lookupNameInput = ref<HTMLInputElement | null>(null)
const lookupEmailInput = ref<HTMLInputElement | null>(null)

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

const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)

// 안내 문구 (영문 / 국문 두 줄 — 토스트·팝업 오류는 white-space: pre-line)
const MSG = {
  name: 'Please enter your full name.\n성함을 입력해 주세요.',
  natn: 'Please enter your nationality.\n국적을 입력해 주세요.',
  email: 'Please enter your email address.\n이메일 주소를 입력해 주세요.',
  emailInvalid: 'Please check your email address.\n이메일 주소를 다시 확인해 주세요.',
  agree:
    'Please agree to the collection and use of your personal information.\n개인정보 수집·이용에 동의해 주세요.',
  exist:
    'This email is already registered. Please tap [View QR].\n이미 등록된 이메일입니다. [QR 확인]을 눌러 주세요.',
  done: 'Registration complete.\n현장 등록이 완료되었습니다.',
  failed: 'Registration failed.\n현장 등록에 실패했습니다.',
  error: 'An error occurred during registration.\n현장 등록 중 오류가 발생했습니다.',
  notFound:
    'No registration found for this name and email.\n입력하신 성함과 이메일로 등록된 내역이 없습니다.',
  qrError: 'An error occurred while retrieving your QR code.\nQR 조회 중 오류가 발생했습니다.',
  network:
    'Unable to connect to the server. Please try again later.\n서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.',
} as const

// 입력 검사 (화면 순서대로)
const validate = async (): Promise<boolean> => {
  resetErrors()
  const f = form.value

  if (!f.adhrncNm.trim()) return focusAndToast('adhrncNm', MSG.name).then(() => false)
  if (!f.natn.trim()) return focusAndToast('natn', MSG.natn).then(() => false)

  if (!f.email.trim()) return focusAndToast('email', MSG.email).then(() => false)
  if (!isValidEmail(f.email.trim()))
    return focusAndToast('email', MSG.emailInvalid).then(() => false)

  if (!f.agreePrivacy) return focusAndToast('agreePrivacy', MSG.agree).then(() => false)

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
    if (!error.response) return MSG.network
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
    posit: f.natn.trim(), // 국적 → 소속(POSIT) 컬럼에 저장
    email: f.email.trim(),
  }

  try {
    loading.value = true
    const { data } = await portalApi.post('/onsite/regist', requestData)

    if (data?.result === 'exist') {
      // 이미 등록된 이메일 → 입력한 성함·이메일을 채운 등록 확인 팝업으로 바로 안내
      await openLookup(MSG.exist)
      return
    }

    if (data?.result !== 'S' || !data?.qrCode) {
      showToast(typeof data?.msg === 'string' ? data.msg : MSG.failed)
      return
    }

    const name = requestData.adhrncNm
    form.value = emptyForm()
    resetErrors()
    showToast(MSG.done, 'success')
    await openQr(data.qrCode, name)
  } catch (error: unknown) {
    showToast(errorMessage(error, MSG.error))
  } finally {
    loading.value = false
  }
}

// 등록 확인 팝업 열기 (신청서에 적어 둔 성함·이메일이 있으면 채워 둠)
const openLookup = async (message = '') => {
  lookup.adhrncNm = form.value.adhrncNm.trim()
  lookup.email = form.value.email.trim()
  lookupError.value = message
  lookupVisible.value = true
  await nextTick()
  if (!lookup.adhrncNm) lookupNameInput.value?.focus()
  else if (!lookup.email) lookupEmailInput.value?.focus()
}

const closeLookup = () => {
  lookupVisible.value = false
  lookup.adhrncNm = ''
  lookup.email = ''
  lookupError.value = ''
}

// 등록 확인: 성함 + 이메일로 QR 조회
const submitLookup = async () => {
  if (lookupLoading.value) return

  const adhrncNm = lookup.adhrncNm.trim()
  const email = lookup.email.trim()

  if (!adhrncNm) {
    lookupError.value = MSG.name
    lookupNameInput.value?.focus()
    return
  }
  if (!isValidEmail(email)) {
    lookupError.value = email ? MSG.emailInvalid : MSG.email
    lookupEmailInput.value?.focus()
    return
  }

  try {
    lookupLoading.value = true
    const { data } = await portalApi.post('/onsite/qr', { adhrncNm, email })

    if (data?.result === 'S' && data?.qrCode) {
      closeLookup()
      await openQr(data.qrCode, typeof data.adhrncNm === 'string' ? data.adhrncNm : adhrncNm)
    } else if (data?.result === 'N') {
      lookupError.value = MSG.notFound
    } else {
      lookupError.value = typeof data?.msg === 'string' ? data.msg : MSG.qrError
    }
  } catch (error: unknown) {
    lookupError.value = errorMessage(error, MSG.qrError)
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
        alt="LHALALA PRISM 2026 WELCOME GALA : EVE RECEPTION 현장등록"
      />

      <div class="intro">
        <h2 class="intro-title">Photography Notice</h2>
        <p lang="en">
          Photos and videos will be taken during the event and may be used on the official channels
          of H2MEDI and LHALALA. If you prefer not to be photographed or filmed, please let our
          staff know at check-in.
        </p>
        <p>
          행사 중 사진 및 영상 촬영이 진행되며, 촬영된 사진과 영상은 H2MEDI 및 LHALALA의 공식 채널에
          활용될 수 있습니다. 촬영을 원하지 않으시는 경우, 체크인 시 운영 스태프에게 말씀해 주시기
          바랍니다.
        </p>

        <p lang="en" class="intro-gap">
          The personal information provided during registration will be used solely for event
          invitation and administration purposes and will be securely deleted after the event.
        </p>
        <p>
          등록 시 기재해 주신 개인정보는 본 행사 초청 및 운영 관리 목적으로 사용되며, 행사 종료 후
          폐기됩니다.
        </p>

        <p lang="en" class="intro-qr">
          If you have already registered, please click <b>[View QR Code Again]</b> at the bottom of
          the page.
        </p>
        <p class="intro-qr-ko">이미 등록하셨다면 맨 아래 <b>[QR 다시 보기]</b>를 눌러 주세요.</p>
      </div>

      <form class="onsite-form" novalidate @submit.prevent="onSubmit">
        <h2 class="section-title">Information <span>참가 정보</span></h2>

        <div class="field">
          <label for="adhrncNm" class="field-label"><em>*</em>Full Name <span>성함</span></label>
          <input
            id="adhrncNm"
            :ref="setFieldRef('adhrncNm')"
            v-model="form.adhrncNm"
            class="form-input"
            :class="{ 'is-error': errors.adhrncNm }"
            autocomplete="name"
            placeholder="Full Name"
            maxlength="50"
            @input="clearError('adhrncNm')"
          />
        </div>

        <div class="field">
          <label for="natn" class="field-label"><em>*</em>Nationality <span>국적</span></label>
          <input
            id="natn"
            :ref="setFieldRef('natn')"
            v-model="form.natn"
            class="form-input"
            :class="{ 'is-error': errors.natn }"
            autocomplete="country-name"
            placeholder="e.g. Korea"
            maxlength="100"
            @input="clearError('natn')"
          />
        </div>

        <div class="field">
          <label for="email" class="field-label">
            <em>*</em>Email Address <span>이메일</span>
          </label>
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

        <h2 class="section-title">Privacy <span>개인정보 동의</span></h2>

        <!-- 개인정보 수집·이용 동의 (영문 → 국문) -->
        <div class="consent">
          <h3 class="consent-title">
            Consent to Collection and Use <em>(Required)</em>
            <span>개인정보 수집·이용 동의 (필수)</span>
          </h3>
          <div class="consent-box">
            <div lang="en">
              H2MEDI collects and uses personal information as described below for registration and
              operation of the “LHALALA PRISM 2026 WELCOME GALA : EVE RECEPTION,” as well as for
              marketing and promotional purposes.
              <dl>
                <dt>Personal Information Collected</dt>
                <dd>Full name, nationality, and email address.</dd>
                <dt>Purpose of Collection and Use</dt>
                <dd>
                  Processing event registrations, verifying attendees, managing event operations,
                  providing event-related information, promoting H2MEDI’s products and services, and
                  providing consultation and sales-related information.
                </dd>
                <dt>Retention and Use Period</dt>
                <dd>From the date of collection until the conclusion of the event.</dd>
                <dt>Right to Refuse Consent and Consequences of Refusal</dt>
                <dd>
                  You have the right to refuse consent to the collection and use of your personal
                  information. However, as this event is intended for individuals who consent to the
                  collection and use of personal information as described above, refusal to provide
                  consent will restrict your ability to register for the event.
                </dd>
              </dl>
            </div>

            <div class="consent-ko">
              H2MEDI는 「LHALALA PRISM 2026 WELCOME GALA : EVE RECEPTION」 참가 신청 및 행사 운영,
              마케팅·홍보를 위해 아래와 같이 개인정보를 수집·이용합니다.
              <dl>
                <dt>수집 항목</dt>
                <dd>이름, 국적, 이메일</dd>
                <dt>수집·이용 목적</dt>
                <dd>
                  행사 참가 신청 접수, 참석자 확인, 행사 운영 및 안내, H2MEDI의 상품·서비스 홍보 및
                  상담·영업 안내
                </dd>
                <dt>보유·이용 기간</dt>
                <dd>수집일부터 행사 종료일까지</dd>
                <dt>동의 거부 권리 및 거부 시 불이익</dt>
                <dd>
                  귀하는 개인정보 수집·이용에 대한 동의를 거부할 수 있습니다. 다만, 본 행사는 위
                  개인정보 수집·이용에 동의한 고객을 대상으로 진행되므로, 동의하지 않을 경우 행사
                  참가 신청이 제한됩니다.
                </dd>
              </dl>
            </div>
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
            <span class="agree-text">
              I agree to the collection and use of my personal information.
              <span>개인정보 수집·이용에 동의합니다.</span>
            </span>
          </label>
        </div>

        <div class="actions">
          <button type="button" class="btn btn-qr" :disabled="loading" @click="openLookup()">
            <span class="btn-en">View QR Code Again</span>
            <span class="btn-ko">QR 다시 보기</span>
          </button>
          <button type="submit" class="btn btn-submit" :disabled="loading">
            <template v-if="loading">
              <span class="btn-en">Processing...</span>
              <span class="btn-ko">처리 중...</span>
            </template>
            <template v-else>
              <span class="btn-en">Register</span>
              <span class="btn-ko">등록하기</span>
            </template>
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
          <h2 id="lookup-title" class="qr-title">Check Registration <span>등록 확인</span></h2>
          <p class="lookup-desc">
            Please enter the full name and email address you registered with.<br />
            등록하신 성함과 이메일을 입력해 주세요.
          </p>

          <label for="lookupNm" class="lookup-label">Full Name <span>성함</span></label>
          <input
            id="lookupNm"
            ref="lookupNameInput"
            v-model="lookup.adhrncNm"
            class="form-input"
            autocomplete="name"
            placeholder="Full Name"
            maxlength="50"
            @input="lookupError = ''"
          />

          <label for="lookupEmail" class="lookup-label">Email Address <span>이메일</span></label>
          <input
            id="lookupEmail"
            ref="lookupEmailInput"
            v-model="lookup.email"
            class="form-input"
            type="email"
            inputmode="email"
            autocomplete="email"
            placeholder="example@company.com"
            maxlength="100"
            @input="lookupError = ''"
          />

          <p v-if="lookupError" class="lookup-error" role="alert">{{ lookupError }}</p>

          <div class="lookup-actions">
            <button type="button" class="btn btn-qr" @click="closeLookup">
              <span class="btn-en">Close</span>
              <span class="btn-ko">닫기</span>
            </button>
            <button type="submit" class="btn btn-submit" :disabled="lookupLoading">
              <template v-if="lookupLoading">
                <span class="btn-en">Checking...</span>
                <span class="btn-ko">확인 중...</span>
              </template>
              <template v-else>
                <span class="btn-en">View QR</span>
                <span class="btn-ko">QR 확인</span>
              </template>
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
            <template v-if="qrName">{{ qrName }}'s </template>Entry QR
            <span
              ><template v-if="qrName">{{ qrName }} 님의 </template>입장 QR</span
            >
          </h2>
          <img class="qr-image" :src="qrImage" alt="Entry QR code 입장 QR 코드" />
          <p class="qr-guide">
            Please show this screen at the registration desk.
            <span>등록데스크에서 이 화면을 보여 주세요.</span>
          </p>
          <p class="qr-sub">
            Taking a screenshot is recommended.<br />
            화면을 캡처해 두시면 편리합니다.
          </p>
          <button ref="qrCloseButton" type="button" class="btn btn-close" @click="closeQr">
            <span class="btn-en">Close</span>
            <span class="btn-ko">닫기</span>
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
  --navy: #a92a17;
  --blue: #e4432c;
  --blue-dark: #c0361f;
  --mint: #ffd9cf;
  --text: #111827;
  --muted: #6b7280;
  --line: #dfe3ea;
  --danger: #d93838;

  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  justify-content: center;
  background: linear-gradient(180deg, #e4432c 0%, #b8321d 100%);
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
  background: #fdf2ef;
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

.intro-title {
  margin: 0 0 6px;
  color: var(--blue-dark);
  font-size: 14px;
  font-weight: 800;
}

.intro .intro-gap,
.intro .intro-qr {
  margin-top: 12px;
}

.intro .intro-qr,
.intro .intro-qr-ko {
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
  color: #e9a596;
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

/* 영문 라벨 옆 한글 */
.field-label span,
.lookup-label span {
  margin-left: 6px;
  color: var(--muted);
  font-size: 13px;
  font-weight: 600;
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
  box-shadow: 0 0 0 3px rgba(228, 67, 44, 0.15);
}

.form-input.is-error {
  border-color: var(--danger);
  background: #fff5f5;
}

/* 라디오 묶음 */
.choice-group {
  padding: 2px 0;
  border-radius: 10px;
}

.choice-group.is-error .choice {
  border-color: var(--danger);
}

.choice-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.choice-col {
  display: grid;
  gap: 8px;
}

.choice {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  padding: 0 14px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: #fff;
  font-size: 15px;
  cursor: pointer;
  transition:
    border-color 0.15s,
    background 0.15s;
}

.choice input {
  width: 18px;
  height: 18px;
  margin: 0;
  accent-color: var(--blue);
  flex-shrink: 0;
}

.choice:has(input:checked) {
  border-color: var(--blue);
  background: #fdeee9;
  font-weight: 700;
}

.etc-input {
  margin-top: 8px;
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

.consent-title span {
  display: block;
  margin-top: 2px;
  color: var(--muted);
  font-size: 13px;
  font-weight: 600;
}

.consent-ko {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px dashed var(--line);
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
  border: 2px solid #f3c3b8;
  border-radius: 10px;
  background: #fdf1ed;
  padding: 10px 16px;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}

.agree-text {
  line-height: 1.4;
  word-break: keep-all;
}

.agree-text span {
  display: block;
  margin-top: 2px;
  color: var(--muted);
  font-size: 13px;
  font-weight: 600;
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
  outline: 3px solid rgba(228, 67, 44, 0.35);
  outline-offset: 2px;
}

.agree-box.is-error {
  border-color: var(--danger);
  background: #fff2f2;
}

/* 버튼 */
.actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-top: 28px;
}

.btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  min-height: 60px;
  padding: 6px 12px;
  line-height: 1.2;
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
  background: rgba(40, 14, 8, 0.7);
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

.qr-title span,
.qr-guide span {
  display: block;
  margin-top: 2px;
  color: var(--muted);
  font-size: 14px;
  font-weight: 600;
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
  white-space: pre-line;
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
  min-height: 54px;
  font-size: 16px;
}

/* 버튼 영문(위) + 국문(아래) */
.actions .btn {
  font-size: 15px;
}

.btn-en {
  white-space: nowrap;
}

.btn-ko {
  font-size: 13px;
  font-weight: 600;
  opacity: 0.85;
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
  white-space: pre-line;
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
