<script setup lang="ts">
import * as XLSX from 'xlsx'

const route = useRoute()
const toast = useToast()
const { uepGetDataSearch, uepAddDocument } = useElpService()

const allParsedRows = ref<Record<string, string>[]>([])

function getLocalCustomDecks(): Record<string, any> {
  if (import.meta.client) {
    try {
      const raw = localStorage.getItem('leitner_custom_decks')
      if (raw) return JSON.parse(raw)
    } catch {}
  }
  return {}
}

function saveLocalCustomDecks(decksMap: Record<string, any>): void {
  if (import.meta.client) {
    localStorage.setItem('leitner_custom_decks', JSON.stringify(decksMap))
  }
}

const { data: decksData, refresh: refreshDecks } = await useAsyncData('elp-import-decks', async () => {
  const res = await uepGetDataSearch({
    index_key: 'qucard',
    limit: 0,
    aggregations: { deck_id: 50 },
  })
  const customDecks = getLocalCustomDecks()
  const decks = await Promise.all(
    (res?.aggregations?.deck_id?.buckets || []).map(async (b: any) => {
      const sampleRes = await uepGetDataSearch({ index_key: 'qucard', limit: 1, filters: { f_deck: b.key } })
      const sampleSrc = sampleRes?.hits?.hits?.[0]?._source || {}
      const custom = customDecks[b.key] || {}
      return {
        id: b.key,
        title: custom.title || sampleSrc.deck_title || 'دسته فلش‌کارت',
      }
    }),
  )
  const existingIds = new Set(decks.map((d: any) => d.id))
  for (const [customId, customData] of Object.entries(customDecks)) {
    if (!existingIds.has(customId) && !(customData as any)._deleted) {
      decks.push({
        id: customId,
        title: (customData as any).title || 'دسته جدید',
      })
    }
  }
  return { decks }
})

const isCreatingNewDeck = ref(false)
const newDeckTitleInput = ref('')
const newDeckColorInput = ref('#4f46e5')
const deckColorPalette = ['#4f46e5', '#2563eb', '#0d9488', '#059669', '#d97706', '#dc2626', '#7c3aed', '#db2777']

async function handleCreateNewDeckInline(): Promise<void> {
  const title = newDeckTitleInput.value.trim()
  if (!title) {
    toast.add({ title: 'خطا', description: 'نام دسته جدید را وارد کنید.', color: 'red' })
    return
  }
  const customDecks = getLocalCustomDecks()
  const newDeckId = crypto.randomUUID ? crypto.randomUUID() : String(Date.now())
  customDecks[newDeckId] = {
    title,
    description: 'ساخته‌شده در صفحه ورود اکسل',
    color: newDeckColorInput.value,
    icon: 'layers',
    createdAt: new Date().toISOString(),
  }
  saveLocalCustomDecks(customDecks)
  await refreshDecks()
  selectedDeckId.value = newDeckId
  newDeckTitleInput.value = ''
  isCreatingNewDeck.value = false
  toast.add({ title: 'ساخته شد', description: `دسته «${title}» ایجاد و انتخاب شد.`, color: 'green' })
}

onMounted(() => {
  refreshDecks()
})

// Wizard steps: 1 (Select File), 2 (Mapping & Preview), 3 (Success)
const currentStepNumber = ref<1 | 2 | 3>(1)
const isUploading = ref(false)
const isExecutingImport = ref(false)

const fileInputRef = ref<HTMLInputElement | null>(null)
const selectedFile = ref<File | null>(null)
const uploadedFileInfo = ref<{
  fileName: string
  fileSize: number
  sheetNames: string[]
  selectedSheet: {
    sheetName: string
    totalRowsCount: number
    headersList: string[]
    previewRowsList: Record<string, string>[]
  }
} | null>(null)

