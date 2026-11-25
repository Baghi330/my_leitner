<script setup lang="ts">
import dayjs from 'dayjs'

const { data: boxesData, refresh: refreshBoxes } = await useFetch('/api/study/boxes')

const selectedBoxForModal = ref<any | null>(null)
const isBoxCardsModalOpen = ref(false)

const boxesList = computed(() => boxesData.value?.boxes || [])

function openBoxCards(box: any): void {
  selectedBoxForModal.value = box
  isBoxCardsModalOpen.value = true
}

function formatNextReviewDate(dateString?: string | null): string {
  if (!dateString) return 'بدون موعد'
  return dayjs(dateString).format('YYYY/MM/DD')
}
</script>

<template>
  <div class="w-full space-y-6 max-w-7xl mx-auto">
    <!-- Header -->
    <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
      <div>
        <h2 class="text-xl sm:text-2xl font-bold">نمایش گرافیکی ۵ جعبه لایتنر</h2>
        <p class="text-xs text-slate-500 mt-1">مسیر حرکت کارت‌ها از یادگیری اولیه تا تثبیت در حافظه بلندمدت.</p>
      </div>

      <UButton
        to="/study"
        color="indigo"
        icon="i-heroicons-play"
        label="شروع مرور روزانه"
      />
    </div>

    <!-- Graphical Pipeline Path -->
    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 shadow-xs">
      <div class="flex items-center justify-between mb-4">
        <h3 class="font-bold text-sm text-slate-700 dark:text-slate-300">مسیر پیشرفت کارت‌ها</h3>
        <span class="text-xs text-indigo-600 font-medium">پاسخ صحیح = صعود | پاسخ غلط = بازگشت به جعبه ۱</span>
      </div>

      <!-- Desktop Pathway Flow -->
      <div class="grid grid-cols-1 sm:grid-cols-5 gap-3">
        <div
          v-for="box in boxesList"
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
              <span class="text-xs font-bold" :style="{ color: box.color }">جعبه {{ box.boxNumber }}</span>
              <span class="text-[10px] px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 text-slate-500 font-medium shadow-2xs">
                هر {{ box.intervalDays }} روز
              </span>
            </div>

            <div class="my-3">
              <div class="text-3xl font-black text-slate-900 dark:text-white">
                {{ box.totalCardsCount }}
              </div>
              <span class="text-[11px] text-slate-400">کارت فعال</span>
            </div>
          </div>

          <div class="pt-3 border-t border-slate-200/60 dark:border-slate-800/60 space-y-1.5 text-xs">
            <div class="flex items-center justify-between text-indigo-600 dark:text-indigo-400 font-medium">
              <span>آماده مرور:</span>
              <span>{{ box.dueCardsCount }}</span>
            </div>
            <div class="flex items-center justify-between text-rose-500 font-medium">
              <span>عقب‌افتاده:</span>
              <span>{{ box.overdueCardsCount }}</span>
            </div>
            <div class="flex items-center justify-between text-[11px] text-slate-400 pt-1">
              <span>نزدیک‌ترین موعد:</span>
              <span>{{ formatNextReviewDate(box.earliestNextReviewDate) }}</span>
            </div>

            <div class="pt-2">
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
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Detailed Box Modal for Inspection -->
    <UModal v-model="isBoxCardsModalOpen">
      <div v-if="selectedBoxForModal" class="p-6 space-y-4">
        <div class="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
          <div>
            <h3 class="font-bold text-base text-slate-900 dark:text-white">
              کارت‌های نمونه در {{ selectedBoxForModal.title }}
            </h3>
            <p class="text-xs text-slate-400">فاصله مرور: هر {{ selectedBoxForModal.intervalDays }} روز</p>
          </div>
          <span class="text-sm font-bold text-indigo-600">
            کل کارت‌ها: {{ selectedBoxForModal.totalCardsCount }}
          </span>
        </div>

        <div v-if="selectedBoxForModal.cardsSample?.length > 0" class="space-y-2 max-h-80 overflow-y-auto">
          <div
            v-for="sampleCard in selectedBoxForModal.cardsSample"
            :key="sampleCard.id"
            class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 text-xs space-y-1"
          >
            <div class="font-bold text-slate-900 dark:text-white arabic-text">
              {{ sampleCard.frontText }}
            </div>
            <div class="text-slate-500 dark:text-slate-400">
              {{ sampleCard.backText }}
            </div>
          </div>
        </div>
        <div v-else class="text-center py-6 text-xs text-slate-400">
          هنوز کارتی در این جعبه قرار نگرفته است.
        </div>

        <div class="flex items-center justify-end gap-2 pt-2">
          <UButton color="gray" variant="ghost" label="بستن" @click="isBoxCardsModalOpen = false" />
          <UButton
            :to="`/study/all?box=${selectedBoxForModal.boxNumber}`"
            color="indigo"
            label="مطالعه کارت‌های آماده این جعبه"
            :disabled="selectedBoxForModal.dueCardsCount === 0"
          />
        </div>
      </div>
    </UModal>
  </div>
</template>
