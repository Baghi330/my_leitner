<script setup lang="ts">
const { data: analyticsData } = await useFetch('/api/analytics/summary')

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
</script>

<template>
  <div class="w-full space-y-6 max-w-6xl mx-auto">
    <!-- Header -->
    <div>
      <h2 class="text-xl sm:text-2xl font-bold">آمار و گزارش پیشرفت یادگیری</h2>
      <p class="text-xs text-slate-500 mt-1">تحلیل روند مطالعه، عملکرد حافظه و نمودار فعالیت روزانه.</p>
    </div>

    <!-- Top Key Metrics Cards -->
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
        <div class="flex items-center justify-between text-indigo-500 mb-2">
          <span class="text-xs text-slate-500 font-medium">کل فلش‌کارت‌ها</span>
          <UIcon name="i-heroicons-layers" class="w-5 h-5 text-indigo-500" />
        </div>
        <div class="text-2xl font-black">{{ summary.totalCardsCount }}</div>
        <span class="text-[11px] text-slate-400">کارت در سامانه</span>
      </div>

      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
        <div class="flex items-center justify-between text-emerald-500 mb-2">
          <span class="text-xs text-slate-500 font-medium">نرخ موفقیت</span>
          <UIcon name="i-heroicons-check-circle" class="w-5 h-5 text-emerald-500" />
        </div>
        <div class="text-2xl font-black text-emerald-600">{{ summary.successRatePercentage }}%</div>
        <span class="text-[11px] text-slate-400">پاسخ‌های صحیح</span>
      </div>

      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
        <div class="flex items-center justify-between text-amber-500 mb-2">
          <span class="text-xs text-slate-500 font-medium">زنجیره پیوسته</span>
          <UIcon name="i-heroicons-fire" class="w-5 h-5 text-amber-500" />
        </div>
        <div class="text-2xl font-black text-amber-600">{{ summary.streakDaysCount }} روز</div>
        <span class="text-[11px] text-slate-400">بدون وقفه</span>
      </div>

      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
        <div class="flex items-center justify-between text-purple-500 mb-2">
          <span class="text-xs text-slate-500 font-medium">یادگرفته‌شده</span>
          <UIcon name="i-heroicons-academic-cap" class="w-5 h-5 text-purple-500" />
        </div>
        <div class="text-2xl font-black text-purple-600">{{ summary.learnedCardsCount }}</div>
        <span class="text-[11px] text-slate-400">جعبه ۵ لایتنر</span>
      </div>
    </div>

    <!-- Daily Activity Bar Chart Visual -->
    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
          <UIcon name="i-heroicons-chart-bar" class="w-5 h-5 text-indigo-600" />
          <span>فعالیت مرور در ۷ روز گذشته</span>
        </h3>
        <span class="text-xs text-slate-400">تفکیک پاسخ‌های درست و اشتباه</span>
      </div>

      <div class="pt-6 pb-2">
        <div class="h-44 flex items-end justify-between gap-2 sm:gap-4 px-2">
          <div
            v-for="dayItem in summary.dailyActivity"
            :key="dayItem.date"
            class="flex-1 flex flex-col items-center gap-2 h-full justify-end group"
          >
            <div class="text-[10px] text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity">
              {{ dayItem.totalReviews }}
            </div>

            <!-- Stacked Bar -->
            <div class="w-full max-w-[36px] bg-slate-100 dark:bg-slate-800 rounded-t-xl overflow-hidden flex flex-col-reverse justify-start transition-all"
              :style="{ height: `${Math.min(100, Math.max(12, dayItem.totalReviews * 12))}%` }"
            >
              <div
                class="w-full bg-emerald-500 transition-all"
                :style="{ height: `${dayItem.totalReviews > 0 ? (dayItem.correctCount / dayItem.totalReviews) * 100 : 0}%` }"
                title="درست"
              />
              <div
                class="w-full bg-rose-500 transition-all"
                :style="{ height: `${dayItem.totalReviews > 0 ? (dayItem.incorrectCount / dayItem.totalReviews) * 100 : 0}%` }"
                title="اشتباه"
              />
            </div>

            <span class="text-[11px] text-slate-500 font-medium">{{ dayItem.label }}</span>
          </div>
        </div>
      </div>

      <div class="flex items-center justify-center gap-6 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
        <div class="flex items-center gap-2">
          <span class="w-3 h-3 rounded-full bg-emerald-500" />
          <span class="text-slate-600 dark:text-slate-300">پاسخ‌های صحیح</span>
        </div>
        <div class="flex items-center gap-2">
          <span class="w-3 h-3 rounded-full bg-rose-500" />
          <span class="text-slate-600 dark:text-slate-300">پاسخ‌های نادرست</span>
        </div>
      </div>
    </div>

    <!-- Boxes Distribution Breakdown -->
    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-4">
      <h3 class="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
        <UIcon name="i-heroicons-squares-2x2" class="w-5 h-5 text-indigo-600" />
        <span>توزیع درصد کارت‌ها در جعبه‌ها</span>
      </h3>

      <div class="space-y-3">
        <div
          v-for="boxIndex in [1, 2, 3, 4, 5]"
          :key="boxIndex"
          class="space-y-1 text-xs"
        >
          <div class="flex items-center justify-between text-slate-600 dark:text-slate-300">
            <span>جعبه شماره {{ boxIndex }}</span>
            <span class="font-bold">
              {{ summary.boxDistribution[boxIndex] || 0 }} کارت
              ({{ summary.totalCardsCount > 0 ? Math.round(((summary.boxDistribution[boxIndex] || 0) / summary.totalCardsCount) * 100) : 0 }}%)
            </span>
          </div>

          <div class="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
            <div
              class="h-full rounded-full transition-all duration-500"
              :class="[
                boxIndex === 1 ? 'bg-blue-500' :
                boxIndex === 2 ? 'bg-cyan-500' :
                boxIndex === 3 ? 'bg-purple-500' :
                boxIndex === 4 ? 'bg-pink-500' :
                'bg-emerald-500'
              ]"
              :style="{ width: `${summary.totalCardsCount > 0 ? ((summary.boxDistribution[boxIndex] || 0) / summary.totalCardsCount) * 100 : 0}%` }"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
