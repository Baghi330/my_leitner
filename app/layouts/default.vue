<script setup lang="ts">
const colorMode = useColorMode()
const router = useRouter()
const currentRoute = useRoute()

const { data: authData, refresh: refreshAuth } = await useFetch('/api/auth/me')

const isAuthenticatedUser = computed(() => Boolean(authData.value?.authenticated))
const currentUserName = computed(() => authData.value?.user?.name || 'کاربر مهمان')

const isDarkMode = computed({
  get: () => colorMode.value === 'dark',
  set: (val: boolean) => {
    colorMode.preference = val ? 'dark' : 'light'
  }
})

function toggleColorTheme(): void {
  colorMode.preference = colorMode.value === 'dark' ? 'light' : 'dark'
}

async function handleUserLogout(): Promise<void> {
  await $fetch('/api/auth/logout', { method: 'POST' })
  await refreshAuth()
  router.push('/login')
}

const navigationItemsList = [
  { label: 'داشبورد', to: '/dashboard', icon: 'i-heroicons-home' },
  { label: 'جعبه‌ها', to: '/boxes', icon: 'i-heroicons-squares-2x2' },
  { label: 'مطالعه', to: '/study', icon: 'i-heroicons-academic-cap' },
  { label: 'بازی', to: '/games', icon: 'i-heroicons-puzzle-piece' },
  { label: 'دسته‌ها', to: '/decks', icon: 'i-heroicons-folder' },
  { label: 'ورود اکسل', to: '/import', icon: 'i-heroicons-arrow-up-tray' },
  { label: 'آمار', to: '/analytics', icon: 'i-heroicons-chart-bar' },
  { label: 'تنظیمات', to: '/settings', icon: 'i-heroicons-cog-6-tooth' }
]

const mobileBottomNavigationList = [
  { label: 'خانه', to: '/dashboard', icon: 'i-heroicons-home' },
  { label: 'جعبه‌ها', to: '/boxes', icon: 'i-heroicons-squares-2x2' },
  { label: 'مطالعه', to: '/study', icon: 'i-heroicons-academic-cap' },
  { label: 'کارت‌ها', to: '/decks', icon: 'i-heroicons-folder' },
  { label: 'پروفایل', to: '/settings', icon: 'i-heroicons-user' }
]
</script>

<template>
  <div class="h-screen h-[100dvh] flex flex-col md:flex-row text-slate-800 dark:text-slate-100 overflow-hidden">
    <!-- Desktop Sidebar (Fixed Full Height) -->
    <aside class="hidden md:flex flex-col w-64 h-full border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shrink-0 shadow-sm overflow-y-auto">
      <div class="flex items-center gap-3 px-2 py-3 mb-6">
        <div class="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
          <UIcon name="i-heroicons-sparkles" class="w-6 h-6" />
        </div>
        <div>
          <h1 class="font-bold text-base text-slate-900 dark:text-white">لایتنر هوشمند</h1>
          <p class="text-xs text-slate-400">یادگیری با تکرار فاصله‌دار</p>
        </div>
      </div>

      <!-- Navigation links -->
      <nav class="flex-1 space-y-1">
        <NuxtLink
          v-for="navItem in navigationItemsList"
          :key="navItem.to"
          :to="navItem.to"
          class="flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium text-sm transition-all duration-200"
          :class="[
            currentRoute.path === navItem.to
              ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-semibold'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
          ]"
        >
          <UIcon :name="navItem.icon" class="w-5 h-5 shrink-0" />
          <span>{{ navItem.label }}</span>
        </NuxtLink>
      </nav>

      <!-- Sidebar Footer -->
      <div class="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
        <div class="flex items-center justify-between px-2 py-1">
          <span class="text-xs text-slate-500">حالت تیره</span>
          <UButton
            :icon="isDarkMode ? 'i-heroicons-moon' : 'i-heroicons-sun'"
            color="gray"
            variant="ghost"
            size="xs"
            @click="toggleColorTheme"
          />
        </div>

        <div v-if="isAuthenticatedUser" class="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
          <div class="truncate text-xs">
            <p class="font-medium text-slate-800 dark:text-slate-200 truncate">{{ currentUserName }}</p>
            <p class="text-slate-400 text-[10px]">حساب کاربری</p>
          </div>
          <UButton
            icon="i-heroicons-arrow-left-on-rectangle"
            color="red"
            variant="ghost"
            size="xs"
            title="خروج"
            @click="handleUserLogout"
          />
        </div>
      </div>
    </aside>

    <!-- Main Container -->
    <div class="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
      <!-- Mobile Top Bar (Fixed Header) -->
      <header class="md:hidden shrink-0 flex items-center justify-between px-4 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 z-30 shadow-xs">
        <div class="flex items-center gap-2">
          <div class="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white">
            <UIcon name="i-heroicons-sparkles" class="w-5 h-5" />
          </div>
          <span class="font-bold text-sm">جعبه لایتنر</span>
        </div>

        <div class="flex items-center gap-1">
          <UButton
            to="/import"
            icon="i-heroicons-arrow-up-tray"
            color="indigo"
            variant="soft"
            size="xs"
            label="اکسل"
          />
          <UButton
            :icon="isDarkMode ? 'i-heroicons-moon' : 'i-heroicons-sun'"
            color="gray"
            variant="ghost"
            size="xs"
            @click="toggleColorTheme"
          />
          <UButton
            v-if="isAuthenticatedUser"
            icon="i-heroicons-arrow-left-on-rectangle"
            color="red"
            variant="ghost"
            size="xs"
            @click="handleUserLogout"
          />
        </div>
      </header>

      <!-- Content Area (Scroll Container) -->
      <main id="main-content-scroll-container" class="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 md:p-8 flex flex-col w-full">
        <slot />
      </main>

      <!-- Mobile Bottom Navigation Bar (Fixed Footer) -->
      <nav class="md:hidden shrink-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 z-40 px-2 py-1 shadow-lg">
        <div class="flex items-center justify-around">
          <NuxtLink
            v-for="bottomItem in mobileBottomNavigationList"
            :key="bottomItem.to"
            :to="bottomItem.to"
            class="flex flex-col items-center justify-center py-1 px-2 rounded-lg text-[11px] transition-all duration-150"
            :class="[
              currentRoute.path === bottomItem.to
                ? 'text-indigo-600 dark:text-indigo-400 font-bold scale-105'
                : 'text-slate-500 dark:text-slate-400'
            ]"
          >
            <UIcon :name="bottomItem.icon" class="w-5 h-5 mb-0.5" />
            <span>{{ bottomItem.label }}</span>
          </NuxtLink>
        </div>
      </nav>
    </div>
  </div>
</template>
