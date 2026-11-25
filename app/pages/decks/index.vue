<script setup lang="ts">
const toast = useToast()
const { data: decksData, refresh: refreshDecks, status: decksFetchStatus } = await useFetch('/api/decks')

const isCreateModalOpen = ref(false)
const isEditModalOpen = ref(false)
const isSubmitting = ref(false)

const searchQuery = ref('')
const selectedSortOption = ref('newest')

const sortOptionsList = [
  { label: 'جدیدترین', value: 'newest' },
  { label: 'بیشترین کارت', value: 'most_cards' },
  { label: 'بیشترین آماده مرور', value: 'most_due' }
]

const newDeckForm = ref({
  title: '',
  description: '',
  color: '#4f46e5'
})

const editingDeckId = ref<string | null>(null)
const editDeckForm = ref({
  title: '',
  description: '',
  color: '#4f46e5'
})

const colorPalette = [
  '#4f46e5', // Indigo
  '#2563eb', // Blue
  '#0d9488', // Teal
  '#059669', // Emerald
  '#d97706', // Amber
  '#dc2626', // Red
  '#7c3aed', // Purple
  '#db2777'  // Pink
]

const filteredDecksList = computed(() => {
  const decksList = [...(decksData.value?.decks || [])]

  let result = decksList
  if (searchQuery.value.trim()) {
    const query = searchQuery.value.trim().toLowerCase()
    result = result.filter(d => d.title.toLowerCase().includes(query) || (d.description || '').toLowerCase().includes(query))
  }

  if (selectedSortOption.value === 'most_cards') {
    result.sort((a, b) => b.totalCardsCount - a.totalCardsCount)
  } else if (selectedSortOption.value === 'most_due') {
    result.sort((a, b) => b.dueCardsCount - a.dueCardsCount)
  }

  return result
})

async function handleCreateDeck(): Promise<void> {
  if (!newDeckForm.value.title.trim()) {
    toast.add({ title: 'خطا', description: 'نام دسته الزامی است.', color: 'red' })
    return
  }

  isSubmitting.value = true
  try {
    await $fetch('/api/decks', {
      method: 'POST',
      body: newDeckForm.value
    })
    toast.add({ title: 'موفقیت‌آمیز', description: 'دسته جدید ساخته شد.', color: 'green' })
    newDeckForm.value = { title: '', description: '', color: '#4f46e5' }
    isCreateModalOpen.value = false
    await refreshDecks()
  } catch (error: any) {
    toast.add({ title: 'خطا', description: error.data?.statusMessage || 'خطا در ثبت دسته.', color: 'red' })
  } finally {
    isSubmitting.value = false
  }
}

function openEditModal(deck: any): void {
  editingDeckId.value = deck.id
  editDeckForm.value = {
    title: deck.title,
    description: deck.description || '',
    color: deck.color || '#4f46e5'
  }
  isEditModalOpen.value = true
}

async function handleUpdateDeck(): Promise<void> {
  if (!editingDeckId.value || !editDeckForm.value.title.trim()) {
    return
  }

  isSubmitting.value = true
  try {
    await $fetch(`/api/decks/${editingDeckId.value}`, {
      method: 'PUT',
      body: editDeckForm.value
    })
    toast.add({ title: 'موفقیت‌آمیز', description: 'دسته با موفقیت ویرایش شد.', color: 'green' })
    isEditModalOpen.value = false
    await refreshDecks()
  } catch (error: any) {
    toast.add({ title: 'خطا', description: error.data?.statusMessage || 'خطا در ویرایش دسته.', color: 'red' })
  } finally {
    isSubmitting.value = false
  }
}

async function handleDeleteDeck(deckId: string): Promise<void> {
  if (!confirm('آیا از حذف این دسته و تمامی کارت‌های داخل آن اطمینان دارید؟')) {
    return
  }

  try {
    await $fetch(`/api/decks/${deckId}`, { method: 'DELETE' })
    toast.add({ title: 'انجام شد', description: 'دسته با موفقیت حذف گردید.', color: 'green' })
    await refreshDecks()
  } catch (error: any) {
    toast.add({ title: 'خطا', description: error.data?.statusMessage || 'خطا در حذف دسته.', color: 'red' })
  }
}
</script>

