<script setup lang="ts">
import { shuffleItemsList } from '~~/server/services/leitner/leitner.service'

const route = useRoute()
const router = useRouter()
const toast = useToast()

const deckIdParam = computed(() => route.params.deckId as string)
const isGlobalStudy = computed(() => deckIdParam.value === 'all')

const selectedSessionLimit = ref('all')
const studyLimitOptions = [
  { label: 'همه کارت‌ها (نامحدود)', value: 'all' },
  { label: '۱۰ کارت', value: '10' },
  { label: '۲۰ کارت', value: '20' },
  { label: '۵۰ کارت', value: '50' }
]

const selectedStudyOrder = ref<'in_order' | 'random' | 'reverse'>('in_order')
const studyOrderOptions = [
  { label: 'به ترتیب (از ابتدا به انتها)', value: 'in_order' },
  { label: 'تصادفی (رندوم)', value: 'random' },
  { label: 'از آخر به اول (معکوس)', value: 'reverse' }
]

const apiEndpoint = computed(() => {
  const baseParam = isGlobalStudy.value ? '/api/study/session' : `/api/study/session?deckId=${deckIdParam.value}`
  const separator = baseParam.includes('?') ? '&' : '?'
  return `${baseParam}${separator}limit=${selectedSessionLimit.value}&order=${selectedStudyOrder.value}`
})

const { data: sessionData, refresh: refreshSession, pending: isLoadingSession } = await useFetch(apiEndpoint)

const cardsQueue = ref<any[]>([])
const currentCardIndex = ref(0)
const isAnswerRevealed = ref(false)
const isSessionFinished = ref(false)

// Session metrics
const sessionStartTime = ref(Date.now())
const correctAnswersCount = ref(0)
const incorrectAnswersCount = ref(0)
const promotedToNextBoxCount = ref(0)
const demotedToFirstBoxCount = ref(0)
const incorrectCardsList = ref<any[]>([])

function initializeSessionCards(): void {
  if (sessionData.value?.cards && sessionData.value.cards.length > 0) {
    let orderedCards = [...sessionData.value.cards]
    if (selectedStudyOrder.value === 'reverse') {
      orderedCards = orderedCards.reverse()
    } else if (selectedStudyOrder.value === 'random') {
      orderedCards = shuffleItemsList(orderedCards)
    }

    cardsQueue.value = orderedCards
    currentCardIndex.value = 0
    isAnswerRevealed.value = false
    isSessionFinished.value = false
    sessionStartTime.value = Date.now()
    correctAnswersCount.value = 0
    incorrectAnswersCount.value = 0
    promotedToNextBoxCount.value = 0
    demotedToFirstBoxCount.value = 0
    incorrectCardsList.value = []
  } else {
    cardsQueue.value = []
    isSessionFinished.value = true
  }
}

function reShuffleCurrentQueue(): void {
  if (cardsQueue.value.length === 0) return
  if (currentCardIndex.value === 0) {
    cardsQueue.value = shuffleItemsList([...cardsQueue.value])
  } else {
    const answeredCards = cardsQueue.value.slice(0, currentCardIndex.value)
    const remainingCards = cardsQueue.value.slice(currentCardIndex.value)
    cardsQueue.value = [...answeredCards, ...shuffleItemsList(remainingCards)]
  }
  isAnswerRevealed.value = false
  toast.add({
    title: 'بُر زده شد',
    description: 'ترتیب کارت‌ها به صورت تصادفی تغییر کرد.',
    color: 'indigo'
  })
}

// When study order changes, re-order the cards
watch(selectedStudyOrder, (newOrder) => {
  if (!sessionData.value?.cards || sessionData.value.cards.length === 0) return

  const sourceCards = [...sessionData.value.cards]
  if (newOrder === 'reverse') {
    cardsQueue.value = sourceCards.reverse()
  } else if (newOrder === 'random') {
    cardsQueue.value = shuffleItemsList(sourceCards)
  } else {
    cardsQueue.value = sourceCards
  }
  currentCardIndex.value = 0
  isAnswerRevealed.value = false
})

watch(sessionData, () => {
  initializeSessionCards()
}, { immediate: true })

const currentCard = computed(() => {
  if (currentCardIndex.value < cardsQueue.value.length) {
    return cardsQueue.value[currentCardIndex.value]
  }
  return null
})

const totalCardsInSession = computed(() => cardsQueue.value.length)
const progressPercentage = computed(() => {
  if (totalCardsInSession.value === 0) return 100
  return Math.round((currentCardIndex.value / totalCardsInSession.value) * 100)
})

const studyDurationMinutes = computed(() => {
  const durationSeconds = Math.max(1, Math.round((Date.now() - sessionStartTime.value) / 1000))
  const minutes = Math.floor(durationSeconds / 60)
  const seconds = durationSeconds % 60
  return minutes > 0 ? `${minutes} دقیقه و ${seconds} ثانیه` : `${seconds} ثانیه`
})

const isDeletingCard = ref(false)

function revealAnswer(): void {
  isAnswerRevealed.value = true
}