// Target Deck
const queryDeckId = computed(() => (route.query.deckId as string) || '')
const selectedDeckId = ref<string>('')
const availableDecksOptions = computed(() => {
  return (decksData.value?.decks || []).map(d => ({
    label: d.title,
    value: d.id
  }))
})

// Auto select requested deck from query or first deck
watchEffect(() => {
  if (queryDeckId.value && availableDecksOptions.value.some(d => d.value === queryDeckId.value)) {
    selectedDeckId.value = queryDeckId.value
  } else if (availableDecksOptions.value.length > 0 && !selectedDeckId.value) {
    selectedDeckId.value = availableDecksOptions.value[0].value
  }
})

// Selected Sheet
const selectedSheetName = ref<string>('')
const sheetOptionsList = computed(() => {
  const sheets = uploadedFileInfo.value?.sheetNames || []
  return sheets.map(s => ({ label: s, value: s }))
})

// Column Mappings
const frontColumnName = ref<string>('')
const backColumnName = ref<string>('')
const notesColumnName = ref<string>('none')
const skipDuplicateCards = ref<boolean>(true)

// Available column choices for USelect
const columnOptionsList = computed(() => {
  const headers = uploadedFileInfo.value?.selectedSheet?.headersList || []
  return headers.map(headerName => ({
    label: headerName,
    value: headerName
  }))
})

const optionalColumnOptionsList = computed(() => {
  return [
    { label: 'بدون انتخاب (اختیاری)', value: 'none' },
    ...columnOptionsList.value
  ]
})

// Import Summary Result
const importExecutionResult = ref<{
  totalRows: number
  importedCount: number
  skippedCount: number
  errors: string[]
} | null>(null)

// Drag and drop handling
const isDraggingOver = ref(false)

function triggerFileInputClick(): void {
  if (fileInputRef.value && !isUploading.value) {
    fileInputRef.value.click()
  }
}

function handleFileDrop(event: DragEvent): void {
  isDraggingOver.value = false
  if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
    processSelectedFile(event.dataTransfer.files[0])
  }
}

function handleFileInputChange(event: Event): void {
  const target = event.target as HTMLInputElement
  if (target.files && target.files.length > 0) {
    processSelectedFile(target.files[0])
  }
}

