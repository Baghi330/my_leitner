<script setup lang="ts">
definePageMeta({
  layout: false
})

const router = useRouter()
const toast = useToast()

const isRegisterMode = ref(false)
const isLoading = ref(false)

const userFullName = ref('')
const userEmailAddress = ref('')
const userPassword = ref('')

async function handleAuthenticationSubmit(): Promise<void> {
  if (!userEmailAddress.value || !userPassword.value) {
    toast.add({
      title: 'خطا',
      description: 'لطفاً تمامی فیلدهای الزامی را پر کنید.',
      color: 'red'
    })
    return
  }

  isLoading.value = true

  try {
    const apiEndpoint = isRegisterMode.value ? '/api/auth/register' : '/api/auth/login'
    const requestPayload = isRegisterMode.value
      ? { name: userFullName.value, email: userEmailAddress.value, password: userPassword.value }
      : { email: userEmailAddress.value, password: userPassword.value }

    await $fetch(apiEndpoint, {
      method: 'POST',
      body: requestPayload
    })

    toast.add({
      title: 'موفقیت‌آمیز',
      description: isRegisterMode.value ? 'ثبت‌نام با موفقیت انجام شد.' : 'با موفقیت وارد شدید.',
      color: 'green'
    })

    router.push('/dashboard')
  } catch (error: any) {
    const errorMessage = error.data?.statusMessage || error.message || 'خطایی در ارتباط با سرور رخ داد.'
    toast.add({
      title: 'خطا در ورود',
      description: errorMessage,
      color: 'red'
    })
  } finally {
    isLoading.value = false
  }
}
</script>

<template>
  <div class="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-indigo-50 via-slate-50 to-purple-50 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950">
    <div class="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8">
      <div class="text-center mb-6">
        <div class="w-14 h-14 mx-auto rounded-2xl bg-indigo-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/25 mb-3">
          <UIcon name="i-heroicons-sparkles" class="w-8 h-8" />
        </div>
        <h2 class="text-xl font-bold text-slate-900 dark:text-white">سامانه لایتنر هوشمند</h2>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">یادگیری آسان، ماندگار و فاصله‌دار</p>
      </div>

      <!-- Tab Buttons -->
      <div class="grid grid-cols-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl mb-6">
        <button
          type="button"
          class="py-2 text-xs font-semibold rounded-lg transition-all"
          :class="[!isRegisterMode ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-800']"
          @click="isRegisterMode = false"
        >
          ورود به حساب
        </button>
        <button
          type="button"
          class="py-2 text-xs font-semibold rounded-lg transition-all"
          :class="[isRegisterMode ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-800']"
          @click="isRegisterMode = true"
        >
          ثبت‌نام جدید
        </button>
      </div>

      <form class="space-y-4" @submit.prevent="handleAuthenticationSubmit">
        <div v-if="isRegisterMode" class="space-y-1">
          <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">نام و نام خانوادگی</label>
          <UInput
            v-model="userFullName"
            icon="i-heroicons-user"
            placeholder="مثال: علی محمدی"
            size="md"
            class="w-full"
          />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">آدرس ایمیل</label>
          <UInput
            v-model="userEmailAddress"
            type="email"
            icon="i-heroicons-envelope"
            placeholder="you@example.com"
            size="md"
            class="w-full"
            required
          />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">رمز عبور</label>
          <UInput
            v-model="userPassword"
            type="password"
            icon="i-heroicons-lock-closed"
            placeholder="حداقل ۶ کاراکتر"
            size="md"
            class="w-full"
            required
          />
        </div>

        <UButton
          type="submit"
          block
          color="indigo"
          size="lg"
          :loading="isLoading"
          class="mt-2"
        >
          {{ isRegisterMode ? 'ایجاد حساب کاربری' : 'ورود به سامانه' }}
        </UButton>
      </form>
    </div>
  </div>
</template>
