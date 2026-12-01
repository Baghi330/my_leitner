<script setup lang="ts">
const toast = useToast()
const {
  uepGetDataSearch,
  uepGetDocument,
  uepUpdateDocument,
} = useElpService()

const BOX_ORDINAL_NAMES: Record<number, string> = {
  1: 'جعبه اول',
  2: 'جعبه دوم',
  3: 'جعبه سوم',
  4: 'جعبه چهارم',
  5: 'جعبه پنجم'
}

function mapCardFromHit(hit: any) {
  const src = hit?._source || {}
  const id = src.id || hit?._id || ''
  return {
    id,
    cardId: id,
    deckId: src.deck_id || '',
    frontText: [src.verb || '', src.root ? `ریشه: ${src.root}` : ''].filter(Boolean).join('\n'),
    backText: src.persian_meaning || '',
    currentBox: Number(src.current_box) || 1,
    nextReviewDate: src.next_review_date || null,
    isLearned: Boolean(src.is_learned),
    deck: { id: src.deck_id || '', title: src.deck_title || '' },
  }
}

const { data: boxesData, refresh: refreshBoxes } = await useAsyncData('elp-boxes-summary', async () => {
  const res = await uepGetDataSearch({
    index_key: 'qucard',
    limit: 0,
    aggregations: { deck_id: 50, current_box: 10 },
  })
  const boxNames = ['جعبه اول', 'جعبه دوم', 'جعبه سوم', 'جعبه چهارم', 'جعبه پنجم']
  const intervals = [1, 2, 4, 8, 14]
  const globalCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  for (const b of res?.aggregations?.current_box?.buckets || []) {
    const num = Number(b.key)
    if (num >= 1 && num <= 5) globalCounts[num] = b.doc_count || 0
  }

  const decks = await Promise.all(
    (res?.aggregations?.deck_id?.buckets || []).map(async (bucket: any) => {
      const deckRes = await uepGetDataSearch({
        index_key: 'qucard',
        limit: 1,
        filters: { f_deck: bucket.key },
        aggregations: { current_box: 10 },
      })
      const sampleSrc = deckRes?.hits?.hits?.[0]?._source || {}
      const dCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
      for (const b of deckRes?.aggregations?.current_box?.buckets || []) {
        const num = Number(b.key)
        if (num >= 1 && num <= 5) dCounts[num] = b.doc_count || 0
      }
      return {
        deckId: bucket.key,
        id: bucket.key,
        title: sampleSrc.deck_title || 'دسته فلش‌کارت',
        color: bucket.key.startsWith('5187') ? '#059669' : '#0284c7',
        totalCardsCount: bucket.doc_count || 0,
        dueCardsCount: dCounts[1] || 0,
        boxes: [1, 2, 3, 4, 5].map((boxNumber, idx) => ({
          boxNumber,
          title: boxNames[idx],
          intervalDays: intervals[idx] || 1,
          totalCardsCount: dCounts[boxNumber] || 0,
          dueCardsCount: boxNumber === 1 ? dCounts[1] || 0 : 0,
        })),
      }
    }),
  )

  const globalBoxes = [1, 2, 3, 4, 5].map((boxNumber, idx) => ({
    boxNumber,
    title: boxNames[idx],
    intervalDays: intervals[idx] || 1,
    totalCardsCount: globalCounts[boxNumber] || 0,
    dueCardsCount: boxNumber === 1 ? globalCounts[1] || 0 : 0,
  }))

  return { globalBoxes, boxes: globalBoxes, decks }
})

function getBoxName(boxNumber: number): string {
  return BOX_ORDINAL_NAMES[boxNumber] || `جعبه شماره ${boxNumber}`
}

function toPersianDigits(value: number | string): string {
  const digitsMap = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹']
  return String(value).replace(/[0-9]/g, (digit) => digitsMap[Number(digit)] || digit)
}

