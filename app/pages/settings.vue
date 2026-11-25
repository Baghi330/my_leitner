<script setup lang="ts">
const colorMode = useColorMode()
const toast = useToast()

const { data: settingsData, refresh: refreshSettings } = await useFetch('/api/settings')
const { data: authData } = await useFetch('/api/auth/me')

const isSubmitting = ref(false)

const dailyNewCardsLimitOptions = [
  { label: 'بدون محدودیت (مطالعه تمام کارت‌ها)', value: 0 },
  { label: '۵ کارت جدید در روز', value: 5 },
  { label: '۱۰ کارت جدید در روز', value: 10 },
  { label: '۲۰ کارت جدید در روز', value: 20 },
  { label: '۵۰ کارت جدید در روز', value: 50 },
  { label: '۱۰۰ کارت جدید در روز', value: 100 }
]

const totalBoxCountOptions = [
  { label: '۳ جعبه (یادگیری سریع)', value: 3 },
  { label: '۴ جعبه', value: 4 },
  { label: '۵ جعبه (استاندارد لایتنر)', value: 5 },
  { label: '۶ جعبه', value: 6 },
  { label: '۷ جعبه (یادگیری بسیار عمیق)', value: 7 }
]

const settingsForm = ref({
  dailyNewCardsLimit: 10,
  totalBoxCount: 5,
  boxIntervalsDays: '1,2,4,7,14',
  soundEnabled: true,
  animationEnabled: true,
  theme: 'system'
})

watchEffect(() => {
  if (settingsData.value?.settings) {
    const s = settingsData.value.settings
    settingsForm.value = {
      dailyNewCardsLimit: s.dailyNewCardsLimit,
      totalBoxCount: s.totalBoxCount,
      boxIntervalsDays: s.boxIntervalsDays,
      soundEnabled: s.soundEnabled,
      animationEnabled: s.animationEnabled,
      theme: s.theme
    }
  }
})

const selectedThemeMode = computed({
  get: () => colorMode.preference,
  set: (val: string) => {
    colorMode.preference = val
    settingsForm.value.theme = val
  }
})

const themeOptions = [
  { label: 'پیروی از تم سیستم', value: 'system' },
  { label: 'حالت روشن (Light)', value: 'light' },
  { label: 'حالت تیره (Dark)', value: 'dark' }
]

async function handleSaveSettings(): Promise<void> {
  isSubmitting.value = true

  try {
    await $fetch('/api/settings', {
      method: 'PUT',
      body: settingsForm.value
    })

    toast.add({
      title: 'موفقیت‌آمیز',
      description: 'تنظیمات سامانه ذخیره شدند.',
      color: 'green'
    })

    await refreshSettings()
  } catch (error: any) {
    toast.add({
      title: 'خطا در ذخیره‌سازی',
      description: error.data?.statusMessage || 'خطایی رخ داد.',
      color: 'red'
    })
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <div class="w-full space-y-6 max-w-4xl mx-auto">
    <!-- Header -->
    <div>
      <h2 class="text-xl sm:text-2xl font-bold">تنظیمات سامانه لایتنر</h2>
      <p class="text-xs text-slate-500 mt-1">شخصی‌سازی چرخه یادگیری، فواصل مرور و ظاهر برنامه.</p>
    </div>

    <!-- User Profile Card -->
    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex items-center justify-between">
      <div class="flex items-center gap-3">
        <div class="w-12 h-12 rounded-2xl bg-indigo-600 flex items-center justify-center text-white font-bold text-lg">
          {{ (authData?.user?.name || 'ک')[0] }}
        </div>
        <div>
          <h3 class="font-bold text-sm text-slate-900 dark:text-white">{{ authData?.user?.name || 'کاربر گرامی' }}</h3>
          <p class="text-xs text-slate-400">{{ authData?.user?.email || 'بدون ایمیل' }}</p>
        </div>
      </div>

      <span class="text-xs text-emerald-600 font-semibold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40">
        حساب فعال
      </span>
    </div>

    <!-- Leitner Engine Settings -->
    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-5">
      <h3 class="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2 border-b pb-3 border-slate-100 dark:border-slate-800">
        <UIcon name="i-heroicons-adjustments-horizontal" class="w-5 h-5 text-indigo-600" />
        <span>موتور زمان‌بندی و فواصل جعبه‌ها</span>
      </h3>

      <!-- Daily New Cards Limit (USelect) -->
      <div class="space-y-1">
        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">
          تعداد کارت‌های جدید روزانه
        </label>
        <USelect
          v-model="settingsForm.dailyNewCardsLimit"
          :options="dailyNewCardsLimitOptions"
          option-attribute="label"
          value-attribute="value"
          class="w-full"
        />
        <p class="text-[11px] text-slate-400">
          سایر کارت‌های جدید در صف انتظار باقی می‌مانند تا از فشار یادگیری جلوگیری شود.
        </p>
      </div>

      <!-- Total Boxes Count (USelect) -->
      <div class="space-y-1">
        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">
          تعداد جعبه‌های لایتنر
        </label>
        <USelect
          v-model="settingsForm.totalBoxCount"
          :options="totalBoxCountOptions"
          option-attribute="label"
          value-attribute="value"
          class="w-full"
        />
      </div>

      <!-- Intervals Config in Days -->
      <div class="space-y-1">
        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">
          فاصله مرور هر جعبه (به روز - جدا شده با کاما)
        </label>
        <UInput
          v-model="settingsForm.boxIntervalsDays"
          placeholder="1,2,4,7,14"
          class="w-full"
        />
        <p class="text-[11px] text-slate-400">
          فاصله مرور جعبه اول، دوم، سوم، چهارم و پنجم به ترتیب به روز.
        </p>
      </div>
    </div>

    <!-- Appearance & Interaction Settings -->
    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-5">
      <h3 class="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2 border-b pb-3 border-slate-100 dark:border-slate-800">
        <UIcon name="i-heroicons-paint-brush" class="w-5 h-5 text-indigo-600" />
        <span>پوسته و تعامل کاربری</span>
      </h3>

      <!-- Theme Select (USelect) -->
      <div class="space-y-1">
        <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">
          حالت رنگی سامانه
        </label>
        <USelect
          v-model="selectedThemeMode"
          :options="themeOptions"
          option-attribute="label"
          value-attribute="value"
          class="w-full"
        />
      </div>

      <!-- Animations toggle -->
      <div class="pt-2">
        <UCheckbox
          v-model="settingsForm.animationEnabled"
          label="انیمیشن چرخش سه‌بعدی کارت‌ها فعال باشد"
        />
      </div>
    </div>

    <!-- Save Button -->
    <div class="flex justify-end pt-2">
      <UButton
        size="lg"
        color="indigo"
        icon="i-heroicons-check"
        :loading="isSubmitting"
        label="ذخیره تنظیمات"
        @click="handleSaveSettings"
      />
    </div>
  </div>
</template>