async function processSelectedFile(file: File, targetSheet?: string): Promise<void> {
  const allowedExtensions = ['.xlsx', '.xls', '.csv', '.tsv', '.txt']
  const fileExtension = file.name.substring(file.name.lastIndexOf('.')).toLowerCase()

  if (!allowedExtensions.includes(fileExtension)) {
    toast.add({
      title: 'فرمت نامعتبر',
      description: 'لطفاً یک فایل با فرمت XLSX، XLS، CSV، TSV یا TXT انتخاب کنید.',
      color: 'red'
    })
    return
  }

  selectedFile.value = file
  isUploading.value = true

  try {
    const buffer = await file.arrayBuffer()
    let workbook: XLSX.WorkBook
    if (fileExtension === '.csv' || fileExtension === '.tsv' || fileExtension === '.txt') {
      let text = new TextDecoder('utf-8', { fatal: false }).decode(buffer)
      if (text.includes('\uFFFD')) {
        text = new TextDecoder('windows-1256').decode(buffer)
      }
      workbook = XLSX.read(text, { type: 'string', raw: true })
    } else {
      workbook = XLSX.read(buffer, { type: 'array' })
    }

    const sheetNames = workbook.SheetNames || []
    if (sheetNames.length === 0) {
      throw new Error('فایل اکسل خالی است یا هیچ برگه‌ای ندارد.')
    }

    const chosenSheetName = targetSheet && sheetNames.includes(targetSheet) ? targetSheet : sheetNames[0]
    const worksheet = workbook.Sheets[chosenSheetName]
    const jsonRows = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { defval: '' })

    const normalizedRows = jsonRows.map((row) => {
      const cleanRow: Record<string, string> = {}
      for (const [k, v] of Object.entries(row)) {
        cleanRow[String(k).trim()] = v !== null && v !== undefined ? String(v).trim() : ''
      }
      return cleanRow
    })
    allParsedRows.value = normalizedRows

    const headersList = normalizedRows.length > 0 ? Object.keys(normalizedRows[0]) : []
    const response = {
      fileName: file.name,
      fileSize: file.size,
      sheetNames,
      selectedSheet: {
        sheetName: chosenSheetName,
        totalRowsCount: normalizedRows.length,
        headersList,
        previewRowsList: normalizedRows.slice(0, 20),
      },
    }

    uploadedFileInfo.value = response
    selectedSheetName.value = response.selectedSheet?.sheetName || response.sheetNames?.[0] || ''

    // Auto-detect front & back columns
    const headers = response.selectedSheet?.headersList || []
    const frontMatches = ['front', 'سؤال', 'سوال', 'لغت', 'کلمه', 'word', 'question', 'root', 'ریشه', 'term']
    const backMatches = ['back', 'پاسخ', 'جواب', 'معنی', 'ترجمه', 'meaning', 'answer', 'definition']

    const foundFront = headers.find((h: string) => frontMatches.some(m => h.toLowerCase().includes(m)))
    const foundBack = headers.find((h: string) => backMatches.some(m => h.toLowerCase().includes(m)))

    frontColumnName.value = foundFront || headers[0] || ''
    backColumnName.value = foundBack || headers[1] || headers[0] || ''

    currentStepNumber.value = 2
  } catch (error: any) {
    toast.add({
      title: 'خطا در خواندن فایل',
      description: error.data?.statusMessage || error.message || 'امکان بازخوانی محتوای فایل وجود ندارد.',
      color: 'red'
    })
  } finally {
    isUploading.value = false
  }
}

// When user changes sheet
async function handleSheetChange(newSheet: string): Promise<void> {
  if (selectedFile.value && newSheet) {
    await processSelectedFile(selectedFile.value, newSheet)
  }
}

// Calculated Preview rows based on mapping
const calculatedPreviewCards = computed(() => {
  if (!uploadedFileInfo.value?.selectedSheet?.previewRowsList) return []

  return uploadedFileInfo.value.selectedSheet.previewRowsList.map((row, index) => {
    const front = row[frontColumnName.value] || ''
    const back = row[backColumnName.value] || ''
    const notes = notesColumnName.value !== 'none' ? row[notesColumnName.value] : ''
    const isRowValid = Boolean(front.trim() && back.trim())

    return {
      rowNumber: index + 1,
      front,
      back,
      notes,
      isValid: isRowValid
    }
  })
})

