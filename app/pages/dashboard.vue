<script setup lang="ts">
const router = useRouter()
const { uepGetDataSearch } = useElpService()

const KNOWN_DECKS: Record<string, { title: string; description: string; color: string; icon: string }> = {
  '51873082-db0a-43fb-a5d0-01539c889b32': {
    title: 'اسماء قران',
    description: 'مجموعه کامل اسماء قرآن کریم با ریشه، تعداد تکرار، معانی دقیق فارسی، مشتقات و آیات مرتبط',
    color: '#059669',
    icon: 'layers',
  },
  'aace8e6a-9ebc-4bf9-b2b5-07ec3d38da35': {
    title: 'افعال قرآن',
    description: 'مجموعه کامل ۱۴۷۵ فعل قرآن کریم با ریشه، تعداد تکرار، معانی دقیق فارسی و آیات مرتبط',
    color: '#0284c7',
    icon: 'book-open',
  },
}

const { data: analyticsData, refresh: refreshAnalytics } = await useAsyncData('elp-dashboard-analytics', async () => {
  const [aggRes, reviewedRes] = await Promise.all([
    uepGetDataSearch({
      index_key: 'qucard',
      limit: 0,
      aggregations: { deck_id: 50, current_box: 10, is_learned: 5, is_new_card: 5 },
    }),
    uepGetDataSearch({
      index_key: 'qucard',
      limit: 200,
      filters: { f_new: "false" },
    }),
  ])

  const totalCardsCount = aggRes?.hits?.total?.value || 0
  const learnedBucket = (aggRes?.aggregations?.is_learned?.buckets || []).find(
    (b: any) => b.key_as_string === 'true' || b.key === 1 || b.key === true,
  )
  const newBucket = (aggRes?.aggregations?.is_new_card?.buckets || []).find(
    (b: any) => b.key_as_string === 'true' || b.key === 1 || b.key === true,
  )
  const learnedCardsCount = learnedBucket?.doc_count || 0
  const newCardsCount = newBucket?.doc_count || 0
  const readyForReviewTodayCount = Math.max(0, totalCardsCount - learnedCardsCount)
  const learningCardsCount = Math.max(0, totalCardsCount - learnedCardsCount - newCardsCount)

  const boxDistribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  for (const b of aggRes?.aggregations?.current_box?.buckets || []) {
    const num = Number(b.key)
    if (num >= 1 && num <= 5) boxDistribution[num] = b.doc_count || 0
  }

  let totalCorrect = 0
  let totalIncorrect = 0
  for (const h of reviewedRes?.hits?.hits || []) {
    totalCorrect += Number(h?._source?.total_correct_count) || 0
    totalIncorrect += Number(h?._source?.total_incorrect_count) || 0
  }
  const totalReviews = totalCorrect + totalIncorrect
  const successRatePercentage = totalReviews > 0 ? Math.round((totalCorrect / totalReviews) * 100) : 100
  const overallProgressPercentage = totalCardsCount > 0 ? Math.round((learnedCardsCount / totalCardsCount) * 100) : 0

  const decks = await Promise.all(
    (aggRes?.aggregations?.deck_id?.buckets || []).map(async (b: any) => {
      const deckRes = await uepGetDataSearch({
        index_key: 'qucard',
        limit: 1,
        filters: { f_deck: b.key },
        aggregations: { is_learned: 5 },
      })
      const sampleSrc = deckRes?.hits?.hits?.[0]?._source || {}
      const known = KNOWN_DECKS[b.key] || { title: 'دسته فلش‌کارت', description: '', color: '#0284c7', icon: 'layers' }
      const dLearnedBucket = (deckRes?.aggregations?.is_learned?.buckets || []).find(
        (lb: any) => lb.key_as_string === 'true' || lb.key === 1 || lb.key === true,
      )
      const dLearned = dLearnedBucket?.doc_count || 0
      const dTotal = b.doc_count || 0
      return {
        id: b.key,
        title: sampleSrc.deck_title || known.title,
        description: known.description,
        color: known.color,
        icon: known.icon,
        totalCardsCount: dTotal,
        learnedCardsCount: dLearned,
        dueCardsCount: Math.max(0, dTotal - dLearned),
      }
    }),
  )

  return {
    totalCardsCount,
    readyForReviewTodayCount,
    newCardsCount,
    learnedCardsCount,
    learningCardsCount,
    overdueCardsCount: readyForReviewTodayCount,
    overallProgressPercentage,
    successRatePercentage,
    streakDaysCount: totalReviews > 0 ? 1 : 0,
    boxDistribution,
    dailyActivity: [],
    decks,
  }
})
const decksData = computed(() => ({ decks: analyticsData.value?.decks || [] }))

