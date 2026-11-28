<script setup lang="ts">
const route = useRoute()
const router = useRouter()
const toast = useToast()

const currentDeckId = computed(() => route.params.id as string)

const currentPageNumber = ref(1)
const currentPageSize = ref(50)

const pageSizeOptions = [
  { label: '۲۵ کارت در صفحه', value: 25 },
  { label: '۵۰ کارت در صفحه (پیش‌فرض)', value: 50 },
  { label: '۱۰۰ کارت در صفحه', value: 100 }
]

const searchQuery = ref('')
const selectedBoxFilter = ref<string>('all')

const apiQueryString = computed(() => {
  const queryParams = new URLSearchParams()
  queryParams.set('deckId', currentDeckId.value)
  queryParams.set('page', String(currentPageNumber.value))
  queryParams.set('limit', String(currentPageSize.value))

  if (selectedBoxFilter.value && selectedBoxFilter.value !== 'all') {
    queryParams.set('box', selectedBoxFilter.value)
  }
  if (searchQuery.value.trim()) {
    queryParams.set('search', searchQuery.value.trim())
  }
  return queryParams.toString()
})

const { data: deckData, refresh: refreshDeck } = await useFetch(`/api/decks/${currentDeckId.value}`)
const { data: cardsResponse, refresh: refreshCards, pending: isLoadingCards } = await useFetch(
  () => `/api/flashcards?${apiQueryString.value}`
)

// When search or box filter changes, reset to page 1
watch([searchQuery, selectedBoxFilter, currentPageSize], () => {
  currentPageNumber.value = 1
})