async function handleRemoveCurrentCard(): Promise<void> {
  if (!currentCard.value) return

  const isUserConfirmed = confirm('آیا مطمئن هستید؟ این کلمه به دلیل تسلط قبلی، به طور کامل از دسته و چرخه یادگیری حذف خواهد شد.')
  if (!isUserConfirmed) {
    return
  }

  isDeletingCard.value = true
  const cardToDeleteId = currentCard.value.cardId

  try {
    await $fetch(`/api/flashcards/${cardToDeleteId}`, {
      method: 'DELETE'
    })

    toast.add({
      title: 'حذف شد',
      description: 'کلمه با موفقیت از چرخه یادگیری و دسته حذف شد.',
      color: 'green'
    })

    // Remove the deleted card from the current queue
    cardsQueue.value.splice(currentCardIndex.value, 1)
    isAnswerRevealed.value = false

    // Check if queue has finished
    if (cardsQueue.value.length === 0) {
      isSessionFinished.value = true
    } else if (currentCardIndex.value >= cardsQueue.value.length) {
      currentCardIndex.value = cardsQueue.value.length - 1
    }
  } catch (error: any) {
    toast.add({
      title: 'خطا',
      description: error.data?.statusMessage || 'خطا در حذف کارت.',
      color: 'red'
    })
  } finally {
    isDeletingCard.value = false
  }
}

async function handleAnswerEvaluation(isCorrect: boolean): Promise<void> {
  if (!currentCard.value) return

  const cardUnderReview = currentCard.value

  try {
    const reviewResponse = await $fetch('/api/study/review', {
      method: 'POST',
      body: {
        cardId: cardUnderReview.cardId,
        isCorrect
      }
    })

    if (isCorrect) {
      correctAnswersCount.value += 1
      promotedToNextBoxCount.value += 1
    } else {
      incorrectAnswersCount.value += 1
      demotedToFirstBoxCount.value += 1
      incorrectCardsList.value.push(cardUnderReview)
    }

    // Move to next card
    if (currentCardIndex.value + 1 < cardsQueue.value.length) {
      currentCardIndex.value += 1
      isAnswerRevealed.value = false
    } else {
      isSessionFinished.value = true
    }
  } catch (error: any) {
    toast.add({
      title: 'خطا',
      description: error.data?.statusMessage || 'خطا در ثبت نتیجه مرور.',
      color: 'red'
    })
  }
}

function repeatIncorrectCards(): void {
  if (incorrectCardsList.value.length === 0) return
  cardsQueue.value = [...incorrectCardsList.value]
  currentCardIndex.value = 0
  isAnswerRevealed.value = false
  isSessionFinished.value = false
  incorrectCardsList.value = []
}

// Quran Verses Modal State & Logic
const isVersesModalOpen = ref(false)
const activeVerseVerbTitle = ref('')
const activeVerseSearchUrl = ref('')
const activeVersePersianMeaning = ref('')
const activeVerseVerbRoot = ref('')
const activeVerseFilterDerivative = ref('')
const isLoadingInitialVerses = ref(false)
const isLoadingMoreVerses = ref(false)
const versesErrorMessage = ref('')
const versesCurrentPage = ref(1)
const versesTotalCount = ref(0)
const versesTotalPages = ref(1)
const hasMoreVerses = ref(false)

const versesList = ref<Array<{
  location: string
  surahNumber: number
  surahName: string
  ayahNumber: number
  transliteration: string
  englishMeaning: string
  persianMeaning: string
  makaremTranslation?: string
  shirvaniTranslation?: string
  verseHtml: string
  addressText: string
}>>([])

interface QuranVerbDerivative {
  arabic: string
  persian: string
  english?: string
}

interface QuranVerbMetadata {
  verb: string
  root: string
  form?: string
  frequency: number
  searchUrl: string
  english: string
  persianMeaning: string
  derivatives: QuranVerbDerivative[]
}

function toPersianDigits(value: number | string): string {
  const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹']
  return String(value).replace(/[0-9]/g, (digit) => persianDigits[Number(digit)] || digit)
}

function getQuranVerbMetadata(notes?: string | null): QuranVerbMetadata | null {
  if (!notes) return null
  try {
    const parsedNotes = JSON.parse(notes)
    if (parsedNotes && typeof parsedNotes === 'object' && parsedNotes.searchUrl) {
      return {
        verb: parsedNotes.verb || '',
        root: parsedNotes.root || '',
        form: parsedNotes.form || '',
        frequency: Number(parsedNotes.frequency) || 0,
        searchUrl: parsedNotes.searchUrl,
        english: parsedNotes.english || '',
        persianMeaning: parsedNotes.persianMeaning || '',
        derivatives: Array.isArray(parsedNotes.derivatives) ? parsedNotes.derivatives : []
      }
    }
  } catch {
    // not JSON
  }
  return null
}

const currentVerbMetadata = computed<QuranVerbMetadata | null>(() => {
  return getQuranVerbMetadata(currentCard.value?.notes)
})

function getCardSearchUrl(notes?: string | null): string | null {
  return getQuranVerbMetadata(notes)?.searchUrl || null
}

function getCardDerivatives(notes?: string | null): QuranVerbDerivative[] {
  return getQuranVerbMetadata(notes)?.derivatives || []
}

function formatCardNotes(notes?: string | null): string {
  if (!notes) return ''
  try {
    const parsedNotes = JSON.parse(notes)
    if (parsedNotes && typeof parsedNotes === 'object') {
      if (parsedNotes.searchUrl) {
        // اطلاعات افعال قرآن به صورت بهینه و اختصاصی نمایش داده می‌شود تا از تکرار جلوگیری شود
        return ''
      }
      return parsedNotes.text || parsedNotes.content || ''
    }
  } catch {
    // plain text
  }
  return notes
}