const BOX_ORDINAL_NAMES = ['جعبه اول', 'جعبه دوم', 'جعبه سوم', 'جعبه چهارم', 'جعبه پنجم']

const summary = computed(() => analyticsData.value || {
  totalCardsCount: 0,
  readyForReviewTodayCount: 0,
  newCardsCount: 0,
  learnedCardsCount: 0,
  learningCardsCount: 0,
  overdueCardsCount: 0,
  overallProgressPercentage: 0,
  successRatePercentage: 100,
  streakDaysCount: 0,
  boxDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  dailyActivity: []
})

const hasCardsForStudyToday = computed(() => (summary.value.readyForReviewTodayCount || 0) > 0)

function navigateToStudySession(): void {
  router.push('/study')
}
</script>

<template>
  <div class="w-full space-y-6 max-w-7xl mx-auto">
    <!-- Highlight Banner: Review Time -->
    <div
      class="rounded-2xl p-5 sm:p-7 shadow-sm transition-all relative overflow-hidden"
      :class="[
        hasCardsForStudyToday
          ? 'bg-gradient-to-r from-indigo-600 via-indigo-700 to-purple-700 text-white shadow-indigo-500/20 shadow-lg'
          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
      ]"
    >
      <div class="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div class="space-y-2">
          <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold backdrop-blur-md"
            :class="hasCardsForStudyToday ? 'bg-white/20 text-white' : 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300'"
          >
            <UIcon name="i-heroicons-clock" class="w-4 h-4" />
            <span>مرور روزانه لایتنر</span>
          </div>

          <h2 class="text-xl sm:text-2xl font-bold tracking-tight">
            {{ hasCardsForStudyToday ? 'امروز وقت مرور کارت‌هاست!' : 'آفرین! کارت‌های امروز مرور شده‌اند' }}
          </h2>

          <p class="text-xs sm:text-sm" :class="hasCardsForStudyToday ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'">
            {{ hasCardsForStudyToday
              ? `شما ${summary.readyForReviewTodayCount} کارت آماده برای تثبیت در حافظه بلندمدت دارید.`
              : 'برای امروز کارت معوقه‌ای ندارید. می‌توانید کارت جدید بسازید یا فایل اکسل وارد کنید.'
            }}
          </p>
        </div>

        <div class="flex items-center gap-3 w-full sm:w-auto">
          <UButton
            v-if="hasCardsForStudyToday"
            size="xl"
            color="white"
            class="w-full sm:w-auto text-indigo-700 font-bold justify-center shadow-md hover:bg-slate-50"
            icon="i-heroicons-play"
            @click="navigateToStudySession"
          >
            شروع مطالعه ({{ summary.readyForReviewTodayCount }} کارت)
          </UButton>
          <UButton
            v-else
            to="/decks"
            size="lg"
            color="indigo"
            class="w-full sm:w-auto justify-center"
            icon="i-heroicons-folder-open"
          >
            مشاهده دسته‌ها
          </UButton>
        </div>
      </div>
    </div>

    <!-- Streak & Quick Metrics Row -->
    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      <!-- Streak -->
      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
        <div class="flex items-center justify-between text-amber-500 mb-2">
          <span class="text-xs font-medium text-slate-500">زنجیره (Streak)</span>
          <UIcon name="i-heroicons-fire" class="w-5 h-5 text-amber-500 animate-pulse" />
        </div>
        <div>
          <div class="text-2xl font-extrabold text-slate-900 dark:text-white">{{ summary.streakDaysCount }} روز</div>
          <span class="text-[11px] text-slate-400">مطالعه پیوسته</span>
        </div>
      </div>

      <!-- Total Cards -->
      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
        <div class="flex items-center justify-between text-indigo-500 mb-2">
          <span class="text-xs font-medium text-slate-500">کل کارت‌ها</span>
          <UIcon name="i-heroicons-layers" class="w-5 h-5 text-indigo-500" />
        </div>
        <div>
          <div class="text-2xl font-extrabold text-slate-900 dark:text-white">{{ summary.totalCardsCount }}</div>
          <span class="text-[11px] text-slate-400">فلش‌کارت ثبت شده</span>
        </div>
      </div>

      <!-- New Cards -->
      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
        <div class="flex items-center justify-between text-blue-500 mb-2">
          <span class="text-xs font-medium text-slate-500">کارت‌های جدید</span>
          <UIcon name="i-heroicons-sparkles" class="w-5 h-5 text-blue-500" />
        </div>
        <div>
          <div class="text-2xl font-extrabold text-slate-900 dark:text-white">{{ summary.newCardsCount }}</div>
          <span class="text-[11px] text-slate-400">در انتظار ورود به چرخه</span>
        </div>
      </div>

      <!-- In Learning -->
      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
        <div class="flex items-center justify-between text-purple-500 mb-2">
          <span class="text-xs font-medium text-slate-500">در حال یادگیری</span>
          <UIcon name="i-heroicons-arrow-path" class="w-5 h-5 text-purple-500" />
        </div>
        <div>
          <div class="text-2xl font-extrabold text-slate-900 dark:text-white">{{ summary.learningCardsCount }}</div>
          <span class="text-[11px] text-slate-400">در جعبه‌های اول تا چهارم</span>
        </div>
      </div>

      <!-- Learned Cards -->
      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
        <div class="flex items-center justify-between text-emerald-500 mb-2">
          <span class="text-xs font-medium text-slate-500">یادگرفته‌شده</span>
          <UIcon name="i-heroicons-check-badge" class="w-5 h-5 text-emerald-500" />
        </div>
        <div>
          <div class="text-2xl font-extrabold text-slate-900 dark:text-white">{{ summary.learnedCardsCount }}</div>
          <span class="text-[11px] text-slate-400">تثبیت در حافظه</span>
        </div>
      </div>

      <!-- Overdue Cards -->
      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
        <div class="flex items-center justify-between text-rose-500 mb-2">
          <span class="text-xs font-medium text-slate-500">عقب‌افتاده</span>
          <UIcon name="i-heroicons-exclamation-triangle" class="w-5 h-5 text-rose-500" />
        </div>
        <div>
          <div class="text-2xl font-extrabold text-slate-900 dark:text-white">{{ summary.overdueCardsCount }}</div>
          <span class="text-[11px] text-slate-400">نیاز به مرور فوری</span>
        </div>
      </div>
    </div>

    <!-- Leitner 5 Boxes Distribution & Progress -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <!-- 5 Boxes Status -->
      <div class="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
        <div class="flex items-center justify-between mb-4">
          <h3 class="font-bold text-base flex items-center gap-2">
            <UIcon name="i-heroicons-squares-2x2" class="w-5 h-5 text-indigo-600" />
            <span>توزیع کارت‌ها در ۵ جعبه لایتنر</span>
          </h3>
          <UButton to="/boxes" variant="ghost" color="indigo" size="xs" label="مشاهده همه جعبه‌ها" />
        </div>

        <div class="grid grid-cols-5 gap-2 sm:gap-3">
          <div
            v-for="boxIndex in [1, 2, 3, 4, 5]"
            :key="boxIndex"
            class="flex flex-col items-center justify-center p-3 rounded-xl border border-slate-200 dark:border-slate-800 transition-all hover:border-indigo-400"
            :class="[
              boxIndex === 1 ? 'bg-blue-50/50 dark:bg-blue-950/20' :
              boxIndex === 2 ? 'bg-cyan-50/50 dark:bg-cyan-950/20' :
              boxIndex === 3 ? 'bg-purple-50/50 dark:bg-purple-950/20' :
              boxIndex === 4 ? 'bg-pink-50/50 dark:bg-pink-950/20' :
              'bg-emerald-50/50 dark:bg-emerald-950/20'
            ]"
          >
            <span class="text-[11px] font-medium text-slate-500">{{ BOX_ORDINAL_NAMES[boxIndex - 1] }}</span>
            <span class="text-lg sm:text-xl font-bold my-1 text-slate-900 dark:text-white">
              {{ summary.boxDistribution[boxIndex] || 0 }}
            </span>
            <span class="text-[10px] text-slate-400">کارت</span>
          </div>
        </div>

        <!-- Overall Progress Bar -->
        <div class="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
          <div class="flex items-center justify-between text-xs mb-2">
            <span class="font-medium text-slate-600 dark:text-slate-300">درصد یادگیری کل کارت‌ها</span>
            <span class="font-bold text-indigo-600">{{ summary.overallProgressPercentage }}%</span>
          </div>
          <div class="w-full bg-slate-100 dark:bg-slate-800 h-3 rounded-full overflow-hidden">
            <div
              class="h-full bg-gradient-to-l from-indigo-500 to-emerald-500 rounded-full transition-all duration-500"
              :style="{ width: `${summary.overallProgressPercentage}%` }"
            />
          </div>
        </div>
      </div>

      <!-- Quick Actions / Fast Excel Import -->
      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
        <div>
          <h3 class="font-bold text-base mb-3 flex items-center gap-2">
            <UIcon name="i-heroicons-bolt" class="w-5 h-5 text-amber-500" />
            <span>عملیات سریع</span>
          </h3>
          <p class="text-xs text-slate-500 leading-relaxed mb-4">
            می‌توانید فایل‌های اکسل حاوی لغات، اصطلاحات یا آیات را با یک کلیک وارد سامانه کنید.
          </p>

          <div class="space-y-2">
            <UButton
              to="/import"
              block
              color="indigo"
              variant="outline"
              icon="i-heroicons-arrow-up-tray"
              class="justify-start py-2.5"
            >
              ورود فایل Excel و CSV
            </UButton>
            <UButton
              to="/decks"
              block
              color="gray"
              variant="ghost"
              icon="i-heroicons-plus-circle"
              class="justify-start py-2.5"
            >
              افزودن دسته جدید
            </UButton>
          </div>
        </div>

        <div class="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span>نرخ درستی پاسخ‌ها:</span>
          <span class="font-bold text-emerald-600">{{ summary.successRatePercentage }}%</span>
        </div>
      </div>
    </div>

    <!-- Decks List Section -->
    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
      <div class="flex items-center justify-between mb-4">
        <h3 class="font-bold text-base flex items-center gap-2">
          <UIcon name="i-heroicons-folder" class="w-5 h-5 text-indigo-600" />
          <span>دسته‌های فلش‌کارت</span>
        </h3>
        <UButton to="/decks" variant="link" color="indigo" size="xs" label="مدیریت همه دسته‌ها" />
      </div>

      <div v-if="decksData?.decks?.length" class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        <div
          v-for="deck in decksData.decks.slice(0, 3)"
          :key="deck.id"
          class="border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between hover:shadow-sm transition-all"
        >
          <div>
            <div class="flex items-center gap-2 mb-2">
              <span class="w-3 h-3 rounded-full" :style="{ backgroundColor: deck.color }" />
              <h4 class="font-bold text-sm truncate">{{ deck.title }}</h4>
            </div>
            <p class="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mb-3">
              {{ deck.description || 'بدون توضیح' }}
            </p>
          </div>

          <div class="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
            <span class="text-slate-500">{{ deck.totalCardsCount }} کارت</span>
            <UButton
              :to="`/study/${deck.id}`"
              size="2xs"
              color="indigo"
              variant="soft"
              label="مطالعه این دسته"
            />
          </div>
        </div>
      </div>
      <div v-else class="text-center py-6 text-xs text-slate-400">
        هنوز دسته‌ای ایجاد نکرده‌اید.
      </div>
    </div>
  </div>
</template>
