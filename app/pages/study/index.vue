<script setup lang="ts">
const router = useRouter()
const { data: sessionData, refresh: refreshSession } = await useFetch('/api/study/session')
const { data: decksData } = await useFetch('/api/decks')

function startGlobalStudy(): void {
  router.push('/study/all')
}

function startDeckStudy(deckId: string): void {
  router.push(`/study/${deckId}`)
}
</script>

<template>
  <div class="w-full space-y-6 max-w-5xl mx-auto">
    <div class="text-center py-4">
      <h2 class="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mb-2">جلسه مطالعه لایتنر</h2>
      <p class="text-xs sm:text-sm text-slate-500">کارت‌های آماده مرور را با الگوریتم تکرار فاصله‌دار مرور کنید.</p>
    </div>

    <!-- Global Study Card -->
    <div class="bg-gradient-to-br from-indigo-600 via-indigo-700 to-purple-800 rounded-3xl p-6 sm:p-8 text-white shadow-xl shadow-indigo-500/20 flex flex-col sm:flex-row items-center justify-between gap-6">
      <div class="space-y-2 text-center sm:text-right">
        <span class="inline-block px-3 py-1 rounded-full bg-white/20 text-xs font-semibold backdrop-blur-md">
          مطالعه جامع
        </span>
        <h3 class="text-xl sm:text-2xl font-bold">مرور تمام کارت‌های امروز</h3>
        <p class="text-xs sm:text-sm text-indigo-100 max-w-md">
          مجموعاً {{ sessionData?.totalSessionCardsCount || 0 }} فلش‌کارت آماده مطالعه دارید (شامل کارت‌های موعد رسیده و کارت‌های جدید).
        </p>
      </div>

      <UButton
        size="xl"
        color="white"
        class="text-indigo-700 font-bold px-8 shadow-lg shrink-0"
        icon="i-heroicons-play"
        :disabled="!sessionData?.totalSessionCardsCount"
        @click="startGlobalStudy"
      >
        شروع مطالعه همه ({{ sessionData?.totalSessionCardsCount || 0 }})
      </UButton>
    </div>

    <!-- Study by Deck -->
    <div class="space-y-4 pt-4">
      <h3 class="font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
        <UIcon name="i-heroicons-folder" class="w-5 h-5 text-indigo-600" />
        <span>یا مطالعه تفکیکی بر اساس دسته</span>
      </h3>

      <div v-if="decksData?.decks?.length" class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div
          v-for="deck in decksData.decks"
          :key="deck.id"
          class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex items-center justify-between gap-3 hover:border-indigo-400 transition-all"
        >
          <div class="flex items-center gap-3 truncate">
            <span class="w-4 h-4 rounded-full shrink-0" :style="{ backgroundColor: deck.color }" />
            <div class="truncate">
              <h4 class="font-bold text-sm truncate">{{ deck.title }}</h4>
              <p class="text-[11px] text-slate-400">آماده مرور: {{ deck.dueCardsCount }} از {{ deck.totalCardsCount }}</p>
            </div>
          </div>

          <UButton
            size="sm"
            color="indigo"
            variant="soft"
            icon="i-heroicons-play"
            :disabled="deck.totalCardsCount === 0"
            @click="startDeckStudy(deck.id)"
          >
            مطالعه
          </UButton>
        </div>
      </div>
    </div>
  </div>
</template>