async function handleExecuteFinalImport(): Promise<void> {
  if (!selectedDeckId.value) {
    toast.add({ title: 'خطا', description: 'لطفاً یک دسته برای قرارگیری کارت‌ها انتخاب کنید.', color: 'red' })
    return
  }

  if (!frontColumnName.value || !backColumnName.value) {
    toast.add({ title: 'خطا', description: 'لطفاً ستون سؤال و ستون پاسخ را مشخص کنید.', color: 'red' })
    return
  }

  if (!selectedFile.value) {
    toast.add({ title: 'خطا', description: 'فایلی برای ارسال موجود نیست.', color: 'red' })
    return
  }

  isExecutingImport.value = true

  try {
    const selectedDeckObj = (decksData.value?.decks || []).find((d: any) => d.id === selectedDeckId.value)
    const deckTitle = selectedDeckObj?.title || ''

    const existingVerbsSet = new Set<string>()
    if (skipDuplicateCards.value) {
      const existingRes = await uepGetDataSearch({
        index_key: 'qucard',
        filters: { f_deck: selectedDeckId.value },
        limit: 5000,
      })
      for (const h of existingRes?.hits?.hits || []) {
        const v = (h?._source?.verb || '').trim()
        if (v) existingVerbsSet.add(v)
      }
    }

    let importedCount = 0
    let skippedDuplicatesCount = 0
    let failedRowsCount = 0
    const nowIso = new Date().toISOString()

    for (const row of allParsedRows.value) {
      const frontText = (row[frontColumnName.value] || '').trim()
      const backText = (row[backColumnName.value] || '').trim()
      const notesVal = notesColumnName.value !== 'none' ? (row[notesColumnName.value] || '').trim() : ''

      if (!frontText || !backText) {
        failedRowsCount += 1
        continue
      }

      if (skipDuplicateCards.value && existingVerbsSet.has(frontText)) {
        skippedDuplicatesCount += 1
        continue
      }

      const newId = crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : `${Date.now()}_${importedCount}`
      const doc = {
        id: newId,
        deck_id: selectedDeckId.value,
        deck_title: deckTitle,
        verb: frontText,
        root: '',
        form: '',
        frequency: 0,
        persian_meaning: backText,
        english_meaning: '',
        search_url: '',
        derivatives: [],
        tags: notesVal ? [notesVal] : [],
        current_box: 1,
        next_review_date: nowIso,
        last_reviewed_at: null,
        consecutive_correct_count: 0,
        total_correct_count: 0,
        total_incorrect_count: 0,
        is_learned: false,
        is_new_card: true,
        sort_order: 0,
        created_at: nowIso,
        updated_at: nowIso,
      }

      const res = await uepAddDocument(doc, 'qucard', false)
      if (res) {
        importedCount += 1
        existingVerbsSet.add(frontText)
      } else {
        failedRowsCount += 1
      }
    }

    const importResponse = {
      importedCount,
      skippedDuplicatesCount,
      failedRowsCount,
    }

    importExecutionResult.value = importResponse
    currentStepNumber.value = 3
    toast.add({
      title: 'موفقیت‌آمیز',
      description: `${importResponse.importedCount} کارت با موفقیت وارد جعبه اول شدند.`,
      color: 'green'
    })
  } catch (error: any) {
    toast.add({
      title: 'خطا در ثبت کارت‌ها',
      description: error.data?.statusMessage || error.message || 'خطایی در واردسازی کارت‌ها رخ داد.',
      color: 'red'
    })
  } finally {
    isExecutingImport.value = false
  }
}

function resetImportWizard(): void {
  selectedFile.value = null
  uploadedFileInfo.value = null
  importExecutionResult.value = null
  currentStepNumber.value = 1
}
</script>