// Scroll smoothly to top of cards list when page changes
watch(currentPageNumber, () => {
  if (typeof window !== 'undefined') {
    const cardsContainer = document.getElementById('cards-scroll-container')
    if (cardsContainer) {
      cardsContainer.scrollTo({ top: 0, behavior: 'smooth' })
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }
})

const cardsList = computed(() => cardsResponse.value?.cards || [])
const paginationInfo = computed(() => cardsResponse.value?.pagination || {
  currentPage: 1,
  pageSize: 50,
  totalCardsCount: 0,
  totalPagesCount: 1
})

const isCreateCardModalOpen = ref(false)
const isEditCardModalOpen = ref(false)
const isSubmitting = ref(false)
const shouldKeepFormOpenForContinuousCreation = ref(true)

const boxFilterOptions = [
  { label: 'همه جعبه‌ها', value: 'all' },
  { label: 'جعبه ۱ (کارت‌های تازه / خطا رفته)', value: '1' },
  { label: 'جعبه ۲ (یک پاسخ صحیح)', value: '2' },
  { label: 'جعبه ۳ (دو پاسخ صحیح)', value: '3' },
  { label: 'جعبه ۴ (سه پاسخ صحیح)', value: '4' },
  { label: 'جعبه ۵ (یادگرفته‌شده)', value: '5' }
]

const newCardForm = ref({
  frontText: '',
  backText: '',
  notes: '',
  tags: ''
})

const editingCardId = ref<string | null>(null)
const editCardForm = ref({
  frontText: '',
  backText: '',
  notes: '',
  tags: ''
})

async function handleCreateCard(): Promise<void> {
  if (!newCardForm.value.frontText.trim() || !newCardForm.value.backText.trim()) {
    toast.add({
      title: 'خطا',
      description: 'لطفاً روی کارت (سؤال) و پشت کارت (پاسخ) را پر کنید.',
      color: 'red'
    })
    return
  }

  isSubmitting.value = true
  try {
    await $fetch('/api/flashcards', {
      method: 'POST',
      body: {
        deckId: currentDeckId.value,
        frontText: newCardForm.value.frontText,
        backText: newCardForm.value.backText,
        notes: newCardForm.value.notes,
        tags: newCardForm.value.tags
      }
    })

    toast.add({
      title: 'ثبت شد',
      description: 'کارت با موفقیت وارد جعبه ۱ شد.',
      color: 'green'
    })

    await refreshCards()
    await refreshDeck()

    // Reset fields for rapid entry
    newCardForm.value = {
      frontText: '',
      backText: '',
      notes: '',
      tags: ''
    }

    if (!shouldKeepFormOpenForContinuousCreation.value) {
      isCreateCardModalOpen.value = false
    }
  } catch (error: any) {
    toast.add({
      title: 'خطا',
      description: error.data?.statusMessage || 'خطا در ثبت کارت.',
      color: 'red'
    })
  } finally {
    isSubmitting.value = false
  }
}

function openEditCardModal(card: any): void {
  editingCardId.value = card.id
  editCardForm.value = {
    frontText: card.frontText,
    backText: card.backText,
    notes: card.notes || '',
    tags: card.tags || ''
  }
  isEditCardModalOpen.value = true
}

async function handleUpdateCard(): Promise<void> {
  if (!editingCardId.value || !editCardForm.value.frontText.trim() || !editCardForm.value.backText.trim()) {
    return
  }

  isSubmitting.value = true
  try {
    await $fetch(`/api/flashcards/${editingCardId.value}`, {
      method: 'PUT',
      body: editCardForm.value
    })

    toast.add({ title: 'موفقیت‌آمیز', description: 'کارت ویرایش شد.', color: 'green' })
    isEditCardModalOpen.value = false
    await refreshCards()
  } catch (error: any) {
    toast.add({ title: 'خطا', description: error.data?.statusMessage || 'خطا در ویرایش کارت.', color: 'red' })
  } finally {
    isSubmitting.value = false
  }
}

async function handleDeleteCard(cardId: string): Promise<void> {
  if (!confirm('آیا از حذف این کارت اطمینان دارید؟')) {
    return
  }

  try {
    await $fetch(`/api/flashcards/${cardId}`, { method: 'DELETE' })
    toast.add({ title: 'حذف شد', description: 'کارت با موفقیت حذف شد.', color: 'green' })
    await refreshCards()
    await refreshDeck()
  } catch (error: any) {
    toast.add({ title: 'خطا', description: error.data?.statusMessage || 'خطا در حذف کارت.', color: 'red' })
  }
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
    // If next page fails, keep existing verses and allow user to retry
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
</script>

<template>
  <div class="flex-1 flex flex-col min-h-0 max-w-6xl w-full mx-auto">
    <!-- Fixed Top Header Section -->
    <div class="shrink-0 space-y-3 pb-3 border-b border-slate-200/80 dark:border-slate-800/80">
      <!-- Top Bar & Breadcrumb -->
      <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 min-w-0">
          <UButton to="/decks" icon="i-heroicons-arrow-right" color="gray" variant="ghost" size="xs" />
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span class="w-3 h-3 rounded-full shrink-0" :style="{ backgroundColor: deckData?.deck?.color }" />
              <h2 class="text-base sm:text-xl font-bold truncate">{{ deckData?.deck?.title || 'در حال بارگذاری...' }}</h2>
            </div>
            <p class="text-[11px] text-slate-500 truncate">{{ deckData?.deck?.description || 'مدیریت و مرور کارت‌ها' }}</p>
          </div>
        </div>

        <div class="flex items-center gap-1.5 w-full sm:w-auto justify-end overflow-x-auto pb-0.5 sm:pb-0 shrink-0">
          <UButton
            :to="`/import?deckId=${currentDeckId}`"
            color="indigo"
            variant="outline"
            icon="i-heroicons-arrow-up-tray"
            size="xs"
            label="ورود فایل"
          />
          <UButton
            color="indigo"
            icon="i-heroicons-plus"
            size="xs"
            label="افزودن کارت"
            @click="isCreateCardModalOpen = true"
          />
          <UButton
            :to="`/study/${currentDeckId}`"
            color="emerald"
            icon="i-heroicons-play"
            size="xs"
            label="مطالعه دسته"
            :disabled="paginationInfo.totalCardsCount === 0"
          />
        </div>
      </div>

      <!-- Filters & Search & Summary -->
      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2 sm:p-2.5 flex flex-col sm:flex-row gap-2 items-center justify-between shadow-2xs">
        <div class="w-full sm:w-72">
          <UInput
            v-model="searchQuery"
            icon="i-heroicons-magnifying-glass"
            placeholder="جستجو دقیق در رویه یا پشت کارت..."
            size="xs"
            class="w-full"
            :ui="{ icon: { trailing: { pointer: '' } } }"
          >
            <template #trailing>
              <UButton
                v-show="searchQuery !== ''"
                color="gray"
                variant="link"
                icon="i-heroicons-x-mark"
                :padded="false"
                @click="searchQuery = ''"
              />
            </template>
          </UInput>
        </div>

        <div class="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end text-xs">
          <div class="flex items-center gap-1">
            <span class="text-[11px] text-slate-500 shrink-0">جعبه:</span>
            <USelect
              v-model="selectedBoxFilter"
              :options="boxFilterOptions"
              option-attribute="label"
              value-attribute="value"
              size="2xs"
              class="w-36 sm:w-44"
            />
          </div>

          <div class="flex items-center gap-1">
            <span class="text-[11px] text-slate-500 shrink-0">نمایش:</span>
            <USelect
              v-model="currentPageSize"
              :options="pageSizeOptions"
              option-attribute="label"
              value-attribute="value"
              size="2xs"
              class="w-24 sm:w-28"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- Cards List (Middle Scrollable Area) -->
    <div
      v-if="cardsList.length > 0"
      id="cards-scroll-container"
      class="flex-1 min-h-0 overflow-y-auto py-3 space-y-4 pr-1 pl-1"
    >
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <div
          v-for="card in cardsList"
          :key="card.id"
          class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs hover:border-indigo-300 transition-all flex flex-col justify-between"
        >
          <div class="space-y-3">
            <!-- Box Indicator & Actions -->
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span
                  class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                  :class="[
                    card.currentBox === 1 ? 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300' :
                    card.currentBox === 2 ? 'bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300' :
                    card.currentBox === 3 ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300' :
                    card.currentBox === 4 ? 'bg-pink-100 text-pink-700 dark:bg-pink-950 dark:text-pink-300' :
                    'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                  ]"
                >
                  جعبه شماره {{ card.currentBox }}
                  {{ card.isLearned ? ' (یادگرفته‌شده)' : '' }}
                </span>

                <span
                  v-if="searchQuery && card.isFrontMatch"
                  class="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-200 dark:border-amber-900/40"
                >
                  یافت در رویه
                </span>

                <span
                  v-if="searchQuery && card.isBackMatch"
                  class="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900/40"
                >
                  یافت در پاسخ
                </span>
              </div>

              <div class="flex items-center gap-1">
                <UButton
                  icon="i-heroicons-pencil-square"
                  color="gray"
                  variant="ghost"
                  size="2xs"
                  @click="openEditCardModal(card)"
                />
                <UButton
                  icon="i-heroicons-trash"
                  color="red"
                  variant="ghost"
                  size="2xs"
                  @click="handleDeleteCard(card.id)"
                />
              </div>
            </div>

            <!-- Quran Verb Card Structured Display -->
            <template v-if="getQuranVerbMetadata(card.notes)">
              <div class="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl space-y-2 border border-slate-200/70 dark:border-slate-700/60">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-arabic text-2xl font-extrabold text-slate-900 dark:text-white leading-none">
                    {{ getQuranVerbMetadata(card.notes)!.verb }}
                  </span>
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold border border-indigo-200/70 dark:border-indigo-800/50">
                      ریشه: <strong class="font-arabic text-xs">{{ getQuranVerbMetadata(card.notes)!.root }}</strong>
                    </span>
                    <span class="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold border border-emerald-200/70 dark:border-emerald-800/50">
                      تکرار: {{ toPersianDigits(getQuranVerbMetadata(card.notes)!.frequency) }} بار
                    </span>
                  </div>
                </div>
                <div class="pt-2 border-t border-slate-200/70 dark:border-slate-700/60 flex flex-col gap-1">
                  <div class="text-sm font-bold text-indigo-700 dark:text-indigo-300">
                    {{ getQuranVerbMetadata(card.notes)!.persianMeaning || (card.backText || '').split('\n')[0] }}
                  </div>
                  <div v-if="getQuranVerbMetadata(card.notes)!.english" class="text-[11px] text-slate-500 dark:text-slate-400 font-sans dir-ltr text-right">
                    معادل انگلیسی: <span class="font-semibold text-slate-700 dark:text-slate-300">{{ getQuranVerbMetadata(card.notes)!.english }}</span>
                  </div>
                </div>
              </div>

              <div>
                <UButton
                  color="amber"
                  variant="soft"
                  size="xs"
                  icon="i-heroicons-book-open"
                  label="در کدام آیات مرتبط؟"
                  block
                  class="font-semibold shadow-sm justify-center"
                  @click="openVersesModal(card)"
                />
              </div>

              <!-- Aligned Clickable Derivatives Table -->
              <div
                v-if="getCardDerivatives(card.notes).length > 0"
                class="bg-white dark:bg-slate-900 border border-amber-200/70 dark:border-amber-800/40 rounded-xl overflow-hidden flex flex-col"
              >
                <div class="px-2.5 py-1.5 bg-amber-50/80 dark:bg-amber-950/30 border-b border-amber-200/60 dark:border-amber-800/40 flex items-center justify-between text-[11px] font-bold text-amber-900 dark:text-amber-300">
                  <span class="flex items-center gap-1">
                    <UIcon name="i-heroicons-table-cells" class="w-3.5 h-3.5 text-amber-600" />
                    مشتقات این ریشه (کلیک = آیات همان مشتق)
                  </span>
                  <span>{{ toPersianDigits(getCardDerivatives(card.notes).length) }} مورد</span>
                </div>
                <div class="max-h-56 overflow-auto">
                  <table class="w-full text-right border-collapse">
                    <thead class="sticky top-0 z-10 bg-amber-100/95 dark:bg-slate-800 border-b border-amber-200 dark:border-slate-700 text-[10px] font-bold text-amber-950 dark:text-amber-200">
                      <tr>
                        <th class="py-1.5 px-2 text-right w-10 whitespace-nowrap">شماره</th>
                        <th class="py-1.5 px-2 text-right whitespace-nowrap">مشتق شده</th>
                        <th class="py-1.5 px-2 text-right">ترجمه</th>
                        <th class="py-1.5 px-2 text-right">معادل انگلیسی</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-amber-100/80 dark:divide-slate-800">
                      <tr
                        v-for="(derivative, index) in getCardDerivatives(card.notes)"
                        :key="index"
                        class="cursor-pointer hover:bg-amber-50/90 dark:hover:bg-amber-950/30 transition-colors"
                        title="برای مشاهده آیات مربوط به این مشتق کلیک کنید"
                        @click="openVersesModal(card, derivative.arabic)"
                      >
                        <td class="py-1.5 px-2 text-right align-middle whitespace-nowrap">
                          <span class="inline-flex w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 font-bold text-[10px] items-center justify-center">
                            {{ toPersianDigits(index + 1) }}
                          </span>
                        </td>
                        <td class="py-1.5 px-2 text-right align-middle whitespace-nowrap">
                          <span class="font-arabic font-bold text-base text-red-600 dark:text-rose-400 leading-none py-0.5">
                            {{ derivative.arabic }}
                          </span>
                        </td>
                        <td class="py-1.5 px-2 text-right align-middle text-[11px] font-medium text-slate-800 dark:text-slate-100">
                          {{ derivative.persian }}
                        </td>
                        <td class="py-1.5 px-2 text-right align-middle text-[10px] text-slate-500 dark:text-slate-400 font-sans">
                          <span class="inline-block dir-ltr">{{ derivative.english || '-' }}</span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </template>

            <!-- Standard Non-Quran Card Display -->
            <template v-else>
              <!-- Front Text -->
              <div class="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl">
                <span class="text-[10px] text-slate-400 block mb-1">رویه کارت (سؤال):</span>
                <div class="text-sm font-semibold text-slate-900 dark:text-white leading-relaxed whitespace-pre-wrap arabic-text">
                  {{ card.frontText }}
                </div>
              </div>

              <!-- Back Text -->
              <div class="p-3 bg-indigo-50/50 dark:bg-indigo-950/20 rounded-xl border border-indigo-100/50 dark:border-indigo-900/30">
                <span class="text-[10px] text-indigo-400 block mb-1">پشت کارت (پاسخ):</span>
                <div class="text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                  {{ card.backText }}
                </div>
              </div>

              <!-- Extra Notes if any non-empty -->
              <div v-if="formatCardNotes(card.notes)" class="text-xs text-slate-500 bg-slate-100/60 dark:bg-slate-800/20 p-2 rounded-lg">
                <span class="font-medium">توضیحات:</span> {{ formatCardNotes(card.notes) }}
              </div>
            </template>
          </div>

          <!-- History footer -->
          <div class="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
            <div class="flex items-center gap-3">
              <span class="text-emerald-600 font-medium">درست: {{ card.totalCorrectCount }}</span>
              <span class="text-rose-500 font-medium">اشتباه: {{ card.totalIncorrectCount }}</span>
            </div>
            <span>{{ card.isNewCard ? 'کارت جدید' : 'در چرخه مرور' }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Empty State -->
    <div v-else class="flex-1 flex flex-col items-center justify-center py-12 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl my-auto">
      <UIcon :name="searchQuery ? 'i-heroicons-magnifying-glass' : 'i-heroicons-document-text'" class="w-12 h-12 text-slate-300 dark:text-slate-600 mb-3" />
      <h3 class="font-bold text-base text-slate-800 dark:text-slate-200">
        {{ searchQuery ? `کارتی با عبارت «${searchQuery}» یافت نشد` : 'کارتی در این بخش وجود ندارد' }}
      </h3>
      <p class="text-xs text-slate-400 mt-1 mb-4 max-w-md">
        {{ searchQuery ? 'جستجو به صورت دقیق و بدون نیاز به اعراب در هر دو رویه و پشت کارت‌ها، ریشه‌ها و معانی بررسی شد.' : 'می‌توانید به راحتی کارت اضافه کنید یا فایل اکسل بارگذاری نمایید.' }}
      </p>
      <div class="flex items-center justify-center gap-2">
        <UButton v-if="searchQuery" color="gray" size="xs" variant="soft" icon="i-heroicons-x-mark" label="پاک کردن جستجو" @click="searchQuery = ''" />
        <template v-else>
          <UButton color="indigo" size="xs" icon="i-heroicons-plus" label="ساخت کارت دستی" @click="isCreateCardModalOpen = true" />
          <UButton :to="`/import?deckId=${currentDeckId}`" size="xs" color="gray" variant="soft" icon="i-heroicons-arrow-up-tray" label="ورود فایل به این دسته" />
        </template>
      </div>
    </div>

    <!-- Fixed Bottom Pagination Bar -->
    <div
      v-if="paginationInfo.totalPagesCount > 1"
      class="shrink-0 pt-2.5 pb-0.5 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-2"
    >
      <div class="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium">
        نمایش <strong>{{ (currentPageNumber - 1) * currentPageSize + 1 }}</strong> تا <strong>{{ Math.min(currentPageNumber * currentPageSize, paginationInfo.totalCardsCount) }}</strong> از <strong>{{ paginationInfo.totalCardsCount }}</strong> فلش‌کارت
        <span class="text-slate-400 mx-1">|</span>
        <span>صفحه {{ currentPageNumber }} از {{ paginationInfo.totalPagesCount }}</span>
      </div>

      <UPagination
        v-model="currentPageNumber"
        :page-count="currentPageSize"
        :total="paginationInfo.totalCardsCount"
        :max="5"
        size="sm"
      />
    </div>

    <!-- Create Card Modal -->
    <UModal v-model="isCreateCardModalOpen">
      <div class="p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="font-bold text-base text-slate-900 dark:text-white">ایجاد فلش‌کارت جدید</h3>
          <span class="text-xs text-slate-400">ورود مستقیم به جعبه ۱</span>
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">متن روی کارت (سؤال / لغت) *</label>
          <UTextarea
            v-model="newCardForm.frontText"
            placeholder="مثال: عَلِمَ یا Meaning of Spaced Repetition"
            class="w-full"
            :rows="2"
          />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">متن پشت کارت (پاسخ / ترجمه) *</label>
          <UTextarea
            v-model="newCardForm.backText"
            placeholder="پاسخ، معانی، مشتقات و جزئیات..."
            class="w-full"
            :rows="3"
          />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">توضیحات تکمیلی یا مثال (اختیاری)</label>
          <UInput v-model="newCardForm.notes" placeholder="نکات یا مثال کاربردی..." class="w-full" />
        </div>

        <div class="flex items-center justify-between pt-2">
          <UCheckbox
            v-model="shouldKeepFormOpenForContinuousCreation"
            label="فرم برای ساخت سریع کارت‌های بعدی باز بماند"
          />
        </div>

        <div class="flex items-center justify-end gap-2 pt-4">
          <UButton color="gray" variant="ghost" label="بستن" @click="isCreateCardModalOpen = false" />
          <UButton color="indigo" label="ذخیره و ورود به جعبه ۱" :loading="isSubmitting" @click="handleCreateCard" />
        </div>
      </div>
    </UModal>

    <!-- Edit Card Modal -->
    <UModal v-model="isEditCardModalOpen">
      <div class="p-6 space-y-4">
        <h3 class="font-bold text-base text-slate-900 dark:text-white">ویرایش فلش‌کارت</h3>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">متن روی کارت *</label>
          <UTextarea v-model="editCardForm.frontText" class="w-full" :rows="2" />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">متن پشت کارت *</label>
          <UTextarea v-model="editCardForm.backText" class="w-full" :rows="3" />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">توضیحات</label>
          <UInput v-model="editCardForm.notes" class="w-full" />
        </div>

        <div class="flex items-center justify-end gap-2 pt-4">
          <UButton color="gray" variant="ghost" label="انصراف" @click="isEditCardModalOpen = false" />
          <UButton color="indigo" label="بروزرسانی کارت" :loading="isSubmitting" @click="handleUpdateCard" />
        </div>
      </div>
    </UModal>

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