<template>
  <div class="w-full space-y-6 max-w-7xl mx-auto">
    <!-- Header -->
    <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
      <div>
        <h2 class="text-xl sm:text-2xl font-bold">مدیریت دسته‌های فلش‌کارت</h2>
        <p class="text-xs text-slate-500 mt-1">دسته‌ها، موضوعات یادگیری و کارت‌های خود را تفکیک و مدیریت کنید.</p>
      </div>

      <div class="flex items-center gap-2 w-full sm:w-auto">
        <UButton
          to="/import"
          color="indigo"
          variant="outline"
          icon="i-heroicons-arrow-up-tray"
          label="ورود اکسل"
        />
        <UButton
          color="indigo"
          icon="i-heroicons-plus"
          label="دسته جدید"
          @click="isCreateModalOpen = true"
        />
      </div>
    </div>

    <!-- Search & Filters -->
    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row gap-3 items-center justify-between">
      <div class="w-full sm:w-72">
        <UInput
          v-model="searchQuery"
          icon="i-heroicons-magnifying-glass"
          placeholder="جستجو در دسته‌ها..."
          size="sm"
          class="w-full"
        />
      </div>

      <div class="flex items-center gap-2 w-full sm:w-auto justify-end">
        <span class="text-xs text-slate-500">مرتب‌سازی:</span>
        <USelect
          v-model="selectedSortOption"
          :options="sortOptionsList"
          option-attribute="label"
          value-attribute="value"
          size="sm"
          class="w-40"
        />
      </div>
    </div>

    <!-- Decks Grid -->
    <div v-if="filteredDecksList.length > 0" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      <div
        v-for="deck in filteredDecksList"
        :key="deck.id"
        class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
      >
        <div>
          <div class="flex items-start justify-between gap-2 mb-2">
            <div class="flex items-center gap-2.5">
              <span class="w-4 h-4 rounded-full shrink-0 shadow-xs" :style="{ backgroundColor: deck.color }" />
              <NuxtLink :to="`/decks/${deck.id}`" class="font-bold text-base hover:text-indigo-600 transition-colors">
                {{ deck.title }}
              </NuxtLink>
            </div>

            <!-- Action buttons -->
            <div class="flex items-center gap-1">
              <UButton
                :to="`/import?deckId=${deck.id}`"
                icon="i-heroicons-arrow-up-tray"
                color="indigo"
                variant="ghost"
                size="2xs"
                title="ورود فایل به این دسته"
              />
              <UButton
                icon="i-heroicons-pencil-square"
                color="gray"
                variant="ghost"
                size="2xs"
                title="ویرایش دسته"
                @click="openEditModal(deck)"
              />
              <UButton
                icon="i-heroicons-trash"
                color="red"
                variant="ghost"
                size="2xs"
                title="حذف دسته"
                @click="handleDeleteDeck(deck.id)"
              />
            </div>
          </div>

          <p class="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 min-h-[32px] mb-4">
            {{ deck.description || 'بدون توضیحات تکمیلی' }}
          </p>
        </div>

        <div class="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div class="flex items-center justify-between text-xs text-slate-500">
            <span>کل کارت‌ها: <strong class="text-slate-800 dark:text-slate-200">{{ deck.totalCardsCount }}</strong></span>
            <span>آماده مرور: <strong class="text-indigo-600">{{ deck.dueCardsCount }}</strong></span>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <UButton
              :to="`/decks/${deck.id}`"
              size="sm"
              color="gray"
              variant="soft"
              block
              icon="i-heroicons-eye"
              label="کارت‌ها"
            />
            <UButton
              :to="`/study/${deck.id}`"
              size="sm"
              color="indigo"
              block
              icon="i-heroicons-academic-cap"
              label="شروع مطالعه"
              :disabled="deck.totalCardsCount === 0"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- Empty State -->
    <div v-else class="text-center py-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
      <UIcon name="i-heroicons-folder-open" class="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
      <h3 class="font-bold text-base text-slate-800 dark:text-slate-200">دسته‌ای یافت نشد</h3>
      <p class="text-xs text-slate-400 mt-1 mb-4">می‌توانید با کلیک بر روی دکمه زیر اولین دسته خود را ایجاد کنید.</p>
      <UButton color="indigo" icon="i-heroicons-plus" label="ساخت دسته جدید" @click="isCreateModalOpen = true" />
    </div>

    <!-- Create Deck Modal -->
    <UModal v-model="isCreateModalOpen">
      <div class="p-6 space-y-4">
        <h3 class="font-bold text-base text-slate-900 dark:text-white">ساخت دسته جدید فلش‌کارت</h3>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">عنوان دسته *</label>
          <UInput v-model="newDeckForm.title" placeholder="مثال: ریشه‌های قرآن یا واژگان تافل" class="w-full" />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">توضیحات (اختیاری)</label>
          <UTextarea v-model="newDeckForm.description" placeholder="هدف یادگیری یا توضیحات تکمیلی..." class="w-full" :rows="3" />
        </div>

        <div class="space-y-2">
          <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">انتخاب رنگ شناسه</label>
          <div class="flex items-center gap-2 flex-wrap">
            <button
              v-for="color in colorPalette"
              :key="color"
              type="button"
              class="w-7 h-7 rounded-full border-2 transition-transform"
              :class="[newDeckForm.color === color ? 'border-indigo-600 scale-110 shadow-sm' : 'border-transparent']"
              :style="{ backgroundColor: color }"
              @click="newDeckForm.color = color"
            />
          </div>
        </div>

        <div class="flex items-center justify-end gap-2 pt-4">
          <UButton color="gray" variant="ghost" label="انصراف" @click="isCreateModalOpen = false" />
          <UButton color="indigo" label="ایجاد دسته" :loading="isSubmitting" @click="handleCreateDeck" />
        </div>
      </div>
    </UModal>

    <!-- Edit Deck Modal -->
    <UModal v-model="isEditModalOpen">
      <div class="p-6 space-y-4">
        <h3 class="font-bold text-base text-slate-900 dark:text-white">ویرایش دسته</h3>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">عنوان دسته *</label>
          <UInput v-model="editDeckForm.title" class="w-full" />
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">توضیحات</label>
          <UTextarea v-model="editDeckForm.description" class="w-full" :rows="3" />
        </div>

        <div class="space-y-2">
          <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">انتخاب رنگ شناسه</label>
          <div class="flex items-center gap-2 flex-wrap">
            <button
              v-for="color in colorPalette"
              :key="color"
              type="button"
              class="w-7 h-7 rounded-full border-2 transition-transform"
              :class="[editDeckForm.color === color ? 'border-indigo-600 scale-110 shadow-sm' : 'border-transparent']"
              :style="{ backgroundColor: color }"
              @click="editDeckForm.color = color"
            />
          </div>
        </div>

        <div class="flex items-center justify-end gap-2 pt-4">
          <UButton color="gray" variant="ghost" label="انصراف" @click="isEditModalOpen = false" />
          <UButton color="indigo" label="ذخیره تغییرات" :loading="isSubmitting" @click="handleUpdateDeck" />
        </div>
      </div>
    </UModal>
  </div>
</template>