<template>
  <div class="w-full space-y-6 max-w-5xl mx-auto">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div>
        <h2 class="text-xl sm:text-2xl font-bold">ورود فلش‌کارت از فایل Excel و CSV</h2>
        <p class="text-xs text-slate-500 mt-1">
          پشتیبانی از فرمت‌های XLSX، XLS، CSV و TXT با حفظ دقیق اعراب کلمات عربی و یونیکد UTF-8.
        </p>
      </div>

      <UButton
        :to="queryDeckId ? `/decks/${queryDeckId}` : '/decks'"
        color="gray"
        variant="ghost"
        icon="i-heroicons-arrow-left"
        label="بازگشت"
      />
    </div>

    <!-- Stepper indicator -->
    <div class="grid grid-cols-3 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-semibold">
      <div
        class="py-2 text-center rounded-lg transition-all"
        :class="[currentStepNumber === 1 ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-xs' : 'text-slate-400']"
      >
        ۱. انتخاب فایل
      </div>
      <div
        class="py-2 text-center rounded-lg transition-all"
        :class="[currentStepNumber === 2 ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-xs' : 'text-slate-400']"
      >
        ۲. نگاشت ستون‌ها و پیش‌نمایش
      </div>
      <div
        class="py-2 text-center rounded-lg transition-all"
        :class="[currentStepNumber === 3 ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow-xs' : 'text-slate-400']"
      >
        ۳. نتیجه واردسازی
      </div>
    </div>

    <!-- STEP 1: DRAG & DROP FILE SELECTION -->
    <div v-if="currentStepNumber === 1" class="space-y-6">
      <div
        class="border-2 border-dashed rounded-3xl p-8 sm:p-14 text-center transition-all bg-white dark:bg-slate-900 cursor-pointer"
        :class="[
          isDraggingOver ? 'border-indigo-500 bg-indigo-50/30 dark:bg-indigo-950/30 scale-[1.01]' : 'border-slate-300 dark:border-slate-800 hover:border-indigo-400 hover:bg-slate-50/50 dark:hover:bg-slate-800/20'
        ]"
        @dragover.prevent="isDraggingOver = true"
        @dragleave.prevent="isDraggingOver = false"
        @drop.prevent="handleFileDrop"
        @click="triggerFileInputClick"
      >
        <input
          ref="fileInputRef"
          type="file"
          accept=".xlsx, .xls, .csv, .tsv, .txt"
          class="hidden"
          :disabled="isUploading"
          @change="handleFileInputChange"
        >

        <div class="w-16 h-16 rounded-2xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 mx-auto flex items-center justify-center mb-4 shadow-sm">
          <UIcon v-if="!isUploading" name="i-heroicons-arrow-up-tray" class="w-8 h-8" />
          <UIcon v-else name="i-heroicons-arrow-path" class="w-8 h-8 animate-spin" />
        </div>

        <h3 class="font-bold text-lg text-slate-800 dark:text-slate-200 mb-1">
          {{ isUploading ? 'در حال خواندن و بررسی فایل...' : 'فایل فلش‌کارت‌های خود را اینجا بکشید یا کلیک کنید' }}
        </h3>
        <p class="text-xs text-slate-400 mb-6">کلیک در هر کجای این کادر پنجره انتخاب فایل را باز می‌کند</p>

        <div class="inline-flex">
          <span
            class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-medium text-xs hover:bg-indigo-700 transition-colors shadow-md shadow-indigo-500/20"
            :class="{ 'opacity-50 cursor-not-allowed': isUploading }"
          >
            <UIcon name="i-heroicons-document-arrow-up" class="w-4 h-4" />
            انتخاب فایل از دستگاه
          </span>
        </div>

        <div class="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400 space-y-1">
          <div>فرمت‌های پشتیبانی‌شده: <strong>XLSX, XLS, CSV, TSV, TXT</strong></div>
          <div>پشتیبانی از انکودینگ‌های UTF-8 و Windows-1256 (اکسل ویندوز) و اعراب زبان عربی</div>
        </div>
      </div>
    </div>

    <!-- STEP 2: COLUMN MAPPING & PREVIEW -->
    <div v-else-if="currentStepNumber === 2 && uploadedFileInfo" class="space-y-6">
      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
        <div class="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
          <div>
            <h3 class="font-bold text-sm text-slate-900 dark:text-white">مشخصات فایل بارگذاری‌شده</h3>
            <p class="text-xs text-slate-400">
              فایل: <strong>{{ uploadedFileInfo.fileName }}</strong> | کل سطرها: <strong>{{ uploadedFileInfo.selectedSheet.totalRowsCount }}</strong>
            </p>
          </div>
          <UButton color="gray" variant="ghost" size="xs" label="تغییر فایل" @click="resetImportWizard" />
        </div>

        <!-- Sheet Selector if multiple sheets exist (Nuxt UI USelect) -->
        <div v-if="uploadedFileInfo.sheetNames.length > 1" class="space-y-1">
          <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">انتخاب صفحه (Sheet)</label>
          <USelect
            v-model="selectedSheetName"
            :options="sheetOptionsList"
            option-attribute="label"
            value-attribute="value"
            class="w-full sm:w-64"
            @change="handleSheetChange"
          />
        </div>

        <!-- Target Deck Selection (Nuxt UI USelect) + Inline New Deck Creation -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">انتخاب دسته مقصد *</label>
              <UButton
                v-if="!isCreatingNewDeck"
                size="2xs"
                color="indigo"
                variant="soft"
                icon="i-heroicons-plus"
                label="ساخت دسته جدید"
                @click="isCreatingNewDeck = true"
              />
            </div>

            <div v-if="isCreatingNewDeck" class="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 space-y-2.5">
              <UInput
                v-model="newDeckTitleInput"
                size="sm"
                placeholder="نام دسته جدید (مثلاً: لغات سوره بقره)..."
                @keyup.enter="handleCreateNewDeckInline"
              />
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <div class="flex items-center gap-1.5">
                  <button
                    v-for="c in deckColorPalette"
                    :key="c"
                    type="button"
                    class="w-5 h-5 rounded-full transition-transform"
                    :class="[newDeckColorInput === c ? 'ring-2 ring-offset-1 ring-slate-700 scale-110' : 'opacity-75 hover:opacity-100']"
                    :style="{ backgroundColor: c }"
                    @click="newDeckColorInput = c"
                  />
                </div>
                <div class="flex items-center gap-1.5">
                  <UButton
                    size="xs"
                    color="gray"
                    variant="ghost"
                    label="انصراف"
                    @click="isCreatingNewDeck = false"
                  />
                  <UButton
                    size="xs"
                    color="indigo"
                    icon="i-heroicons-check"
                    label="ثبت دسته"
                    @click="handleCreateNewDeckInline"
                  />
                </div>
              </div>
            </div>

            <div v-else-if="availableDecksOptions.length > 0">
              <USelect
                v-model="selectedDeckId"
                :options="availableDecksOptions"
                option-attribute="label"
                value-attribute="value"
                class="w-full"
              />
            </div>
            <div v-else class="text-xs text-amber-600 flex items-center gap-2 pt-1">
              <span>دسته‌ای وجود ندارد. از دکمه «ساخت دسته جدید» استفاده کنید.</span>
            </div>
          </div>

          <div class="space-y-1">
            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">رد کردن کارت‌های تکراری</label>
            <div class="pt-2">
              <UCheckbox
                v-model="skipDuplicateCards"
                label="در صورت وجود کارت با رویه یکسان، رد شود"
              />
            </div>
          </div>
        </div>

        <!-- Column mapping fields (Nuxt UI USelect) -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          <div class="space-y-1">
            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">ستون روی کارت (سؤال) *</label>
            <USelect
              v-model="frontColumnName"
              :options="columnOptionsList"
              option-attribute="label"
              value-attribute="value"
              class="w-full"
            />
          </div>

          <div class="space-y-1">
            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">ستون پشت کارت (پاسخ) *</label>
            <USelect
              v-model="backColumnName"
              :options="columnOptionsList"
              option-attribute="label"
              value-attribute="value"
              class="w-full"
            />
          </div>

          <div class="space-y-1">
            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">ستون توضیحات (اختیاری)</label>
            <USelect
              v-model="notesColumnName"
              :options="optionalColumnOptionsList"
              option-attribute="label"
              value-attribute="value"
              class="w-full"
            />
          </div>
        </div>
      </div>

      <!-- Preview Table (First 10 rows) -->
      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
        <div class="flex items-center justify-between">
          <h4 class="font-bold text-xs sm:text-sm flex items-center gap-2">
            <UIcon name="i-heroicons-table-cells" class="w-4 h-4 text-indigo-600" />
            <span>پیش‌نمایش ۱۰ سطر اول (با حفظ دقیق اعراب عربی)</span>
          </h4>
          <span class="text-xs text-slate-400">ردیف‌های خالی یا ناقص مشخص شده‌اند</span>
        </div>

        <div class="overflow-x-auto rounded-xl border border-slate-100 dark:border-slate-800">
          <table class="w-full text-right text-xs">
            <thead class="bg-slate-50 dark:bg-slate-800/60 text-slate-500 font-semibold">
              <tr>
                <th class="p-2.5">#</th>
                <th class="p-2.5">رویه کارت (سؤال)</th>
                <th class="p-2.5">پشت کارت (پاسخ)</th>
                <th class="p-2.5">توضیحات</th>
                <th class="p-2.5">وضعیت</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
              <tr
                v-for="previewCard in calculatedPreviewCards"
                :key="previewCard.rowNumber"
                :class="[!previewCard.isValid ? 'bg-red-50/50 dark:bg-red-950/20' : '']"
              >
                <td class="p-2.5 text-slate-400">{{ previewCard.rowNumber }}</td>
                <td class="p-2.5 font-bold arabic-text text-right">{{ previewCard.front || '-' }}</td>
                <td class="p-2.5 text-slate-700 dark:text-slate-300">{{ previewCard.back || '-' }}</td>
                <td class="p-2.5 text-slate-400">{{ previewCard.notes || '-' }}</td>
                <td class="p-2.5">
                  <span
                    class="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                    :class="[previewCard.isValid ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300']"
                  >
                    {{ previewCard.isValid ? 'معتبر' : 'خالی / ناقص' }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="flex items-center justify-between pt-4">
          <UButton color="gray" variant="ghost" label="مرحله قبل" @click="currentStepNumber = 1" />
          <UButton
            color="indigo"
            size="lg"
            icon="i-heroicons-arrow-up-tray"
            :loading="isExecutingImport"
            label="وارد کردن فلش‌کارت‌ها به جعبه اول"
            @click="handleExecuteFinalImport"
          />
        </div>
      </div>
    </div>

    <!-- STEP 3: SUCCESS RESULT -->
    <div v-else-if="currentStepNumber === 3 && importExecutionResult" class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center space-y-6">
      <div class="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-600 mx-auto flex items-center justify-center">
        <UIcon name="i-heroicons-check-circle" class="w-8 h-8" />
      </div>

      <div>
        <h3 class="text-2xl font-black text-slate-900 dark:text-white">ورود کارت‌ها با موفقیت انجام شد</h3>
        <p class="text-xs sm:text-sm text-slate-500 mt-1">تمام کارت‌های واردشده در جعبه اول قرار گرفتند و آماده مطالعه هستند.</p>
      </div>

      <div class="grid grid-cols-3 gap-3 max-w-md mx-auto">
        <div class="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl">
          <span class="text-xs text-slate-400 block mb-1">کل سطرها</span>
          <span class="text-lg font-bold">{{ importExecutionResult.totalRows }}</span>
        </div>
        <div class="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl text-emerald-600">
          <span class="text-xs text-emerald-500 block mb-1">وارد شده</span>
          <span class="text-lg font-bold">{{ importExecutionResult.importedCount }}</span>
        </div>
        <div class="p-3 bg-rose-50 dark:bg-rose-950/40 rounded-xl text-rose-500">
          <span class="text-xs text-rose-400 block mb-1">رد شده / تکراری</span>
          <span class="text-lg font-bold">{{ importExecutionResult.skippedCount }}</span>
        </div>
      </div>

      <div class="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4">
        <UButton
          :to="`/study/${selectedDeckId}`"
          size="lg"
          color="indigo"
          icon="i-heroicons-academic-cap"
          label="شروع مطالعه این دسته"
        />
        <UButton
          :to="`/decks/${selectedDeckId}`"
          size="lg"
          color="gray"
          variant="soft"
          icon="i-heroicons-eye"
          label="مشاهده کارت‌های دسته"
        />
        <UButton
          color="gray"
          variant="ghost"
          label="ورود یک فایل دیگر"
          @click="resetImportWizard"
        />
      </div>
    </div>
  </div>
</template>