function buildVersesQueryString(pageNumber: number): string {
  const queryParams = new URLSearchParams()
  queryParams.set('searchVersesUrl', activeVerseSearchUrl.value)
  queryParams.set('searchPage', String(pageNumber))
  if (activeVersePersianMeaning.value) {
    queryParams.set('verbPersianMeaning', activeVersePersianMeaning.value)
  }
  if (activeVerseVerbRoot.value) {
    queryParams.set('verbRoot', activeVerseVerbRoot.value)
  }
  if (activeVerseFilterDerivative.value) {
    queryParams.set('filterDerivative', activeVerseFilterDerivative.value)
  }
  return queryParams.toString()
}

async function openVersesModal(card: any, derivativeArabic?: string): Promise<void> {
  const searchUrl = getCardSearchUrl(card.notes)
  if (!searchUrl) return

  let verbTitle = (card.frontText || '').split('\n')[0]
  let persianMeaning = ''
  let verbRoot = ''
  try {
    const parsedNotes = JSON.parse(card.notes)
    if (parsedNotes.verb) {
      verbTitle = parsedNotes.verb
    }
    if (parsedNotes.persianMeaning) {
      persianMeaning = parsedNotes.persianMeaning
    }
    if (parsedNotes.root) {
      verbRoot = parsedNotes.root.replace(/\s+/g, '')
    }
  } catch {
    // ignore
  }

  activeVerseVerbTitle.value = verbTitle
  activeVerseSearchUrl.value = searchUrl
  activeVersePersianMeaning.value = persianMeaning
  activeVerseVerbRoot.value = verbRoot
  activeVerseFilterDerivative.value = (derivativeArabic || '').trim()
  isVersesModalOpen.value = true

  versesCurrentPage.value = 1
  versesList.value = []
  versesTotalCount.value = 0
  versesTotalPages.value = 1
  hasMoreVerses.value = false
  versesErrorMessage.value = ''

  await loadInitialVerses()
}

async function loadInitialVerses(): Promise<void> {
  if (!activeVerseSearchUrl.value) return

  isLoadingInitialVerses.value = true
  versesErrorMessage.value = ''

  try {
    const response: any = await $fetch(`/api/flashcards?${buildVersesQueryString(1)}`)
    versesList.value = response?.verses || []
    versesTotalCount.value = response?.totalCount || versesList.value.length
    versesTotalPages.value = response?.totalPages || 1
    hasMoreVerses.value = !!response?.hasMore
    versesCurrentPage.value = 1

    if (versesList.value.length === 0) {
      versesErrorMessage.value = 'هیچ آیه‌ای برای این مورد در پایگاه داده قرآن یافت نشد.'
    }
  } catch (error: any) {
    versesErrorMessage.value = 'خطا در بارگذاری آیات. لطفاً اتصال اینترنت خود را بررسی کرده و مجدداً تلاش نمایید.'
  } finally {
    isLoadingInitialVerses.value = false
  }
}

async function loadMoreVerses(): Promise<void> {
  if (isLoadingMoreVerses.value || !hasMoreVerses.value || !activeVerseSearchUrl.value) return

  isLoadingMoreVerses.value = true
  const nextPage = versesCurrentPage.value + 1

  try {
    const response: any = await $fetch(`/api/flashcards?${buildVersesQueryString(nextPage)}`)
    const newVerses = response?.verses || []
    if (newVerses.length > 0) {
      versesList.value.push(...newVerses)
      versesCurrentPage.value = nextPage
      hasMoreVerses.value = !!response?.hasMore
      if (response?.totalCount) {
        versesTotalCount.value = response.totalCount
      }
    } else {
      hasMoreVerses.value = false
    }
  } catch (error: any) {
    // Keep existing verses if next page fails
  } finally {
    isLoadingMoreVerses.value = false
  }
}

function handleVersesModalScroll(event: Event): void {
  const target = event.target as HTMLElement
  if (!target) return
  const distanceFromBottom = target.scrollHeight - target.scrollTop - target.clientHeight
  if (distanceFromBottom < 180 && hasMoreVerses.value && !isLoadingMoreVerses.value) {
    loadMoreVerses()
  }
}