function formatNextReviewDate(dateString?: string | null): string {
  if (!dateString) return 'بدون موعد'
  const targetDate = new Date(dateString)
  if (Number.isNaN(targetDate.getTime())) return 'بدون موعد'
  return new Intl.DateTimeFormat('fa-IR', {
    calendar: 'persian',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(targetDate)
}

const globalBoxesList = computed(() => boxesData.value?.globalBoxes || boxesData.value?.boxes || [])
const decksBoxesList = computed(() => boxesData.value?.decks || [])

const totalCardsOverall = computed(() => {
  return globalBoxesList.value.reduce((accumulator: number, singleBox: any) => accumulator + (singleBox.totalCardsCount || 0), 0)
})

const totalDueOverall = computed(() => {
  return globalBoxesList.value.reduce((accumulator: number, singleBox: any) => accumulator + (singleBox.dueCardsCount || 0), 0)
})

function scrollToSection(sectionElementId: string): void {
  if (typeof document !== 'undefined') {
    const targetElement = document.getElementById(sectionElementId)
    if (targetElement) {
      targetElement.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }
}

// Reset Box Modal State
const isResetModalOpen = ref(false)
const targetBoxForReset = ref<any | null>(null)
const targetDeckForReset = ref<{ deckId?: string; title?: string } | null>(null)
const isResettingBox = ref(false)

function openResetConfirmModal(box: any, deckInfo?: { deckId?: string; title?: string }): void {
  targetBoxForReset.value = box
  targetDeckForReset.value = deckInfo || null
  isResetModalOpen.value = true
}

async function handleConfirmResetBox(): Promise<void> {
  if (!targetBoxForReset.value) return

  isResettingBox.value = true
  try {
    const requestPayload: { sourceBox: number; deckId?: string } = {
      sourceBox: targetBoxForReset.value.boxNumber
    }
    if (targetDeckForReset.value?.deckId) {
      requestPayload.deckId = targetDeckForReset.value.deckId
    }

    const filters: Record<string, any> = { f_box: targetBoxForReset.value.boxNumber }
    if (targetDeckForReset.value?.deckId) filters.f_deck = targetDeckForReset.value.deckId
    const res = await uepGetDataSearch({ index_key: 'qucard', filters, limit: 500 })
    const nowIso = new Date().toISOString()
    let resetCardsCount = 0
    for (const h of res?.hits?.hits || []) {
      const id = h._id || h._source?.id
      if (!id) continue
      await uepUpdateDocument(id, { ...h._source, current_box: 1, next_review_date: nowIso, is_learned: false, updated_at: nowIso }, 'qucard', false)
      resetCardsCount += 1
    }
    const resetResult = { resetCardsCount }

    const deckContextTitle = targetDeckForReset.value?.title
      ? `از دسته «${targetDeckForReset.value.title}»`
      : 'از تمامی دسته‌ها'

    toast.add({
      title: 'بازنشانی انجام شد',
      description: `تمامی ${toPersianDigits(resetResult.resetCardsCount || targetBoxForReset.value.totalCardsCount)} کارت موجود در ${getBoxName(targetBoxForReset.value.boxNumber)} ${deckContextTitle} با موفقیت به جعبه اول بازگردانده شدند.`,
      color: 'green'
    })

    isResetModalOpen.value = false
    targetBoxForReset.value = null
    targetDeckForReset.value = null
    await refreshBoxes()
  } catch (error: any) {
    toast.add({
      title: 'خطا در بازنشانی',
      description: error.data?.statusMessage || 'عملیات ریست جعبه با خطا مواجه شد.',
      color: 'red'
    })
  } finally {
    isResettingBox.value = false
  }
}

// Detailed Box Cards Modal
const selectedBoxForModal = ref<any | null>(null)
const selectedDeckForModal = ref<{ deckId?: string; title?: string } | null>(null)
const isBoxCardsModalOpen = ref(false)
const modalCardsList = ref<any[]>([])
const isLoadingModalCards = ref(false)

const boxTargetOptions = [
  { label: 'جعبه اول', value: 1 },
  { label: 'جعبه دوم', value: 2 },
  { label: 'جعبه سوم', value: 3 },
  { label: 'جعبه چهارم', value: 4 },
  { label: 'جعبه پنجم', value: 5 }
]

async function openBoxCards(box: any, deckInfo?: { deckId?: string; title?: string }): Promise<void> {
  selectedBoxForModal.value = box
  selectedDeckForModal.value = deckInfo || null
  isBoxCardsModalOpen.value = true
  isLoadingModalCards.value = true
  modalCardsList.value = []

  try {
    const filters: Record<string, any> = { f_box: box.boxNumber }
    if (deckInfo?.deckId) filters.f_deck = deckInfo.deckId
    const fetchedResponse = await uepGetDataSearch({
      index_key: 'qucard',
      filters,
      sortKey: 'freq_desc',
      offset: 0,
      limit: 60,
    })
    modalCardsList.value = (fetchedResponse?.hits?.hits || []).map(mapCardFromHit)
  } catch {
    modalCardsList.value = box.cardsSample || []
  } finally {
    isLoadingModalCards.value = false
  }
}

const movingCardId = ref<string | null>(null)

async function handleMoveCardFromModal(cardId: string, targetBoxNumber: number): Promise<void> {
  if (selectedBoxForModal.value?.boxNumber === targetBoxNumber) return

  movingCardId.value = cardId
  try {
    const docRes = await uepGetDocument(cardId, 'qucard')
    const existing = docRes?.source || docRes?._source || {}
    const intervals = [1, 2, 4, 8, 14]
    const days = targetBoxNumber === 1 ? 0 : intervals[targetBoxNumber - 1] || 1
    await uepUpdateDocument(
      cardId,
      {
        ...existing,
        current_box: targetBoxNumber,
        next_review_date: new Date(Date.now() + days * 86400000).toISOString(),
        is_learned: targetBoxNumber === 5,
        is_new_card: false,
        updated_at: new Date().toISOString(),
      },
      'qucard',
      false,
    )

    toast.add({
      title: 'انتقال موفق',
      description: `کارت با موفقیت به ${getBoxName(targetBoxNumber)} منتقل شد.`,
      color: 'green'
    })

    modalCardsList.value = modalCardsList.value.filter((singleCard) => singleCard.id !== cardId)
    if (selectedBoxForModal.value) {
      selectedBoxForModal.value.totalCardsCount = Math.max(0, selectedBoxForModal.value.totalCardsCount - 1)
    }

    await refreshBoxes()
  } catch (error: any) {
    toast.add({
      title: 'خطا در انتقال',
      description: error.data?.statusMessage || 'خطا در جابجایی کارت.',
      color: 'red'
    })
  } finally {
    movingCardId.value = null
  }
}
</script>

<template>
  <div class="w-full space-y-8 max-w-7xl mx-auto pb-16">
    <!-- Main Top Header -->
    <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
      <div>
        <h2 class="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
          <UIcon name="i-heroicons-squares-2x2" class="w-7 h-7 text-indigo-600" />
          <span>نمایش گرافیکی ۵ جعبه لایتنر</span>
        </h2>
        <p class="text-xs text-slate-500 mt-1">
          مدیریت مسیر تثبیت حافظه به صورت تفکیک‌شده برای کل کارت‌ها و تک‌تک دسته‌ها.
        </p>
      </div>

      <div class="flex items-center gap-2 w-full sm:w-auto">
        <UButton
          to="/study"
          color="indigo"
          icon="i-heroicons-play"
          label="مرور کلی همه دسته‌ها"
          class="font-bold shadow-md"
        />
      </div>
    </div>

    <!-- Quick Jump Navigation Bar -->
    <div class="sticky top-0 z-20 -mx-2 px-2 py-2 bg-slate-50/90 dark:bg-slate-950/90 backdrop-blur-md rounded-2xl border border-slate-200/80 dark:border-slate-800/80 flex items-center gap-2 overflow-x-auto shadow-2xs">
      <span class="text-xs text-slate-400 font-medium shrink-0 ml-1">دسترسی سریع:</span>

      <button
        type="button"
        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-2xs hover:border-indigo-400 shrink-0"
        @click="scrollToSection('section-global-boxes')"
      >
        <UIcon name="i-heroicons-globe-alt" class="w-4 h-4 text-indigo-600" />
        <span>کل کلمات (همه دسته‌ها)</span>
        <span class="px-1.5 py-0.2 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-600 text-[10px] font-mono">
          {{ toPersianDigits(totalCardsOverall) }}
        </span>
      </button>

      <button
        v-for="deckItem in decksBoxesList"
        :key="deckItem.deckId"
        type="button"
        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-2xs hover:border-indigo-400 shrink-0"
        @click="scrollToSection(`section-deck-${deckItem.deckId}`)"
      >
        <span
          class="w-2.5 h-2.5 rounded-full shrink-0"
          :style="{ backgroundColor: deckItem.color || '#6366f1' }"
        />
        <span>{{ deckItem.title }}</span>
        <span class="px-1.5 py-0.2 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-mono">
          {{ toPersianDigits(deckItem.totalCardsCount) }}
        </span>
      </button>
    </div>

    <!-- ======================================================== -->
    <!-- SECTION 1: GLOBAL LEITNER BOXES (ALL CARDS COMBINED)     -->
    <!-- ======================================================== -->
    <div
      id="section-global-boxes"
      class="bg-white dark:bg-slate-900 border-2 border-indigo-100 dark:border-indigo-950/60 rounded-3xl p-5 sm:p-7 shadow-xs space-y-5"
    >
      <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 flex items-center justify-center border border-indigo-100 dark:border-indigo-900/40 shrink-0">
            <UIcon name="i-heroicons-rectangle-stack" class="w-5 h-5" />
          </div>
          <div>
            <div class="flex items-center gap-2">
              <h3 class="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white">
                جعبه لایتنر کلی (همه دسته‌ها)
              </h3>
              <span class="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold text-xs">
                مجموع: {{ toPersianDigits(totalCardsOverall) }} کارت
              </span>
            </div>
            <p class="text-xs text-slate-400 mt-0.5">
              نمای سراسری پیشرفت تمامی واژگان در تمام دسته‌های فعال سامانه.
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2 self-end sm:self-center">
          <UButton
            to="/study/all"
            color="indigo"
            size="xs"
            icon="i-heroicons-play"
            label="مطالعه سراسری همه کارت‌ها"
            class="font-semibold shadow-xs"
          />
        </div>
      </div>

      <div class="text-xs text-indigo-600 dark:text-indigo-400 font-medium">
        قانون حرکت: پاسخ صحیح = صعود به جعبه بعدی | پاسخ غلط = بازگشت به جعبه اول
      </div>

      <!-- 5 Boxes Graphical Flow (Global) -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div
          v-for="box in globalBoxesList"
          :key="box.boxNumber"
          class="rounded-2xl border p-4 flex flex-col justify-between transition-all hover:shadow-md cursor-pointer relative"
          :class="[
            box.boxNumber === 1 ? 'border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20' :
            box.boxNumber === 2 ? 'border-cyan-200 dark:border-cyan-900 bg-cyan-50/40 dark:bg-cyan-950/20' :
            box.boxNumber === 3 ? 'border-purple-200 dark:border-purple-900 bg-purple-50/40 dark:bg-purple-950/20' :
            box.boxNumber === 4 ? 'border-pink-200 dark:border-pink-900 bg-pink-50/40 dark:bg-pink-950/20' :
            'border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20'
          ]"
          @click="openBoxCards(box)"
        >
          <div>
            <div class="flex items-center justify-between mb-2">
              <span class="text-xs font-bold" :style="{ color: box.color }">
                {{ getBoxName(box.boxNumber) }}
              </span>
              <span class="text-[10px] px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 text-slate-500 font-medium shadow-2xs">
                هر {{ toPersianDigits(box.intervalDays) }} روز
              </span>
            </div>

            <div class="my-3">
              <div class="text-3xl font-black text-slate-900 dark:text-white">
                {{ toPersianDigits(box.totalCardsCount) }}
              </div>
              <span class="text-[11px] text-slate-400">کارت فعال</span>
            </div>
          </div>

          <div class="pt-3 border-t border-slate-200/60 dark:border-slate-800/60 space-y-1.5 text-xs">
            <div class="flex items-center justify-between text-indigo-600 dark:text-indigo-400 font-medium">
              <span>آماده مرور:</span>
              <span>{{ toPersianDigits(box.dueCardsCount) }}</span>
            </div>
            <div class="flex items-center justify-between text-rose-500 font-medium">
              <span>عقب‌افتاده:</span>
              <span>{{ toPersianDigits(box.overdueCardsCount) }}</span>
            </div>
            <div class="flex items-center justify-between text-[11px] text-slate-400 pt-1">
              <span>نزدیک‌ترین موعد:</span>
              <span>{{ formatNextReviewDate(box.earliestNextReviewDate) }}</span>
            </div>

            <div class="pt-2 space-y-1.5">
              <UButton
                :to="`/study/all?box=${box.boxNumber}`"
                size="2xs"
                color="indigo"
                variant="soft"
                block
                label="مطالعه این جعبه"
                :disabled="box.dueCardsCount === 0"
                @click.stop
              />

              <UButton
                v-if="box.boxNumber > 1"
                size="2xs"
                color="red"
                variant="ghost"
                block
                icon="i-heroicons-arrow-uturn-left"
                label="ریست به جعبه اول"
                :disabled="box.totalCardsCount === 0"
                class="hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 font-medium"
                @click.stop="openResetConfirmModal(box)"
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ======================================================== -->
    <!-- SECTION 2+: PER-DECK LEITNER BOXES (DYNAMICALLY LOADED)  -->
    <!-- ======================================================== -->
    <div
      v-for="deckSection in decksBoxesList"
      :id="`section-deck-${deckSection.deckId}`"
      :key="deckSection.deckId"
      class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 shadow-xs space-y-5 transition-all hover:border-slate-300 dark:hover:border-slate-700"
    >
      <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div class="flex items-center gap-3">
          <div
            class="w-10 h-10 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-xs"
            :style="{ backgroundColor: deckSection.color || '#6366f1' }"
          >
            <UIcon name="i-heroicons-folder-open" class="w-5 h-5" />
          </div>
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <h3 class="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white">
                جعبه لایتنر دسته «{{ deckSection.title }}»
              </h3>
              <span
                class="px-2.5 py-0.5 rounded-full text-xs font-bold border"
                :style="{
                  backgroundColor: `${deckSection.color}15`,
                  color: deckSection.color,
                  borderColor: `${deckSection.color}40`
                }"
              >
                {{ toPersianDigits(deckSection.totalCardsCount) }} کارت
              </span>
              <span
                v-if="deckSection.dueCardsCount > 0"
                class="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 font-bold text-xs border border-amber-200/70"
              >
                {{ toPersianDigits(deckSection.dueCardsCount) }} آماده مرور
              </span>
            </div>
            <p class="text-xs text-slate-400 mt-0.5">
              چرخه یادگیری و مرور کارت‌ها صرفاً متعلق به دسته {{ deckSection.title }}.
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2 self-end sm:self-center">
          <UButton
            :to="`/decks/${deckSection.deckId}`"
            color="gray"
            variant="ghost"
            size="xs"
            icon="i-heroicons-queue-list"
            label="مشاهده کارت‌ها"
          />
          <UButton
            :to="`/study/${deckSection.deckId}`"
            color="indigo"
            size="xs"
            icon="i-heroicons-play"
            :label="`مرور دسته (${toPersianDigits(deckSection.dueCardsCount)})`"
            class="font-semibold shadow-xs"
          />
        </div>
      </div>

      <!-- 5 Boxes Graphical Flow for this specific Deck -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div
          v-for="box in deckSection.boxes"
          :key="box.boxNumber"
          class="rounded-2xl border p-4 flex flex-col justify-between transition-all hover:shadow-md cursor-pointer relative"
          :class="[
            box.boxNumber === 1 ? 'border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20' :
            box.boxNumber === 2 ? 'border-cyan-200 dark:border-cyan-900 bg-cyan-50/40 dark:bg-cyan-950/20' :
            box.boxNumber === 3 ? 'border-purple-200 dark:border-purple-900 bg-purple-50/40 dark:bg-purple-950/20' :
            box.boxNumber === 4 ? 'border-pink-200 dark:border-pink-900 bg-pink-50/40 dark:bg-pink-950/20' :
            'border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20'
          ]"
          @click="openBoxCards(box, { deckId: deckSection.deckId, title: deckSection.title })"
        >
          <div>
            <div class="flex items-center justify-between mb-2">
              <span class="text-xs font-bold" :style="{ color: box.color }">
                {{ getBoxName(box.boxNumber) }}
              </span>
              <span class="text-[10px] px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 text-slate-500 font-medium shadow-2xs">
                هر {{ toPersianDigits(box.intervalDays) }} روز
              </span>
            </div>

            <div class="my-3">
              <div class="text-3xl font-black text-slate-900 dark:text-white">
                {{ toPersianDigits(box.totalCardsCount) }}
              </div>
              <span class="text-[11px] text-slate-400">کارت در {{ deckSection.title }}</span>
            </div>
          </div>

          <div class="pt-3 border-t border-slate-200/60 dark:border-slate-800/60 space-y-1.5 text-xs">
            <div class="flex items-center justify-between text-indigo-600 dark:text-indigo-400 font-medium">
              <span>آماده مرور:</span>
              <span>{{ toPersianDigits(box.dueCardsCount) }}</span>
            </div>
            <div class="flex items-center justify-between text-rose-500 font-medium">
              <span>عقب‌افتاده:</span>
              <span>{{ toPersianDigits(box.overdueCardsCount) }}</span>
            </div>
            <div class="flex items-center justify-between text-[11px] text-slate-400 pt-1">
              <span>نزدیک‌ترین موعد:</span>
              <span>{{ formatNextReviewDate(box.earliestNextReviewDate) }}</span>
            </div>

            <div class="pt-2 space-y-1.5">
              <UButton
                :to="`/study/${deckSection.deckId}?box=${box.boxNumber}`"
                size="2xs"
                color="indigo"
                variant="soft"
                block
                label="مطالعه این جعبه"
                :disabled="box.dueCardsCount === 0"
                @click.stop
              />

              <UButton
                v-if="box.boxNumber > 1"
                size="2xs"
                color="red"
                variant="ghost"
                block
                icon="i-heroicons-arrow-uturn-left"
                label="ریست به جعبه اول"
                :disabled="box.totalCardsCount === 0"
                class="hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 font-medium"
                @click.stop="openResetConfirmModal(box, { deckId: deckSection.deckId, title: deckSection.title })"
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ======================================================== -->
    <!-- DETAILED CARDS MODAL FOR INSPECTION & MOVING             -->
    <!-- ======================================================== -->
    <UModal v-model="isBoxCardsModalOpen" :ui="{ width: 'sm:max-w-2xl' }">
      <div v-if="selectedBoxForModal" class="p-5 sm:p-6 space-y-4">
        <div class="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
          <div>
            <h3 class="font-bold text-base text-slate-900 dark:text-white">
              کارت‌های موجود در {{ getBoxName(selectedBoxForModal.boxNumber) }}
              <span v-if="selectedDeckForModal?.title" class="text-indigo-600 font-semibold text-sm">
                ({{ selectedDeckForModal.title }})
              </span>
            </h3>
            <p class="text-xs text-slate-400">فاصله مرور: هر {{ toPersianDigits(selectedBoxForModal.intervalDays) }} روز یکبار</p>
          </div>
          <span class="text-sm font-bold text-indigo-600 dark:text-indigo-400">
            {{ toPersianDigits(selectedBoxForModal.totalCardsCount) }} کارت
          </span>
        </div>

        <div v-if="isLoadingModalCards" class="text-center py-8 text-xs text-slate-400 flex flex-col items-center gap-2">
          <UIcon name="i-heroicons-arrow-path" class="w-6 h-6 animate-spin text-indigo-600" />
          <span>در حال دریافت کارت‌های این جعبه...</span>
        </div>

        <div v-else-if="modalCardsList.length > 0" class="space-y-2.5 max-h-96 overflow-y-auto pr-1">
          <div
            v-for="cardItem in modalCardsList"
            :key="cardItem.id"
            class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div class="space-y-1 flex-1 min-w-0">
              <div class="font-bold text-slate-900 dark:text-white arabic-text truncate text-sm">
                {{ cardItem.frontText }}
              </div>
              <div class="text-slate-500 dark:text-slate-400 line-clamp-2 text-xs">
                {{ cardItem.backText }}
              </div>
              <div v-if="cardItem.deckTitle" class="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium">
                دسته: {{ cardItem.deckTitle }}
              </div>
            </div>

            <!-- Single Card Box Move in Modal -->
            <div class="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
              <span class="text-[11px] text-slate-400">انتقال:</span>
              <div class="flex items-center gap-1">
                <button
                  v-for="targetBoxOpt in boxTargetOptions"
                  :key="targetBoxOpt.value"
                  type="button"
                  class="px-2 py-1 rounded text-[11px] font-semibold transition-colors"
                  :class="[
                    targetBoxOpt.value === selectedBoxForModal.boxNumber
                      ? 'bg-indigo-600 text-white cursor-default'
                      : 'bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-slate-600 border border-slate-200 dark:border-slate-600'
                  ]"
                  :disabled="targetBoxOpt.value === selectedBoxForModal.boxNumber || movingCardId === cardItem.id"
                  @click="handleMoveCardFromModal(cardItem.id, targetBoxOpt.value)"
                >
                  {{ targetBoxOpt.label }}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div v-else class="text-center py-8 text-xs text-slate-400">
          هنوز کارتی در این جعبه قرار نگرفته است.
        </div>

        <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <UButton
            v-if="selectedBoxForModal.boxNumber > 1 && selectedBoxForModal.totalCardsCount > 0"
            color="red"
            variant="soft"
            size="xs"
            icon="i-heroicons-arrow-uturn-left"
            label="ریست این جعبه به جعبه اول"
            @click="isBoxCardsModalOpen = false; openResetConfirmModal(selectedBoxForModal, selectedDeckForModal)"
          />
          <div v-else />

          <div class="flex items-center gap-2">
            <UButton color="gray" variant="ghost" size="xs" label="بستن" @click="isBoxCardsModalOpen = false" />
            <UButton
              :to="selectedDeckForModal?.deckId ? `/study/${selectedDeckForModal.deckId}?box=${selectedBoxForModal.boxNumber}` : `/study/all?box=${selectedBoxForModal.boxNumber}`"
              color="indigo"
              size="xs"
              label="مطالعه کارت‌های آماده"
              :disabled="selectedBoxForModal.dueCardsCount === 0"
            />
          </div>
        </div>
      </div>
    </UModal>

    <!-- ======================================================== -->
    <!-- RESET BOX CONFIRMATION MODAL                             -->
    <!-- ======================================================== -->
    <UModal v-model="isResetModalOpen">
      <div v-if="targetBoxForReset" class="p-6 space-y-4">
        <div class="flex items-center gap-3 text-rose-600">
          <UIcon name="i-heroicons-exclamation-triangle" class="w-8 h-8 shrink-0 text-rose-500" />
          <div>
            <h3 class="font-bold text-base text-slate-900 dark:text-white">
              هشدار بازنشانی (ریست) به جعبه اول
            </h3>
            <p class="text-xs text-slate-500 mt-0.5">
              آیا از انتقال کارت‌های این جعبه به جعبه اول مطمئن هستید؟
            </p>
          </div>
        </div>

        <div class="p-4 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 rounded-xl text-xs text-rose-800 dark:text-rose-200 leading-relaxed space-y-1">
          <p>
            با تأیید شما، تمامی <strong>{{ toPersianDigits(targetBoxForReset.totalCardsCount) }}</strong> کارت موجود در <strong>{{ getBoxName(targetBoxForReset.boxNumber) }}</strong>
            <template v-if="targetDeckForReset?.title">
              از دسته «<strong>{{ targetDeckForReset.title }}</strong>»
            </template>
            <template v-else>
              (از تمامی دسته‌ها)
            </template>
            به <strong>جعبه اول</strong> بازگردانده می‌شوند.
          </p>
          <p class="text-[11px] text-slate-500 dark:text-slate-400">
            توجه: کارت‌ها از دسته‌شان حذف نمی‌شوند و فقط مرحله یادگیری آن‌ها از جعبه اول دوباره آغاز می‌گردد.
          </p>
        </div>

        <div class="flex items-center justify-end gap-2 pt-2">
          <UButton
            color="gray"
            variant="ghost"
            label="انصراف"
            :disabled="isResettingBox"
            @click="isResetModalOpen = false"
          />
          <UButton
            color="red"
            :loading="isResettingBox"
            icon="i-heroicons-arrow-uturn-left"
            label="بله، بازنشانی به جعبه اول"
            @click="handleConfirmResetBox"
          />
        </div>
      </div>
    </UModal>
  </div>
</template>
