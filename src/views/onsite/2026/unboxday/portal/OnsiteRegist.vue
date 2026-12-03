<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { isAxiosError } from 'axios'
import { portalApi } from '@/api/axios'
import titleImage from '@/assets/images/onsite/2026/unboxday/title.png'

/*
 * UNBOXING DAY 2026 현장등록
 * - 기존 LandingQR(main.jsp) 현장등록 흐름을 옮김
 * - 저장: arescom DB tb_adhrnc_manage (백엔드에서 REGIST_SE=1001, GDL_NO 2001~ 처리)
 *
 * API 계약 (portalApi = /api/portal)
 *   POST /onsite/regist  { adhrncNm, posit, dept, clsf, moblphon, email, ext1, ext2 }
 *        → { result: 'S' | 'exist' | 'F', qrCode?: base64 png, msg? }
 *   POST /onsite/qr      { adhrncNm, moblphon }   (성함 + 휴대폰 모두 맞아야 조회)
 *        → { result: 'S' | 'N' | 'F', qrCode?: base64 png, adhrncNm?, msg? }
 *
 * 컬럼 매핑: 성함 ADHRNC_NM / 소속 POSIT / 부서 DEPT / 직함 CLSF / 휴대폰 MOBLPHON(숫자만)
 *           / 이메일 EMAIL / 웨비나 참석 EXT1 / 참여 경로 EXT2 ("기타: 직접입력")
 */

type FieldKey =
  | 'adhrncNm'
  | 'posit'
  | 'dept'
  | 'clsf'
  | 'moblphon'
  | 'email'
  | 'webinar'
  | 'route'
  | 'routeEtc'
  | 'agreePrivacy'
  | 'agreeThirdParty'

const WEBINAR_OPTIONS = ['참석', '불참석'] as const
const ROUTE_OPTIONS = ['이메일', '원클릭 서비스', '한진 공식 홈페이지 및 SNS 채널', '문자', '기타'] as const

const emptyForm = () => ({
  adhrncNm: '',
  posit: '',
  dept: '',
  clsf: '',
  moblphon: '',
  email: '',
  webinar: '',
  route: '',
  routeEtc: '',
  agreePrivacy: false,
  agreeThirdParty: false,
})

const form = ref(emptyForm())