// Keyboard shortcuts (Space to reveal, 1 for Incorrect, 2 for Correct)
function handleKeydown(event: KeyboardEvent): void {
  if (isSessionFinished.value || !currentCard.value || isVersesModalOpen.value) return

  if (event.code === 'Space') {
    event.preventDefault()
    if (!isAnswerRevealed.value) {
      revealAnswer()
    }
  } else if (isAnswerRevealed.value) {
    if (event.key === '1' || event.code === 'ArrowLeft') {
      event.preventDefault()
      handleAnswerEvaluation(false)
    } else if (event.key === '2' || event.code === 'ArrowRight') {
      event.preventDefault()
      handleAnswerEvaluation(true)
    }
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <div class="w-full max-w-4xl lg:max-w-5xl mx-auto space-y-6">
    <!-- STUDY ACTIVE VIEW -->
    <div v-if="!isSessionFinished && currentCard" class="space-y-4">
      <!-- Session Top Bar -->
      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs">
        <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-3">
          <div class="flex items-center gap-2.5">
            <span class="w-3.5 h-3.5 rounded-full shrink-0" :style="{ backgroundColor: currentCard.deckColor }" />
            <h2 class="font-bold text-base sm:text-lg text-slate-800 dark:text-slate-200">
              {{ currentCard.deckTitle }}
            </h2>
            <span class="px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-bold text-xs border border-indigo-100 dark:border-indigo-900/40">
              جعبه {{ currentCard.currentBox }}
            </span>
          </div>

          <div class="flex items-center gap-2.5 text-xs w-full sm:w-auto justify-between sm:justify-end flex-wrap">
            <div class="flex items-center gap-1.5">
              <span class="text-slate-500 shrink-0">ترتیب:</span>
              <USelect
                v-model="selectedStudyOrder"
                :options="studyOrderOptions"
                option-attribute="label"
                value-attribute="value"
                size="xs"
                class="w-44 sm:w-48"
              />
              <UButton
                v-if="selectedStudyOrder === 'random'"
                icon="i-heroicons-arrow-path"
                color="indigo"
                variant="soft"
                size="xs"
                title="بُر زدن مجدد کارت‌ها"
                @click="reShuffleCurrentQueue"
              />
            </div>

            <div class="flex items-center gap-1.5">
              <span class="text-slate-500 shrink-0">حجم:</span>
              <USelect
                v-model="selectedSessionLimit"
                :options="studyLimitOptions"
                option-attribute="label"
                value-attribute="value"
                size="xs"
                class="w-36 sm:w-40"
              />
            </div>

            <UButton
              to="/study"
              icon="i-heroicons-arrow-left"
              color="gray"
              variant="ghost"
              size="xs"
              label="خروج"
            />
          </div>
        </div>

        <!-- Progress Bar -->
        <div class="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden mb-2.5">
          <div
            class="h-full bg-indigo-600 rounded-full transition-all duration-300"
            :style="{ width: `${progressPercentage}%` }"
          />
        </div>

        <!-- Sub counts -->
        <div class="flex items-center justify-between text-xs text-slate-500 font-medium">
          <div class="flex items-center gap-4 sm:gap-6">
            <span class="text-slate-700 dark:text-slate-300 font-bold">
              کارت {{ currentCardIndex + 1 }} از {{ totalCardsInSession }}
            </span>
            <span class="text-emerald-600 font-bold flex items-center gap-1">
              <UIcon name="i-heroicons-check-circle" class="w-4 h-4" />
              درست: {{ correctAnswersCount }}
            </span>
            <span class="text-rose-500 font-bold flex items-center gap-1">
              <UIcon name="i-heroicons-x-circle" class="w-4 h-4" />
              اشتباه: {{ incorrectAnswersCount }}
            </span>
          </div>
          <span class="text-indigo-600 dark:text-indigo-400 font-bold">پیشرفت: {{ progressPercentage }}%</span>
        </div>
      </div>

      <!-- FLASHCARD 3D FLIP CONTAINER -->
      <div class="card-perspective w-full h-[460px] sm:h-[540px] md:h-[580px] lg:h-[620px] select-none">
        <div
          class="card-inner-flip cursor-pointer"
          :class="{ 'is-flipped': isAnswerRevealed }"
          @click="!isAnswerRevealed && revealAnswer()"
        >
          <!-- FRONT FACE -->
          <div
            class="card-face card-face-front rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 shadow-xl p-4 sm:p-6 md:p-8 flex flex-col justify-between"
            :class="{ 'opacity-0': isAnswerRevealed }"
          >
            <div class="flex items-center justify-between gap-2 text-xs text-slate-400 shrink-0">
              <span class="flex items-center gap-1.5 font-medium">
                <UIcon name="i-heroicons-question-mark-circle" class="w-4 h-4 text-indigo-500" />
                رویه کارت (سؤال)
              </span>
              <div class="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end">
                <UButton
                  v-if="getCardSearchUrl(currentCard.notes)"
                  color="amber"
                  variant="soft"
                  size="2xs"
                  icon="i-heroicons-book-open"
                  label="در کدام آیات مرتبط؟"
                  title="مشاهده آیات مرتبط با این فعل در قرآن"
                  @click.stop="openVersesModal(currentCard)"
                />
                <UButton
                  color="red"
                  variant="ghost"
                  size="2xs"
                  icon="i-heroicons-trash"
                  label="از قبل بلدم (حذف)"
                  :loading="isDeletingCard"
                  title="حذف کامل این کلمه به دلیل تسلط قبلی"
                  @click.stop="handleRemoveCurrentCard"
                />
                <span class="text-xs hidden sm:inline text-slate-400 font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">کلید Space برای پاسخ</span>
              </div>
            </div>

            <div class="flex-1 flex flex-col items-center justify-center py-6 px-4 gap-4">
              <template v-if="currentVerbMetadata">
                <div class="font-arabic text-4xl sm:text-5xl md:text-6xl font-extrabold text-slate-900 dark:text-white leading-relaxed text-center tracking-wide">
                  {{ currentVerbMetadata.verb }}
                </div>
                <div class="flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm">
                  <span class="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold border border-indigo-200/70 dark:border-indigo-800/50">
                    ریشه: <strong class="font-arabic text-base leading-none">{{ currentVerbMetadata.root }}</strong>
                  </span>
                  <span class="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-200/70 dark:border-emerald-800/50">
                    تکرار در قرآن: <strong>{{ toPersianDigits(currentVerbMetadata.frequency) }} بار</strong>
                  </span>
                </div>
              </template>
              <div
                v-else
                class="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-extrabold text-slate-900 dark:text-white leading-relaxed text-center arabic-text tracking-wide whitespace-pre-wrap"
              >
                {{ currentCard.frontText }}
              </div>
            </div>

            <div class="text-center pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-400 shrink-0">
              {{ currentCard.tags ? `برچسب‌ها: ${currentCard.tags}` : 'برای چرخش کارت و مشاهده پاسخ، روی کارت کلیک کنید یا کلید Space را بزنید' }}
            </div>
          </div>

          <!-- BACK FACE -->
          <div
            class="card-face card-face-back rounded-3xl bg-white dark:bg-slate-900 border-2 border-indigo-400/80 dark:border-indigo-800 shadow-xl p-4 sm:p-6 md:p-7 flex flex-col gap-3 overflow-hidden"
            :class="{ 'opacity-0': !isAnswerRevealed }"
          >
            <!-- Top Bar (Fixed) -->
            <div class="flex items-center justify-between gap-2 text-xs text-indigo-600 dark:text-indigo-400 font-medium shrink-0">
              <span class="flex items-center gap-1.5">
                <UIcon name="i-heroicons-check-circle" class="w-4 h-4 shrink-0" />
                <span>پشت کارت (پاسخ و معانی)</span>
              </span>
              <div class="flex items-center gap-1.5 sm:gap-2">
                <UButton
                  color="red"
                  variant="ghost"
                  size="2xs"
                  icon="i-heroicons-trash"
                  label="از قبل بلدم (حذف)"
                  :loading="isDeletingCard"
                  title="حذف کامل این کلمه به دلیل تسلط قبلی"
                  @click.stop="handleRemoveCurrentCard"
                />
                <span class="hidden sm:inline text-xs text-slate-400">دکمه‌های ارزیابی در زیر</span>
              </div>
            </div>

            <!-- Quran Verb Structured Layout: Fixed Core Summary + Scrollable Numbered Derivatives -->
            <template v-if="currentVerbMetadata">
              <!-- Fixed Core Info Card -->
              <div class="shrink-0 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl p-3 sm:p-4 space-y-2.5">
                <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-slate-700/70">
                  <div class="flex flex-wrap items-center gap-2 sm:gap-2.5">
                    <span class="font-arabic text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-none">
                      {{ currentVerbMetadata.verb }}
                    </span>
                    <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-100/80 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-300 text-xs font-semibold border border-indigo-200/70 dark:border-indigo-800/50">
                      ریشه: <strong class="font-arabic text-sm leading-none">{{ currentVerbMetadata.root }}</strong>
                    </span>
                    <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100/80 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 text-xs font-semibold border border-emerald-200/70 dark:border-emerald-800/50">
                      تکرار: <strong>{{ toPersianDigits(currentVerbMetadata.frequency) }} بار</strong>
                    </span>
                  </div>

                  <UButton
                    color="amber"
                    variant="soft"
                    size="xs"
                    icon="i-heroicons-book-open"
                    label="در کدام آیات مرتبط؟"
                    class="font-bold shadow-sm hover:bg-amber-100 dark:hover:bg-amber-950/60"
                    @click.stop="openVersesModal(currentCard)"
                  />
                </div>

                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-4 text-right">
                  <div class="flex flex-wrap items-baseline gap-1.5">
                    <span class="text-xs font-semibold text-slate-500 dark:text-slate-400">معنای محوری:</span>
                    <span class="text-base sm:text-xl font-extrabold text-indigo-700 dark:text-indigo-300 leading-snug">
                      {{ currentVerbMetadata.persianMeaning || (currentCard.backText || '').split('\n')[0] }}
                    </span>
                  </div>
                  <div v-if="currentVerbMetadata.english" class="flex items-center gap-1.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400 shrink-0">
                    <span>معادل انگلیسی:</span>
                    <span class="font-sans font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 dir-ltr">
                      {{ currentVerbMetadata.english }}
                    </span>
                  </div>
                </div>
              </div>

              <!-- Scrollable Aligned Derivatives Table with Sticky Header -->
              <div
                v-if="currentVerbMetadata.derivatives.length > 0"
                class="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-800/40 rounded-2xl overflow-hidden"
                @click.stop
              >
                <div class="shrink-0 px-3.5 py-2 border-b border-amber-200/70 dark:border-amber-800/40 bg-amber-50/80 dark:bg-amber-950/30 flex items-center justify-between gap-2">
                  <div class="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-300">
                    <UIcon name="i-heroicons-table-cells" class="w-4 h-4 text-amber-600 shrink-0" />
                    <span>مشتقات این ریشه در قرآن (برای مشاهده آیات هر مشتق، روی سطر کلیک کنید)</span>
                  </div>
                  <span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/50 shrink-0">
                    {{ toPersianDigits(currentVerbMetadata.derivatives.length) }} مورد
                  </span>
                </div>

                <div class="flex-1 min-h-0 overflow-auto">
                  <table class="w-full text-right border-collapse">
                    <thead class="sticky top-0 z-10 bg-amber-100/95 dark:bg-slate-800 border-b border-amber-200 dark:border-slate-700 text-[11px] sm:text-xs font-bold text-amber-950 dark:text-amber-200">
                      <tr>
                        <th class="py-2 px-2.5 text-right w-14 whitespace-nowrap">شماره</th>
                        <th class="py-2 px-2.5 text-right whitespace-nowrap">مشتق شده</th>
                        <th class="py-2 px-2.5 text-right">ترجمه</th>
                        <th class="py-2 px-2.5 text-right">معادل انگلیسی</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-amber-100/80 dark:divide-slate-800">
                      <tr
                        v-for="(derivative, index) in currentVerbMetadata.derivatives"
                        :key="index"
                        class="cursor-pointer hover:bg-amber-50/90 dark:hover:bg-amber-950/30 transition-colors group"
                        title="برای مشاهده آیات مربوط به این مشتق کلیک کنید"
                        @click.stop="openVersesModal(currentCard, derivative.arabic)"
                      >
                        <td class="py-2 px-2.5 text-right align-middle whitespace-nowrap">
                          <span class="inline-flex w-6 h-6 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 font-bold text-xs items-center justify-center border border-amber-200/80 dark:border-amber-800/60 group-hover:bg-amber-200 dark:group-hover:bg-amber-900">
                            {{ toPersianDigits(index + 1) }}
                          </span>
                        </td>
                        <td class="py-2 px-2.5 text-right align-middle whitespace-nowrap">
                          <span class="font-arabic font-bold text-lg sm:text-xl text-red-600 dark:text-rose-400 leading-normal">
                            {{ derivative.arabic }}
                          </span>
                        </td>
                        <td class="py-2 px-2.5 text-right align-middle">
                          <span class="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 leading-relaxed">
                            {{ derivative.persian }}
                          </span>
                        </td>
                        <td class="py-2 px-2.5 text-right align-middle">
                          <span class="text-xs text-slate-500 dark:text-slate-400 font-sans inline-block dir-ltr">
                            {{ derivative.english || '-' }}
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div v-else class="flex-1 flex items-center justify-center text-xs text-slate-400">
                مشتق دیگری برای این فعل ثبت نشده است.
              </div>
            </template>

            <!-- Generic Non-Quran Flashcard Layout -->
            <div v-else class="flex-1 min-h-0 flex flex-col items-center py-4 px-2 space-y-4 overflow-y-auto">
              <div class="my-auto flex flex-col items-center space-y-4 w-full">
                <div class="inline-block px-4 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-bold arabic-text border border-slate-200 dark:border-slate-700">
                  سؤال: {{ currentCard.frontText }}
                </div>

                <div class="text-xl sm:text-2xl md:text-3xl font-bold text-slate-900 dark:text-white leading-relaxed text-center max-w-2xl whitespace-pre-wrap">
                  {{ currentCard.backText }}
                </div>

                <div v-if="formatCardNotes(currentCard.notes)" class="text-xs sm:text-sm text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/80 p-3 sm:p-4 rounded-xl border border-slate-200/60 dark:border-slate-700 max-w-2xl text-center leading-relaxed">
                  {{ formatCardNotes(currentCard.notes) }}
                </div>
              </div>
            </div>

            <!-- Bottom Evaluation Hint (Fixed) -->
            <div class="text-center pt-2.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-400 shrink-0">
              آیا این کارت را در حافظه داشتید؟ یکی از گزینه‌های زیر را انتخاب کنید:
            </div>
          </div>
        </div>
      </div>

      <!-- Action Buttons below the Card -->
      <div class="pt-2">
        <!-- Reveal Answer Button -->
        <div v-if="!isAnswerRevealed">
          <UButton
            block
            size="xl"
            color="indigo"
            class="py-4 sm:py-5 text-base sm:text-lg font-bold shadow-lg shadow-indigo-500/20"
            icon="i-heroicons-arrow-path-rounded-square"
            @click="revealAnswer"
          >
            نمایش پاسخ (کلید Space)
          </UButton>
        </div>

        <!-- Evaluation Buttons (I Knew it / I Forgot) -->
        <div v-else class="space-y-3">
          <div class="grid grid-cols-2 gap-3 sm:gap-6">
            <UButton
              size="xl"
              color="red"
              variant="solid"
              class="py-4 sm:py-5 text-sm sm:text-base md:text-lg font-bold justify-center shadow-lg shadow-red-500/20"
              icon="i-heroicons-x-circle"
              @click="handleAnswerEvaluation(false)"
            >
              بلد نبودم (کلید ۱ یا ←)
            </UButton>

            <UButton
              size="xl"
              color="emerald"
              variant="solid"
              class="py-4 sm:py-5 text-sm sm:text-base md:text-lg font-bold justify-center shadow-lg shadow-emerald-500/20"
              icon="i-heroicons-check-circle"
              @click="handleAnswerEvaluation(true)"
            >
              بلد بودم (کلید ۲ یا →)
            </UButton>
          </div>

          <div class="flex justify-center pt-1">
            <UButton
              color="gray"
              variant="ghost"
              size="xs"
              icon="i-heroicons-trash"
              class="text-slate-400 hover:text-red-600 text-xs"
              label="این کلمه را از قبل بلد بودم (حذف کامل کارت)"
              :loading="isDeletingCard"
              @click="handleRemoveCurrentCard"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- SESSION COMPLETED VIEW -->
    <div v-else class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 shadow-lg text-center space-y-6">
      <div class="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-600 mx-auto flex items-center justify-center">
        <UIcon name="i-heroicons-trophy" class="w-8 h-8" />
      </div>

      <div>
        <h2 class="text-2xl font-black text-slate-900 dark:text-white">آفرین! جلسه مرور به پایان رسید</h2>
        <p class="text-xs sm:text-sm text-slate-500 mt-1">کارت‌های امروز با موفقیت در جعبه لایتنر ثبت و ارتقا یافتند.</p>
      </div>

      <!-- Results Grid -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div class="p-3 bg-slate-50 dark:bg-slate-800 rounded-2xl">
          <span class="text-xs text-slate-400 block mb-1">مرور شده</span>
          <span class="text-xl font-bold">{{ totalCardsInSession }} کارت</span>
        </div>

        <div class="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-2xl text-emerald-600">
          <span class="text-xs text-emerald-500 block mb-1">پاسخ‌های صحیح</span>
          <span class="text-xl font-bold">{{ correctAnswersCount }}</span>
        </div>

        <div class="p-3 bg-rose-50 dark:bg-rose-950/40 rounded-2xl text-rose-500">
          <span class="text-xs text-rose-400 block mb-1">پاسخ‌های اشتباه</span>
          <span class="text-xl font-bold">{{ incorrectAnswersCount }}</span>
        </div>

        <div class="p-3 bg-indigo-50 dark:bg-indigo-950/40 rounded-2xl text-indigo-600">
          <span class="text-xs text-indigo-400 block mb-1">مدت زمان</span>
          <span class="text-sm font-bold block mt-1">{{ studyDurationMinutes }}</span>
        </div>
      </div>

      <!-- Actions -->
      <div class="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4">
        <UButton
          to="/dashboard"
          size="lg"
          color="gray"
          variant="soft"
          icon="i-heroicons-home"
          label="بازگشت به داشبورد"
        />

        <UButton
          v-if="incorrectCardsList.length > 0"
          size="lg"
          color="amber"
          variant="soft"
          icon="i-heroicons-arrow-path"
          :label="`مرور مجدد اشتباهات (${incorrectCardsList.length})`"
          @click="repeatIncorrectCards"
        />

        <UButton
          to="/decks"
          size="lg"
          color="indigo"
          icon="i-heroicons-folder"
          label="مشاهده دسته‌ها"
        />
      </div>
    </div>

    <!-- Quran Verses Modal -->
    <UModal
      v-model="isVersesModalOpen"
      :ui="{
        width: 'w-full sm:max-w-3xl md:max-w-4xl',
        rounded: 'rounded-3xl'
      }"
    >
      <div class="flex flex-col max-h-[88vh] overflow-hidden bg-white dark:bg-slate-900 rounded-3xl">
        <!-- Modal Header -->
        <div class="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-4 bg-slate-50/90 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-200/60 dark:border-amber-800/40">
              <UIcon name="i-heroicons-book-open" class="w-5 h-5" />
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <template v-if="activeVerseFilterDerivative">
                  <span class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-semibold">آیات قرآنی مشتق:</span>
                  <span class="font-arabic text-red-600 dark:text-rose-400 font-extrabold text-xl sm:text-2xl leading-normal px-2.5 py-0.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200/70 dark:border-rose-800/50">
                    {{ activeVerseFilterDerivative }}
                  </span>
                  <span class="text-[11px] px-2.5 py-0.5 rounded-full bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    از فعل <strong class="font-arabic text-sm">{{ activeVerseVerbTitle }}</strong>
                  </span>
                </template>
                <template v-else>
                  <span class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-semibold">آیات مرتبط با فعل:</span>
                  <span class="font-arabic text-amber-700 dark:text-amber-300 font-extrabold text-xl sm:text-2xl leading-normal px-2.5 py-0.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/70 dark:border-amber-800/50">
                    {{ activeVerseVerbTitle }}
                  </span>
                </template>
              </div>
              <div class="flex items-center gap-2 mt-1 text-xs text-slate-500 dark:text-slate-400">
                <span v-if="isLoadingInitialVerses">در حال واکشی آیات از پایگاه داده قرآن...</span>
                <span v-else>
                  نمایش <strong class="text-slate-800 dark:text-slate-100 font-bold">{{ toPersianDigits(versesList.length) }}</strong> از <strong class="text-amber-600 dark:text-amber-400 font-bold">{{ toPersianDigits(versesTotalCount) }}</strong> آیه {{ activeVerseFilterDerivative ? 'برای این مشتق' : 'یافت‌شده در کل قرآن' }}
                </span>
              </div>
            </div>
          </div>
          <UButton
            color="gray"
            variant="soft"
            icon="i-heroicons-x-mark"
            size="sm"
            class="rounded-xl shrink-0"
            title="بستن"
            @click="isVersesModalOpen = false"
          />
        </div>

        <!-- Modal Body (Scrollable Container with Infinite Scroll) -->
        <div
          class="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4"
          @scroll="handleVersesModalScroll"
        >
          <!-- Initial Loading State -->
          <div v-if="isLoadingInitialVerses" class="py-16 flex flex-col items-center justify-center space-y-3 text-slate-500">
            <UIcon name="i-heroicons-arrow-path" class="w-10 h-10 animate-spin text-amber-500" />
            <p class="text-xs font-semibold">در حال بارگذاری آیات مرتبط و هایلایت فعل در متن قرآن...</p>
          </div>

          <!-- Error State -->
          <div v-else-if="versesErrorMessage" class="py-12 flex flex-col items-center justify-center text-center space-y-3">
            <UIcon name="i-heroicons-exclamation-triangle" class="w-10 h-10 text-rose-500" />
            <p class="text-sm font-medium text-slate-700 dark:text-slate-300">{{ versesErrorMessage }}</p>
            <UButton
              color="amber"
              variant="soft"
              size="xs"
              label="تلاش مجدد"
              icon="i-heroicons-arrow-path"
              @click="loadInitialVerses"
            />
          </div>

          <!-- Verses List -->
          <div v-else-if="versesList.length > 0" class="space-y-3.5">
            <div
              v-for="(verseItem, index) in versesList"
              :key="index"
              class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-2xs hover:border-amber-300 dark:hover:border-amber-900/60 transition-all flex flex-col justify-between"
            >
              <!-- Top Row: Address Badge & Location Index -->
              <div class="flex items-center justify-between pb-2.5 mb-2 border-b border-slate-100 dark:border-slate-800/80 text-xs">
                <div class="flex items-center gap-2">
                  <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold text-xs border border-amber-200/70 dark:border-amber-900/50">
                    <UIcon name="i-heroicons-bookmark" class="w-3.5 h-3.5" />
                    {{ verseItem.addressText }}
                  </span>
                  <span class="text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500">
                    #{{ index + 1 }}
                  </span>
                </div>

                <div class="flex items-center gap-1 text-[11px] text-slate-400 font-mono dir-ltr bg-slate-50 dark:bg-slate-800/60 px-2.5 py-0.5 rounded-lg border border-slate-200/60 dark:border-slate-700/60">
                  <span>({{ verseItem.location }})</span>
                </div>
              </div>

              <!-- Center: Arabic Verse Text with Highlighted Verb -->
              <div
                class="quran-verse-text text-slate-900 dark:text-slate-100 py-3 leading-loose"
                v-html="verseItem.verseHtml"
              />

              <!-- Persian Word-by-Word Translation (Dr. Ali Shirvani) -->
              <div
                v-if="verseItem.shirvaniTranslation"
                class="my-2 p-3 sm:p-3.5 bg-sky-50/75 dark:bg-sky-950/25 rounded-xl border border-sky-200/75 dark:border-sky-900/40 text-xs sm:text-sm"
              >
                <div class="flex items-center gap-1.5 font-bold text-sky-800 dark:text-sky-300 text-xs mb-1.5">
                  <UIcon name="i-heroicons-language" class="w-4 h-4 shrink-0 text-sky-600 dark:text-sky-400" />
                  <span>ترجمه واژه به واژه (دکتر علی شیروانی):</span>
                </div>
                <p class="text-slate-800 dark:text-slate-200 leading-relaxed font-sans text-justify text-xs sm:text-sm font-medium">
                  {{ verseItem.shirvaniTranslation }}
                </p>
              </div>

              <!-- Persian Translation (Ayatollah Makarem Shirazi) -->
              <div
                v-if="verseItem.makaremTranslation"
                class="my-2 p-3 sm:p-3.5 bg-emerald-50/70 dark:bg-emerald-950/25 rounded-xl border border-emerald-200/70 dark:border-emerald-900/40 text-xs sm:text-sm"
              >
                <div class="flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300 text-xs mb-1.5">
                  <UIcon name="i-heroicons-document-text" class="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>ترجمه روان قرآن (آیت‌الله مکارم شیرازی):</span>
                </div>
                <p class="text-slate-800 dark:text-slate-200 leading-relaxed font-sans text-justify text-xs sm:text-sm font-medium">
                  {{ verseItem.makaremTranslation }}
                </p>
              </div>

              <!-- Bottom Row: Persian Meaning + English Meaning + Transliteration -->
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 mt-1 border-t border-slate-100 dark:border-slate-800/80 text-xs">
                <!-- Meaning in Persian and English -->
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="text-slate-400 text-[11px]">معنی در این آیه:</span>
                  <span v-if="verseItem.persianMeaning" class="font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-md border border-amber-200/50 dark:border-amber-900/30">
                    {{ verseItem.persianMeaning }}
                  </span>
                  <span class="text-slate-500 dark:text-slate-400 font-sans text-xs dir-ltr">
                    ({{ verseItem.englishMeaning }})
                  </span>
                </div>

                <!-- Transliteration -->
                <div v-if="verseItem.transliteration" class="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono dir-ltr shrink-0">
                  <span class="text-slate-300 dark:text-slate-600 font-sans text-[10px]">تلفظ:</span>
                  <span class="bg-slate-50 dark:bg-slate-800 px-2 py-0.5 rounded">{{ verseItem.transliteration }}</span>
                </div>
              </div>
            </div>

            <!-- Pagination / Load More Footer -->
            <div v-if="hasMoreVerses" class="py-4 flex flex-col items-center justify-center gap-2">
              <UButton
                color="amber"
                variant="solid"
                size="sm"
                icon="i-heroicons-arrow-down-tray"
                :loading="isLoadingMoreVerses"
                :label="isLoadingMoreVerses ? 'در حال دریافت ۵۰ آیه بعدی...' : `بارگذاری ۵۰ آیه بعدی (تاکنون ${versesList.length} از ${versesTotalCount})`"
                class="font-semibold shadow-xs"
                @click="loadMoreVerses"
              />
              <span class="text-[11px] text-slate-400">یا اسکرول کنید تا ۵۰ آیه بعدی خودکار اضافه شوند</span>
            </div>
            <div v-else-if="versesList.length > 0" class="py-4 text-center text-xs text-slate-400 font-medium">
              پایان تمام {{ toPersianDigits(versesTotalCount) }} آیه یافت‌شده {{ activeVerseFilterDerivative ? 'برای این مشتق' : 'برای این فعل در قرآن کریم' }}.
            </div>
          </div>

          <!-- Empty State -->
          <div v-else class="py-14 text-center text-slate-400 text-xs">
            هیچ آیه‌ای برای نمایش یافت نشد.
          </div>
        </div>

        <!-- Modal Footer -->
        <div class="shrink-0 px-4 sm:px-6 py-3.5 bg-slate-50/90 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <div class="flex items-center gap-1.5">
            <UIcon name="i-heroicons-information-circle" class="w-4 h-4 text-slate-400 shrink-0" />
            <span>
              مجموع کل: <strong class="text-slate-800 dark:text-slate-100">{{ toPersianDigits(versesTotalCount) }}</strong> آیه {{ activeVerseFilterDerivative ? 'برای این مشتق' : 'در سراسر قرآن' }}
            </span>
          </div>
          <UButton
            color="gray"
            variant="solid"
            label="بستن پنجره"
            size="sm"
            class="px-4 font-semibold rounded-xl"
            @click="isVersesModalOpen = false"
          />
        </div>
      </div>
    </UModal>
  </div>
</template>