const errors = reactive<Record<FieldKey, boolean>>({
  adhrncNm: false,
  posit: false,
  dept: false,
  clsf: false,
  moblphon: false,
  email: false,
  webinar: false,
  route: false,
  routeEtc: false,
  agreePrivacy: false,
  agreeThirdParty: false,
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

const onRouteChange = () => {
  clearError('route')
  if (form.value.route !== '기타') {
    form.value.routeEtc = ''
    clearError('routeEtc')
  }
}

// 입력 검사 (화면 순서대로)
const validate = async (): Promise<boolean> => {
  resetErrors()
  const f = form.value

  if (!f.adhrncNm.trim()) return focusAndToast('adhrncNm', '성함을 입력해 주세요.').then(() => false)
  if (!f.posit.trim()) return focusAndToast('posit', '소속을 입력해 주세요.').then(() => false)
  if (!f.dept.trim()) return focusAndToast('dept', '부서명을 입력해 주세요.').then(() => false)
  if (!f.clsf.trim()) return focusAndToast('clsf', '직함을 입력해 주세요.').then(() => false)

  const digits = phoneDigits()
  if (!digits) return focusAndToast('moblphon', '휴대폰 번호를 입력해 주세요.').then(() => false)
  if (!isValidPhone(digits))
    return focusAndToast('moblphon', '휴대폰 번호를 다시 확인해 주세요.').then(() => false)

  if (!f.email.trim()) return focusAndToast('email', '이메일 주소를 입력해 주세요.').then(() => false)
  if (!isValidEmail(f.email.trim()))
    return focusAndToast('email', '이메일 주소를 다시 확인해 주세요.').then(() => false)

  if (!f.webinar)
    return focusAndToast('webinar', '웨비나 참석 여부를 선택해 주세요.').then(() => false)
  if (!f.route) return focusAndToast('route', '참여 경로를 선택해 주세요.').then(() => false)
  if (f.route === '기타' && !f.routeEtc.trim())
    return focusAndToast('routeEtc', '기타 참여 경로를 입력해 주세요.').then(() => false)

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
    moblphon: phoneDigits(),
    email: f.email.trim(),
    ext1: f.webinar,
    ext2: f.route === '기타' ? `기타: ${f.routeEtc.trim()}` : f.route,
  }

  try {
    loading.value = true
    const { data } = await portalApi.post('/onsite/regist', requestData)

    if (data?.result === 'exist') {
      // 이미 등록된 번호 → 입력한 성함·번호를 채운 등록 확인 팝업으로 바로 안내
      await openLookup('이미 등록된 휴대폰 번호입니다. [QR 확인]을 눌러 주세요.')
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

// 등록 확인 팝업 열기 (신청서에 적어 둔 성함·번호가 있으면 채워 둠)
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

// 등록 확인: 성함 + 휴대폰 번호로 QR 조회
const submitLookup = async () => {
  if (lookupLoading.value) return

  const adhrncNm = lookup.adhrncNm.trim()
  const digits = lookup.moblphon.replace(/\D/g, '')

  if (!adhrncNm) {
    lookupError.value = '성함을 입력해 주세요.'
    lookupNameInput.value?.focus()
    return
  }
  if (!isValidPhone(digits)) {
    lookupError.value = digits ? '휴대폰 번호를 다시 확인해 주세요.' : '휴대폰 번호를 입력해 주세요.'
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
      lookupError.value = '입력하신 성함과 휴대폰 번호로 등록된 내역이 없습니다.'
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
      <img class="title-image" :src="titleImage" alt="UNBOXING DAY 2026 현장등록" />

      <div class="intro">
        <p>
          등록 시 기재해 주신 개인정보는 본 행사 초청 및 운영 관리 목적으로 사용되며, 행사 종료 후
          폐기됩니다.
        </p>
        <p>행사 중 촬영된 사진 및 영상은 행사 기록 및 홍보 목적으로 활용될 수 있습니다.</p>
        <p class="intro-qr">이미 등록하셨다면 맨 아래 <b>[QR 다시 보기]</b>를 눌러 주세요.</p>
      </div>

      <form class="onsite-form" novalidate @submit.prevent="onSubmit">
        <h2 class="section-title">참가 정보 <span>Information</span></h2>

        <div class="field">
          <label for="adhrncNm" class="field-label"><em>*</em>성함</label>
          <input
            id="adhrncNm"
            :ref="setFieldRef('adhrncNm')"
            v-model="form.adhrncNm"
            class="form-input"
            :class="{ 'is-error': errors.adhrncNm }"
            autocomplete="name"
            placeholder="성함"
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
            placeholder="회사명"
            maxlength="100"
            @input="clearError('posit')"
          />
        </div>

        <div class="field">
          <label for="dept" class="field-label"><em>*</em>부서명</label>
          <input
            id="dept"
            :ref="setFieldRef('dept')"
            v-model="form.dept"
            class="form-input"
            :class="{ 'is-error': errors.dept }"
            placeholder="부서명"
            maxlength="100"
            @input="clearError('dept')"
          />
        </div>

        <div class="field">
          <label for="clsf" class="field-label"><em>*</em>직함</label>
          <input
            id="clsf"
            :ref="setFieldRef('clsf')"
            v-model="form.clsf"
            class="form-input"
            :class="{ 'is-error': errors.clsf }"
            autocomplete="organization-title"
            placeholder="직함"
            maxlength="100"
            @input="clearError('clsf')"
          />
        </div>

        <div class="field">
          <label for="moblphon" class="field-label"><em>*</em>휴대폰 번호</label>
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

        <!-- 웨비나 참석 여부 -->
        <fieldset
          :ref="setFieldRef('webinar')"
          class="field choice-group"
          :class="{ 'is-error': errors.webinar }"
        >
          <legend class="field-label"><em>*</em>12/8(화) 웨비나 참석 여부</legend>
          <div class="choice-row">
            <label v-for="opt in WEBINAR_OPTIONS" :key="opt" class="choice">
              <input
                v-model="form.webinar"
                type="radio"
                name="webinar"
                :value="opt"
                @change="clearError('webinar')"
              />
              <span>{{ opt }}</span>
            </label>
          </div>
        </fieldset>

        <!-- 참여 경로 -->
        <fieldset
          :ref="setFieldRef('route')"
          class="field choice-group"
          :class="{ 'is-error': errors.route }"
        >
          <legend class="field-label"><em>*</em>언박싱데이 참여 경로</legend>
          <div class="choice-col">
            <label v-for="opt in ROUTE_OPTIONS" :key="opt" class="choice">
              <input
                v-model="form.route"
                type="radio"
                name="route"
                :value="opt"
                @change="onRouteChange"
              />
              <span>{{ opt }}</span>
            </label>
          </div>
          <input
            v-if="form.route === '기타'"
            :ref="setFieldRef('routeEtc')"
            v-model="form.routeEtc"
            class="form-input etc-input"
            :class="{ 'is-error': errors.routeEtc }"
            placeholder="참여 경로를 입력해 주세요"
            maxlength="80"
            @input="clearError('routeEtc')"
          />
        </fieldset>

        <h2 class="section-title">개인정보 동의 <span>Privacy</span></h2>

        <!-- 개인정보 수집·이용 동의 -->
        <div class="consent">
          <h3 class="consent-title">개인정보 수집·이용 동의 <em>(필수)</em></h3>
          <div class="consent-box">
            주식회사 한진은 「2026 UNBOXING DAY」 참가 신청 및 행사운영, 마케팅·홍보를 위해 아래와
            같이 개인정보를 수집·이용합니다.
            <dl>
              <dt>수집 항목</dt>
              <dd>이름, 회사명, 부서, 직함, 휴대전화번호, 이메일</dd>
              <dt>수집·이용 목적</dt>
              <dd>
                행사 참가 신청 접수, 참석자 확인, 행사 운영 및 안내, 한진의 상품·서비스 홍보 및
                상담·영업 안내
              </dd>
              <dt>보유·이용 기간</dt>
              <dd>수집일부터 행사 종료 후 6개월까지</dd>
              <dt>동의 거부 권리 및 거부 시 불이익</dt>
              <dd>
                귀하는 개인정보 수집·이용에 대한 동의를 거부할 수 있습니다. 다만, 본 행사는 위
                개인정보 수집·이용에 동의한 고객을 대상으로 진행되므로, 동의하지 않을 경우 행사 참가
                신청이 제한됩니다.
              </dd>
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

        <!-- 개인정보 제3자 제공 동의 -->
        <div class="consent">
          <h3 class="consent-title">개인정보 제3자 제공 동의 <em>(필수)</em></h3>
          <div class="consent-box">
            「2026 UNBOXING DAY」는 한진과 파트너사가 함께 진행하는 행사로, 파트너사의 잠재고객
            발굴 및 상품·서비스 홍보를 위한 개인정보 제공에 동의한 고객을 대상으로 참가 신청을
            받습니다. 부스 방문 여부와 관계없이 모든 참석자의 아래 정보가 다음 파트너사 전체에
            제공되며, 행사 종료 후에도 아래 보유·이용 기간 동안 상담·영업 및 홍보 연락에 활용될 수
            있습니다.
            <dl>
              <dt>제공받는 자</dt>
              <dd>
                한진 2026 UNBOXING DAY 파트너사(Airwallex, 틱톡샵, CGV, 디노스튜디오, 세일즈포스)
              </dd>
              <dt>제공받는 자의 이용 목적</dt>
              <dd>
                행사 관련 상담 및 후속 안내, 잠재고객 발굴, 각 파트너사의 상품·서비스 홍보 및
                상담·영업 안내
              </dd>
              <dt>제공 항목</dt>
              <dd>이름, 회사명, 부서, 직함, 휴대전화번호, 이메일</dd>
              <dt>제공받는 자의 보유·이용 기간</dt>
              <dd>제공일부터 행사 종료 후 6개월까지</dd>
              <dt>동의 거부 권리 및 거부 시 불이익</dt>
              <dd>
                귀하는 개인정보 제3자 제공에 대한 동의를 거부할 수 있습니다. 다만, 본 행사는 위
                개인정보 제공에 동의한 고객을 대상으로 진행되므로, 동의하지 않을 경우 행사 참가
                신청이 제한됩니다.
              </dd>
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
          <p class="lookup-desc">등록하신 성함과 휴대폰 번호를 입력해 주세요.</p>

          <label for="lookupNm" class="lookup-label">성함</label>
          <input
            id="lookupNm"
            ref="lookupNameInput"
            v-model="lookup.adhrncNm"
            class="form-input"
            autocomplete="name"
            placeholder="성함"
            maxlength="50"
            @input="lookupError = ''"
          />

          <label for="lookupPhone" class="lookup-label">휴대폰 번호</label>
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
  --navy: #13204f;
  --blue: #2f55a4;
  --blue-dark: #24427f;
  --mint: #7fe3f0;
  --text: #111827;
  --muted: #6b7280;
  --line: #dfe3ea;
  --danger: #d93838;

  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  justify-content: center;
  background: linear-gradient(180deg, #2c4f9c 0%, #1f3a78 100%);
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
  background: #f3f6fc;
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
  color: #9aa6c0;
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
  box-shadow: 0 0 0 3px rgba(47, 85, 164, 0.15);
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
  background: #eef3fc;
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
  border: 2px solid #c9d6ef;
  border-radius: 10px;
  background: #f1f5fd;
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
  outline: 3px solid rgba(47, 85, 164, 0.35);
  outline-offset: 2px;
}

.agree-box.is-error {
  border-color: var(--danger);
  background: #fff2f2;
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
