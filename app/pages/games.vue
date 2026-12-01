<script setup lang="ts">
import { shuffleItemsList } from '~~/server/services/leitner/leitner.service'

const toast = useToast()
const { uepGetDataSearch } = useElpService()

function mapGameCard(hit: any) {
  const src = hit?._source || {}
  return {
    id: src.id || hit?._id || '',
    frontText: src.verb || '',
    backText: src.persian_meaning || '',
    notes: JSON.stringify({
      verb: src.verb || '',
      persianMeaning: src.persian_meaning || '',
      english: src.english_meaning || '',
    }),
  }
}

// Decks and boxes data for filters (single shared fetch)
const { data: boxesData } = await useAsyncData('elp-games-boxes', async () => {
  const res = await uepGetDataSearch({
    index_key: 'qucard',
    limit: 0,
    aggregations: { deck_id: 50, current_box: 10 },
  })
  const boxNames = ['جعبه اول', 'جعبه دوم', 'جعبه سوم', 'جعبه چهارم', 'جعبه پنجم']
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
        totalCardsCount: bucket.doc_count || 0,
        boxes: [1, 2, 3, 4, 5].map((boxNumber, idx) => ({
          boxNumber,
          title: boxNames[idx],
          totalCardsCount: dCounts[boxNumber] || 0,
        })),
      }
    }),
  )
  const globalBoxes = [1, 2, 3, 4, 5].map((boxNumber, idx) => ({
    boxNumber,
    title: boxNames[idx],
    totalCardsCount: globalCounts[boxNumber] || 0,
  }))
  return { globalBoxes, boxes: globalBoxes, decks, rawDecks: decks }
})
const decksList = computed(() => boxesData.value?.rawDecks || [])

const selectedDeckId = ref<string>('all')
const selectedBoxNumber = ref<string | number>('all')

const deckSelectOptions = computed(() => [
  { label: 'همه دسته‌ها (کل کلمات)', value: 'all' },
  ...decksList.value.map((deckItem: any) => ({
    label: `${deckItem.title} (${toPersianDigits(deckItem.totalCardsCount || deckItem._count?.flashcards || 0)} کارت)`,
    value: deckItem.id
  }))
])

const boxSelectOptions = computed(() => {
  if (selectedDeckId.value === 'all') {
    const globalBoxesList = boxesData.value?.globalBoxes || boxesData.value?.boxes || []
    const totalGlobalCardsCount = globalBoxesList.reduce(
      (accumulatedSum: number, boxItem: any) => accumulatedSum + (boxItem.totalCardsCount || 0),
      0
    )

    return [
      {
        label: `همه جعبه‌ها (${toPersianDigits(totalGlobalCardsCount)} کارت)`,
        value: 'all'
      },
      ...globalBoxesList.map((boxItem: any) => ({
        label: `${boxItem.title} (${toPersianDigits(boxItem.totalCardsCount || 0)} کارت)`,
        value: boxItem.boxNumber
      }))
    ]
  }

  const matchingDeck = (boxesData.value?.decks || []).find(
    (deckItem: any) => deckItem.deckId === selectedDeckId.value
  )
  if (matchingDeck && Array.isArray(matchingDeck.boxes)) {
    return [
      {
        label: `همه جعبه‌ها (${toPersianDigits(matchingDeck.totalCardsCount || 0)} کارت)`,
        value: 'all'
      },
      ...matchingDeck.boxes.map((boxItem: any) => ({
        label: `${boxItem.title} (${toPersianDigits(boxItem.totalCardsCount || 0)} کارت)`,
        value: boxItem.boxNumber
      }))
    ]
  }

  return [
    { label: 'همه جعبه‌ها', value: 'all' },
    { label: 'جعبه اول', value: 1 },
    { label: 'جعبه دوم', value: 2 },
    { label: 'جعبه سوم', value: 3 },
    { label: 'جعبه چهارم', value: 4 },
    { label: 'جعبه پنجم', value: 5 }
  ]
})

// Game selection tab
type GameMode = 'match' | 'quiz' | 'scramble'
const activeGameMode = ref<GameMode>('match')

const gameModeTabs = [
  { id: 'match' as GameMode, label: 'تطبیق و جفت‌یابی', icon: 'i-heroicons-rectangle-group', desc: 'اتصال کلمات عربی به معنی فارسی' },
  { id: 'quiz' as GameMode, label: 'مسابقه چهارگزینه‌ای', icon: 'i-heroicons-bolt', desc: 'تشخیص سریع معنی واژه از بین ۴ گزینه' },
  { id: 'scramble' as GameMode, label: 'جورچین حروف کلمه', icon: 'i-heroicons-puzzle-piece', desc: 'مرتب‌سازی حروف عربی بر اساس معنی' }
]

// Word parsing helpers
function cleanArabicWord(frontText: string): string {
  if (!frontText) return ''
  return frontText.split('\n')[0].trim()
}

function cleanPersianMeaning(backText: string, notes?: string | null): string {
  if (notes) {
    try {
      const parsedNotes = JSON.parse(notes)
      if (parsedNotes?.persianMeaning) return parsedNotes.persianMeaning
    } catch {}
  }
  const firstLine = (backText || '').split('\n')[0].trim()
  const cleaned = firstLine.replace(/[\(（].*?[\)）]/g, '').trim()
  return cleaned || firstLine
}

function toPersianDigits(value: number | string): string {
  const digits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹']
  return String(value).replace(/[0-9]/g, (char) => digits[Number(char)] || char)
}

// Cards pool
const rawCardsPool = ref<any[]>([])
const isLoadingCards = ref(false)

async function fetchCardsPool(): Promise<void> {
  isLoadingCards.value = true
  try {
    const filters: Record<string, any> = {}
    if (selectedDeckId.value !== 'all') filters.f_deck = selectedDeckId.value
    if (selectedBoxNumber.value !== 'all') filters.f_box = Number(selectedBoxNumber.value)

    const initialResponse = await uepGetDataSearch({
      index_key: 'qucard',
      filters,
      sortKey: 'freq_desc',
      offset: 0,
      limit: 100,
    })
    const totalCount = initialResponse?.hits?.total?.value || 0
    const totalPagesCount = Math.max(1, Math.ceil(totalCount / 100))

    let candidateCards = (initialResponse?.hits?.hits || []).map(mapGameCard)

    // If there are multiple pages, pick a random page for variety
    if (totalPagesCount > 1) {
      const randomPage = Math.floor(Math.random() * Math.min(5, totalPagesCount)) + 1
      if (randomPage > 1) {
        const pagedResponse = await uepGetDataSearch({
          index_key: 'qucard',
          filters,
          sortKey: 'freq_desc',
          offset: (randomPage - 1) * 100,
          limit: 100,
        })
        const pagedCards = (pagedResponse?.hits?.hits || []).map(mapGameCard)
        if (pagedCards.length > 0) {
          candidateCards = pagedCards
        }
      }
    }

    rawCardsPool.value = shuffleItemsList(candidateCards)
    startSelectedGame()
  } catch (error: any) {
    toast.add({
      title: 'خطا در دریافت کلمات',
      description: error.data?.statusMessage || 'خطا در بارگذاری واژگان برای بازی.',
      color: 'red'
    })
  } finally {
    isLoadingCards.value = false
  }
}

watch(selectedDeckId, () => {
  if (selectedBoxNumber.value !== 'all') {
    selectedBoxNumber.value = 'all'
    // تغییر مقدار selectedBoxNumber خود به خود واچر آن را صدا می‌زند
  } else {
    fetchCardsPool()
  }
})

watch(selectedBoxNumber, () => {
  fetchCardsPool()
})

watch(activeGameMode, () => {
  startSelectedGame()
})

function startSelectedGame(): void {
  if (rawCardsPool.value.length === 0) return
  if (activeGameMode.value === 'match') {
    initMatchGame()
  } else if (activeGameMode.value === 'quiz') {
    initQuizGame()
  } else if (activeGameMode.value === 'scramble') {
    initScrambleGame()
  }
}

// ==========================================
// GAME 1: MATCH PAIRS (تطبیق و جفت‌یابی)
// ==========================================
interface MatchTile {
  tileId: string
  cardId: string
  type: 'arabic' | 'persian'
  text: string
  isMatched: boolean
  isSelected: boolean
  isWrong: boolean
}

const matchTilesList = ref<MatchTile[]>([])
const selectedArabicTile = ref<MatchTile | null>(null)
const selectedPersianTile = ref<MatchTile | null>(null)
const matchScore = ref(0)
const matchMistakesCount = ref(0)
const isMatchCompleted = ref(false)
const matchStartTime = ref(Date.now())
const matchElapsedTimeSeconds = ref(0)
let matchTimerInterval: any = null

function initMatchGame(): void {
  if (rawCardsPool.value.length < 2) {
    matchTilesList.value = []
    return
  }
  clearInterval(matchTimerInterval)

  // Pick up to 6 random cards
  const pickedCards = shuffleItemsList(rawCardsPool.value).slice(0, Math.min(6, rawCardsPool.value.length))

  const arabicTiles: MatchTile[] = pickedCards.map((cardItem) => ({
    tileId: `ar_${cardItem.id}`,
    cardId: cardItem.id,
    type: 'arabic',
    text: cleanArabicWord(cardItem.frontText),
    isMatched: false,
    isSelected: false,
    isWrong: false
  }))

  const persianTiles: MatchTile[] = pickedCards.map((cardItem) => ({
    tileId: `fa_${cardItem.id}`,
    cardId: cardItem.id,
    type: 'persian',
    text: cleanPersianMeaning(cardItem.backText, cardItem.notes),
    isMatched: false,
    isSelected: false,
    isWrong: false
  }))

  matchTilesList.value = [
    ...shuffleItemsList(arabicTiles),
    ...shuffleItemsList(persianTiles)
  ]

  selectedArabicTile.value = null
  selectedPersianTile.value = null
  isMatchCompleted.value = false
  matchScore.value = 0
  matchMistakesCount.value = 0
  matchStartTime.value = Date.now()
  matchElapsedTimeSeconds.value = 0

  matchTimerInterval = setInterval(() => {
    if (!isMatchCompleted.value) {
      matchElapsedTimeSeconds.value = Math.floor((Date.now() - matchStartTime.value) / 1000)
    }
  }, 1000)
}

function handleTileClick(tile: MatchTile): void {
  if (tile.isMatched || isMatchCompleted.value) return

  if (tile.type === 'arabic') {
    if (selectedArabicTile.value?.tileId === tile.tileId) {
      tile.isSelected = false
      selectedArabicTile.value = null
      return
    }
    if (selectedArabicTile.value) {
      selectedArabicTile.value.isSelected = false
    }
    tile.isSelected = true
    selectedArabicTile.value = tile
  } else {
    if (selectedPersianTile.value?.tileId === tile.tileId) {
      tile.isSelected = false
      selectedPersianTile.value = null
      return
    }
    if (selectedPersianTile.value) {
      selectedPersianTile.value.isSelected = false
    }
    tile.isSelected = true
    selectedPersianTile.value = tile
  }

  // Check matching if both are selected
  if (selectedArabicTile.value && selectedPersianTile.value) {
    checkMatchPair(selectedArabicTile.value, selectedPersianTile.value)
  }
}

function checkMatchPair(arabicTile: MatchTile, persianTile: MatchTile): void {
  if (arabicTile.cardId === persianTile.cardId) {
    // Correct Match
    arabicTile.isMatched = true
    persianTile.isMatched = true
    arabicTile.isSelected = false
    persianTile.isSelected = false
    selectedArabicTile.value = null
    selectedPersianTile.value = null
    matchScore.value += 10

    // Check if all matched
    const areAllMatched = matchTilesList.value.every((singleTile) => singleTile.isMatched)
    if (areAllMatched) {
      isMatchCompleted.value = true
      clearInterval(matchTimerInterval)
    }
  } else {
    // Incorrect Match
    arabicTile.isWrong = true
    persianTile.isWrong = true
    matchMistakesCount.value += 1

    setTimeout(() => {
      arabicTile.isWrong = false
      persianTile.isWrong = false
      arabicTile.isSelected = false
      persianTile.isSelected = false
      selectedArabicTile.value = null
      selectedPersianTile.value = null
    }, 600)
  }
}

// ==========================================
// GAME 2: SPEED QUIZ (مسابقه چهارگزینه‌ای)
// ==========================================
interface QuizQuestion {
  cardId: string
  arabicWord: string
  rootWord?: string
  frequency?: number
  correctMeaning: string
  optionsList: string[]
}

const quizQuestionsList = ref<QuizQuestion[]>([])
const currentQuizQuestionIndex = ref(0)
const quizSelectedOption = ref<string | null>(null)
const isQuizAnswerSubmitted = ref(false)
const quizScore = ref(0)
const quizStreakCount = ref(0)
const quizBestStreakCount = ref(0)
const isQuizFinished = ref(false)
const currentQuizQuestion = computed(() => quizQuestionsList.value[currentQuizQuestionIndex.value] || null)

function initQuizGame(): void {
  if (rawCardsPool.value.length < 4) {
    quizQuestionsList.value = []
    return
  }

  const shuffledCards = shuffleItemsList(rawCardsPool.value)
  const questionsCount = Math.min(10, shuffledCards.length)
  const generatedQuestions: QuizQuestion[] = []

  for (let i = 0; i < questionsCount; i++) {
    const targetCard = shuffledCards[i]
    const correctMeaning = cleanPersianMeaning(targetCard.backText, targetCard.notes)

    // Pick 3 distinct wrong options from other cards
    const otherCards = shuffledCards.filter((c) => c.id !== targetCard.id)
    const shuffledOthers = shuffleItemsList(otherCards)
    const wrongOptions: string[] = []

    for (const otherCard of shuffledOthers) {
      const wrongMeaning = cleanPersianMeaning(otherCard.backText, otherCard.notes)
      if (wrongMeaning && wrongMeaning !== correctMeaning && !wrongOptions.includes(wrongMeaning)) {
        wrongOptions.push(wrongMeaning)
        if (wrongOptions.length === 3) break
      }
    }

    // Parse root/frequency if available from notes
    let rootWord = ''
    let frequency = 0
    if (targetCard.notes) {
      try {
        const parsed = JSON.parse(targetCard.notes)
        rootWord = parsed?.root || ''
        frequency = Number(parsed?.frequency) || 0
      } catch {}
    }

    const allOptions = shuffleItemsList([correctMeaning, ...wrongOptions])

    generatedQuestions.push({
      cardId: targetCard.id,
      arabicWord: cleanArabicWord(targetCard.frontText),
      rootWord,
      frequency,
      correctMeaning,
      optionsList: allOptions
    })
  }

  quizQuestionsList.value = generatedQuestions
  currentQuizQuestionIndex.value = 0
  quizSelectedOption.value = null
  isQuizAnswerSubmitted.value = false
  quizScore.value = 0
  quizStreakCount.value = 0
  quizBestStreakCount.value = 0
  isQuizFinished.value = false
}

function handleQuizSelectOption(selectedOption: string): void {
  if (isQuizAnswerSubmitted.value || !currentQuizQuestion.value) return

  quizSelectedOption.value = selectedOption
  isQuizAnswerSubmitted.value = true

  const isCorrect = selectedOption === currentQuizQuestion.value.correctMeaning
  if (isCorrect) {
    quizStreakCount.value += 1
    if (quizStreakCount.value > quizBestStreakCount.value) {
      quizBestStreakCount.value = quizStreakCount.value
    }
    const streakBonus = Math.min(15, quizStreakCount.value * 2)
    quizScore.value += 10 + streakBonus
  } else {
    quizStreakCount.value = 0
  }

  // Next question after short delay
  setTimeout(() => {
    if (currentQuizQuestionIndex.value + 1 < quizQuestionsList.value.length) {
      currentQuizQuestionIndex.value += 1
      quizSelectedOption.value = null
      isQuizAnswerSubmitted.value = false
    } else {
      isQuizFinished.value = true
    }
  }, 1200)
}

// ==========================================
// GAME 3: WORD SCRAMBLE (جورچین حروف کلمه)
// ==========================================
interface ScrambleLetterTile {
  letterId: string
  character: string
  isUsed: boolean
}

const scrambleCardsQueue = ref<any[]>([])
const currentScrambleIndex = ref(0)
const currentTargetWordArabic = ref('')
const currentFullArabicWord = ref('')
const currentTargetPersianMeaning = ref('')
const currentCardMetadata = ref<{ root?: string; frequency?: number } | null>(null)
const availableLettersList = ref<ScrambleLetterTile[]>([])
const placedLettersList = ref<ScrambleLetterTile[]>([])
const isScrambleWordCorrect = ref(false)
const isScrambleWordWrong = ref(false)
const isScrambleAnswerRevealed = ref(false)
const scrambleScore = ref(0)
const scrambleSolvedWordsCount = ref(0)

function initScrambleGame(): void {
  if (rawCardsPool.value.length === 0) {
    currentFullArabicWord.value = ''
    currentTargetPersianMeaning.value = ''
    availableLettersList.value = []
    placedLettersList.value = []
    return
  }

  // Filter words that have between 2 and 7 letters for clean gameplay
  const viableCards = rawCardsPool.value.filter((singleCard) => {
    const rawWord = cleanArabicWord(singleCard.frontText)
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '') // remove harakat for letter slots
      .trim()
    return rawWord.length >= 2 && rawWord.length <= 7
  })

  scrambleCardsQueue.value = shuffleItemsList(viableCards.length > 0 ? viableCards : rawCardsPool.value)
  currentScrambleIndex.value = 0
  scrambleScore.value = 0
  scrambleSolvedWordsCount.value = 0
  loadNextScrambleWord()
}

function loadNextScrambleWord(): void {
  if (currentScrambleIndex.value >= scrambleCardsQueue.value.length) {
    scrambleCardsQueue.value = shuffleItemsList(rawCardsPool.value)
    currentScrambleIndex.value = 0
  }

  const currentCard = scrambleCardsQueue.value[currentScrambleIndex.value]
  if (!currentCard) return

  const fullArabic = cleanArabicWord(currentCard.frontText)
  currentFullArabicWord.value = fullArabic

  // Stripped harakat for letter slots
  const lettersOnly = fullArabic.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').trim()

  currentTargetWordArabic.value = lettersOnly
  currentTargetPersianMeaning.value = cleanPersianMeaning(currentCard.backText, currentCard.notes)

  let root = ''
  let frequency = 0
  if (currentCard.notes) {
    try {
      const parsed = JSON.parse(currentCard.notes)
      root = parsed?.root || ''
      frequency = Number(parsed?.frequency) || 0
    } catch {}
  }
  currentCardMetadata.value = { root, frequency }

  const lettersArray = lettersOnly.split('').map((char, index) => ({
    letterId: `ltr_${index}_${char}_${Date.now()}`,
    character: char,
    isUsed: false
  }))

  availableLettersList.value = shuffleItemsList(lettersArray)
  placedLettersList.value = []
  isScrambleWordCorrect.value = false
  isScrambleWordWrong.value = false
  isScrambleAnswerRevealed.value = false
}

function handleAddScrambleLetter(letterItem: ScrambleLetterTile): void {
  if (letterItem.isUsed || isScrambleWordCorrect.value || isScrambleAnswerRevealed.value || isScrambleWordWrong.value) return

  letterItem.isUsed = true
  placedLettersList.value.push(letterItem)

  checkScrambleCompletion()
}

function handleRemovePlacedLetter(placedIndex: number): void {
  if (isScrambleWordCorrect.value || isScrambleAnswerRevealed.value || isScrambleWordWrong.value) return

  const removedTile = placedLettersList.value[placedIndex]
  if (!removedTile) return

  removedTile.isUsed = false
  placedLettersList.value.splice(placedIndex, 1)
}

function handleClearAllPlacedLetters(): void {
  if (isScrambleWordCorrect.value || isScrambleAnswerRevealed.value || isScrambleWordWrong.value) return
  for (const placedTile of placedLettersList.value) {
    placedTile.isUsed = false
  }
  placedLettersList.value = []
}

function handleShowScrambleAnswer(): void {
  if (isScrambleWordCorrect.value || isScrambleAnswerRevealed.value || isScrambleWordWrong.value) return

  isScrambleAnswerRevealed.value = true

  // Auto-fill placedLettersList with the correct sequence
  const correctLetters = currentTargetWordArabic.value.split('')
  placedLettersList.value = correctLetters.map((char, index) => ({
    letterId: `ans_${index}_${char}`,
    character: char,
    isUsed: true
  }))

  for (const availTile of availableLettersList.value) {
    availTile.isUsed = true
  }

  toast.add({
    title: 'پاسخ صحیح',
    description: `کلمه: «${currentFullArabicWord.value}»`,
    color: 'amber'
  })
}

function goToNextScrambleWord(): void {
  currentScrambleIndex.value += 1
  loadNextScrambleWord()
}

function checkScrambleCompletion(): void {
  if (placedLettersList.value.length !== currentTargetWordArabic.value.length) return

  const userBuiltWord = placedLettersList.value.map((tileItem) => tileItem.character).join('')
  if (userBuiltWord === currentTargetWordArabic.value) {
    isScrambleWordCorrect.value = true
    isScrambleWordWrong.value = false
    scrambleScore.value += 15
    scrambleSolvedWordsCount.value += 1

    toast.add({
      title: 'آفرین! کاملاً درست است',
      description: `کلمه «${currentFullArabicWord.value}» را به درستی ساختید. برای ادامه روی «کلمه بعدی» بزنید.`,
      color: 'green'
    })
  } else {
    // اشتباه پر شد: قرمز کن و بعد از چند لحظه خالی کن
    isScrambleWordWrong.value = true
    toast.add({
      title: 'ترتیب حروف اشتباه است',
      description: 'حروف دوباره خالی شدند، مجدداً تلاش کنید.',
      color: 'red'
    })

    setTimeout(() => {
      // خالی کردن حروف و بازگرداندن به حالت قابل انتخاب
      for (const placedTile of placedLettersList.value) {
        placedTile.isUsed = false
      }
      placedLettersList.value = []
      isScrambleWordWrong.value = false
    }, 750)
  }
}

// Initial fetch on mount
onMounted(() => {
  fetchCardsPool()
})

onUnmounted(() => {
  clearInterval(matchTimerInterval)
})
</script>

<template>
  <div class="w-full space-y-6 max-w-5xl mx-auto pb-16">
    <!-- Top Header -->
    <div class="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
      <div>
        <h2 class="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
          <UIcon name="i-heroicons-puzzle-piece" class="w-7 h-7 text-indigo-600" />
          <span>بازی‌های یادگیری واژگان</span>
        </h2>
        <p class="text-xs text-slate-500 mt-1">
          تمرین و تثبیت لذت‌بخش کلمات قرآن با بازی‌های سرگرم‌کننده و تعاملی.
        </p>
      </div>

      <!-- Filters (Deck + Box) -->
      <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto">
        <!-- Deck Source Filter -->
        <div class="flex items-center gap-2 flex-1 sm:flex-initial">
          <span class="text-xs text-slate-500 shrink-0 font-medium">دسته کلمات:</span>
          <USelectMenu
            v-model="selectedDeckId"
            :options="deckSelectOptions"
            value-attribute="value"
            option-attribute="label"
            class="w-full sm:w-56"
            size="sm"
          />
        </div>

        <!-- Box Filter -->
        <div class="flex items-center gap-2 flex-1 sm:flex-initial">
          <span class="text-xs text-slate-500 shrink-0 font-medium">جعبه:</span>
          <USelectMenu
            v-model="selectedBoxNumber"
            :options="boxSelectOptions"
            value-attribute="value"
            option-attribute="label"
            class="w-full sm:w-52"
            size="sm"
          />
        </div>
      </div>
    </div>

    <!-- Game Modes Switcher Tabs -->
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <button
        v-for="gameTab in gameModeTabs"
        :key="gameTab.id"
        type="button"
        class="p-4 rounded-2xl border text-right transition-all flex items-start gap-3 relative overflow-hidden"
        :class="[
          activeGameMode === gameTab.id
            ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-400 dark:border-indigo-600 shadow-md ring-2 ring-indigo-500/20'
            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-2xs'
        ]"
        @click="activeGameMode = gameTab.id"
      >
        <div
          class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors"
          :class="[
            activeGameMode === gameTab.id
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
          ]"
        >
          <UIcon :name="gameTab.icon" class="w-5 h-5" />
        </div>
        <div class="flex-1 min-w-0">
          <div class="font-bold text-sm text-slate-900 dark:text-white">
            {{ gameTab.label }}
          </div>
          <div class="text-[11px] text-slate-400 mt-0.5 leading-relaxed truncate">
            {{ gameTab.desc }}
          </div>
        </div>
      </button>
    </div>

    <!-- Loading State -->
    <div v-if="isLoadingCards" class="py-20 text-center text-slate-400 flex flex-col items-center justify-center gap-3">
      <UIcon name="i-heroicons-arrow-path" class="w-8 h-8 animate-spin text-indigo-600" />
      <span class="text-xs font-semibold">در حال دریافت کلمات از بانک واژگان...</span>
    </div>

    <!-- Empty Cards State -->
    <div
      v-else-if="rawCardsPool.length === 0"
      class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 sm:p-12 text-center space-y-4 shadow-xs"
    >
      <div class="w-16 h-16 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-500 mx-auto flex items-center justify-center">
        <UIcon name="i-heroicons-inbox" class="w-8 h-8" />
      </div>
      <div class="max-w-md mx-auto space-y-1.5">
        <h4 class="font-bold text-base text-slate-800 dark:text-slate-100">
          کلمه‌ای در این جعبه یا دسته یافت نشد
        </h4>
        <p class="text-xs text-slate-400 leading-relaxed">
          برای فیلتر انتخابی کارتی وجود ندارد. می‌توانید جعبه دیگری را بررسی کرده یا کلید زیر را برای بازی با همه جعبه‌ها بزنید.
        </p>
      </div>
      <div>
        <UButton
          size="sm"
          color="indigo"
          icon="i-heroicons-arrow-path"
          label="انتخاب همه جعبه‌ها"
          class="font-bold shadow-xs"
          @click="selectedBoxNumber = 'all'"
        />
      </div>
    </div>

    <!-- ======================================================== -->
    <!-- GAME 1: MATCH PAIRS                                      -->
    <!-- ======================================================== -->
    <div
      v-else-if="activeGameMode === 'match'"
      class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 shadow-xs space-y-6"
    >
      <!-- Game Top Bar -->
      <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h3 class="font-extrabold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <span>بازی جفت‌یابی و تطبیق واژگان</span>
          </h3>
          <p class="text-xs text-slate-400 mt-0.5">
            ابتدا یک کلمه عربی و سپس معنی فارسی متناظر آن را انتخاب کنید.
          </p>
        </div>

        <div class="flex items-center gap-4 text-xs font-bold">
          <div class="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600">
            <UIcon name="i-heroicons-star" class="w-4 h-4" />
            <span>امتیاز: {{ toPersianDigits(matchScore) }}</span>
          </div>

          <div class="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            <UIcon name="i-heroicons-clock" class="w-4 h-4" />
            <span>زمان: {{ toPersianDigits(matchElapsedTimeSeconds) }} ثانیه</span>
          </div>

          <UButton
            size="xs"
            color="gray"
            variant="ghost"
            icon="i-heroicons-arrow-path"
            label="دست جدید"
            @click="initMatchGame"
          />
        </div>
      </div>

      <!-- Not enough cards for match (< 2 cards) -->
      <div
        v-if="rawCardsPool.length < 2"
        class="py-12 text-center space-y-4 bg-amber-50/60 dark:bg-amber-950/20 rounded-2xl border border-amber-200 dark:border-amber-800/40 p-6"
      >
        <div class="w-14 h-14 rounded-full bg-amber-100 dark:bg-amber-900 text-amber-600 mx-auto flex items-center justify-center">
          <UIcon name="i-heroicons-information-circle" class="w-8 h-8" />
        </div>
        <div>
          <h4 class="font-bold text-base text-slate-900 dark:text-white">
            تعداد کارت‌های این جعبه برای بازی جفت‌یابی کافی نیست
          </h4>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">
            برای بازی تطبیق و جفت‌یابی حداقل ۲ کارت نیاز است.
          </p>
        </div>
        <UButton
          color="indigo"
          icon="i-heroicons-arrow-path"
          label="انتخاب همه جعبه‌ها"
          class="font-bold shadow-md"
          @click="selectedBoxNumber = 'all'"
        />
      </div>

      <!-- Completed Screen -->
      <div
        v-else-if="isMatchCompleted"
        class="py-12 text-center space-y-4 bg-emerald-50/60 dark:bg-emerald-950/20 rounded-2xl border border-emerald-200 dark:border-emerald-800/40 p-6"
      >
        <div class="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-900 text-emerald-600 mx-auto flex items-center justify-center">
          <UIcon name="i-heroicons-trophy" class="w-8 h-8" />
        </div>
        <div>
          <h4 class="font-black text-lg text-emerald-900 dark:text-emerald-300">
            آفرین! تمامی کلمات با موفقیت جفت شدند
          </h4>
          <p class="text-xs text-emerald-700 dark:text-emerald-400 mt-1">
            امتیاز کسب‌شده: {{ toPersianDigits(matchScore) }} | زمان ثبت‌شده: {{ toPersianDigits(matchElapsedTimeSeconds) }} ثانیه | تعداد خطا: {{ toPersianDigits(matchMistakesCount) }}
          </p>
        </div>
        <UButton
          color="emerald"
          icon="i-heroicons-arrow-path"
          label="بازی مجدد با ۶ واژه جدید"
          class="font-bold shadow-md"
          @click="initMatchGame"
        />
      </div>

      <!-- Match Tiles Grid -->
      <div v-else class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
        <button
          v-for="tile in matchTilesList"
          :key="tile.tileId"
          type="button"
          class="min-h-24 p-3 rounded-2xl border text-center transition-all flex flex-col items-center justify-center relative select-none"
          :class="[
            tile.isMatched
              ? 'opacity-0 pointer-events-none scale-90'
              : tile.isWrong
                ? 'bg-rose-100 border-rose-400 text-rose-700 animate-bounce'
                : tile.isSelected
                  ? 'bg-indigo-600 border-indigo-600 text-white shadow-lg ring-2 ring-indigo-400 scale-105'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-indigo-400 hover:shadow-md'
          ]"
          :disabled="tile.isMatched"
          @click="handleTileClick(tile)"
        >
          <span
            :class="[
              tile.type === 'arabic'
                ? 'font-arabic text-xl sm:text-2xl font-bold leading-normal'
                : 'text-xs sm:text-sm font-semibold'
            ]"
          >
            {{ tile.text }}
          </span>
          <span class="text-[9px] mt-1 opacity-60">
            {{ tile.type === 'arabic' ? 'عربی' : 'معنی' }}
          </span>
        </button>
      </div>
    </div>

    <!-- ======================================================== -->
    <!-- GAME 2: SPEED QUIZ                                       -->
    <!-- ======================================================== -->
    <div
      v-else-if="activeGameMode === 'quiz'"
      class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 shadow-xs space-y-6"
    >
      <!-- Top Bar -->
      <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h3 class="font-extrabold text-base text-slate-900 dark:text-white">
            مسابقه چهارگزینه‌ای سرعتی
          </h3>
          <p class="text-xs text-slate-400 mt-0.5">
            معنی صحیح واژه نمایش داده‌شده را از بین ۴ گزینه انتخاب کنید.
          </p>
        </div>

        <div class="flex items-center gap-4 text-xs font-bold">
          <div class="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600">
            <UIcon name="i-heroicons-star" class="w-4 h-4" />
            <span>امتیاز: {{ toPersianDigits(quizScore) }}</span>
          </div>

          <div
            v-if="quizStreakCount > 1"
            class="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950 text-amber-600 animate-pulse"
          >
            <UIcon name="i-heroicons-fire" class="w-4 h-4" />
            <span>پیوسته: {{ toPersianDigits(quizStreakCount) }}</span>
          </div>

          <div class="text-slate-400">
            سؤال {{ toPersianDigits(currentQuizQuestionIndex + 1) }} از {{ toPersianDigits(quizQuestionsList.length) }}
          </div>
        </div>
      </div>

      <!-- Not enough cards for quiz (< 4 cards) -->
      <div
        v-if="rawCardsPool.length < 4"
        class="py-12 text-center space-y-4 bg-amber-50/60 dark:bg-amber-950/20 rounded-2xl border border-amber-200 dark:border-amber-800/40 p-6"
      >
        <div class="w-14 h-14 rounded-full bg-amber-100 dark:bg-amber-900 text-amber-600 mx-auto flex items-center justify-center">
          <UIcon name="i-heroicons-information-circle" class="w-8 h-8" />
        </div>
        <div>
          <h4 class="font-bold text-base text-slate-900 dark:text-white">
            تعداد کارت‌های این جعبه برای مسابقه چهارگزینه‌ای کافی نیست
          </h4>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">
            برای این مسابقه حداقل به ۴ کارت نیاز است. می‌توانید جعبه دیگری را بررسی کرده یا همه جعبه‌ها را انتخاب نمایید.
          </p>
        </div>
        <UButton
          color="indigo"
          icon="i-heroicons-arrow-path"
          label="انتخاب همه جعبه‌ها"
          class="font-bold shadow-md"
          @click="selectedBoxNumber = 'all'"
        />
      </div>

      <!-- Quiz Finished View -->
      <div
        v-else-if="isQuizFinished"
        class="py-12 text-center space-y-4 bg-indigo-50/60 dark:bg-indigo-950/20 rounded-2xl border border-indigo-200 dark:border-indigo-800/40 p-6"
      >
        <div class="w-14 h-14 rounded-full bg-indigo-100 dark:bg-indigo-900 text-indigo-600 mx-auto flex items-center justify-center">
          <UIcon name="i-heroicons-check-badge" class="w-8 h-8" />
        </div>
        <div>
          <h4 class="font-black text-lg text-slate-900 dark:text-white">
            دوره ۱۰ سؤالی به پایان رسید!
          </h4>
          <p class="text-xs text-slate-500 mt-1">
            مجموع امتیاز کسب‌شده: <strong>{{ toPersianDigits(quizScore) }}</strong> | بیشترین پاسخ متوالی درست: <strong>{{ toPersianDigits(quizBestStreakCount) }}</strong>
          </p>
        </div>
        <UButton
          color="indigo"
          icon="i-heroicons-arrow-path"
          label="شروع آزمون ۱۰ سؤالی جدید"
          class="font-bold shadow-md"
          @click="initQuizGame"
        />
      </div>

      <!-- Quiz Active Question Card -->
      <div v-else-if="currentQuizQuestion" class="space-y-6">
        <!-- Question Presentation -->
        <div class="p-8 rounded-3xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 text-center space-y-3">
          <span class="text-xs text-slate-400 font-medium">معنی این واژه کدام است؟</span>
          <div class="font-arabic text-4xl sm:text-5xl font-black text-slate-900 dark:text-white py-2 leading-relaxed">
            {{ currentQuizQuestion.arabicWord }}
          </div>
          <div v-if="currentQuizQuestion.rootWord || currentQuizQuestion.frequency" class="flex items-center justify-center gap-2 text-xs text-slate-400">
            <span v-if="currentQuizQuestion.rootWord" class="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              ریشه: <strong class="font-arabic">{{ currentQuizQuestion.rootWord }}</strong>
            </span>
            <span v-if="currentQuizQuestion.frequency" class="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              تکرار: {{ toPersianDigits(currentQuizQuestion.frequency) }} بار
            </span>
          </div>
        </div>

        <!-- 4 Options Grid -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            v-for="(optionText, optIndex) in currentQuizQuestion.optionsList"
            :key="optIndex"
            type="button"
            class="p-4 rounded-2xl border text-right transition-all flex items-center justify-between text-sm font-semibold select-none"
            :class="[
              isQuizAnswerSubmitted
                ? optionText === currentQuizQuestion.correctMeaning
                  ? 'bg-emerald-500 text-white border-emerald-600 shadow-md ring-2 ring-emerald-300'
                  : optionText === quizSelectedOption
                    ? 'bg-rose-500 text-white border-rose-600'
                    : 'bg-white dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-400 opacity-60'
                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-indigo-400 hover:bg-indigo-50/30 dark:hover:bg-indigo-950/20 shadow-2xs'
            ]"
            :disabled="isQuizAnswerSubmitted"
            @click="handleQuizSelectOption(optionText)"
          >
            <span>{{ optionText }}</span>
            <span
              class="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold"
              :class="[
                isQuizAnswerSubmitted && optionText === currentQuizQuestion.correctMeaning
                  ? 'bg-white text-emerald-600'
                  : isQuizAnswerSubmitted && optionText === quizSelectedOption
                    ? 'bg-white text-rose-600'
                    : 'bg-slate-100 dark:bg-slate-700 text-slate-400'
              ]"
            >
              {{ ['الف', 'ب', 'ج', 'د'][optIndex] }}
            </span>
          </button>
        </div>
      </div>
    </div>

    <!-- ======================================================== -->
    <!-- GAME 3: WORD SCRAMBLE                                    -->
    <!-- ======================================================== -->
    <div
      v-else-if="activeGameMode === 'scramble'"
      class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 shadow-xs space-y-6"
    >
      <!-- Top Bar -->
      <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h3 class="font-extrabold text-base text-slate-900 dark:text-white">
            جورچین حروف و کلمه‌سازی
          </h3>
          <p class="text-xs text-slate-400 mt-0.5">
            با توجه به معنی فارسی داده‌شده، حروف کلمه عربی را به ترتیب درست بچینید.
          </p>
        </div>

        <div class="flex items-center gap-3 text-xs font-bold flex-wrap">
          <div class="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600">
            <UIcon name="i-heroicons-star" class="w-4 h-4" />
            <span>امتیاز: {{ toPersianDigits(scrambleScore) }}</span>
          </div>

          <div class="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600">
            <UIcon name="i-heroicons-check-circle" class="w-4 h-4" />
            <span>حل‌شده: {{ toPersianDigits(scrambleSolvedWordsCount) }}</span>
          </div>

          <!-- کلمه بعدی در هدر -->
          <UButton
            size="sm"
            color="indigo"
            icon="i-heroicons-arrow-left"
            label="کلمه بعدی"
            class="font-bold shadow-xs"
            @click="goToNextScrambleWord"
          />
        </div>
      </div>

      <!-- Meaning Box with Action Buttons Front & Center -->
      <div class="p-5 sm:p-6 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-800/40 text-center space-y-3">
        <span class="text-xs text-amber-700 dark:text-amber-300 font-medium">معنی فارسی کلمه:</span>
        <div class="text-base sm:text-xl font-bold text-slate-900 dark:text-white">
          {{ currentTargetPersianMeaning }}
        </div>

        <!-- Action Buttons In Front of User's Eyes -->
        <div class="flex items-center justify-center gap-2.5 pt-3 border-t border-amber-200/60 dark:border-amber-800/40 flex-wrap">
          <UButton
            size="sm"
            color="indigo"
            icon="i-heroicons-arrow-left"
            label="کلمه بعدی"
            class="font-bold shadow-sm"
            @click="goToNextScrambleWord"
          />

          <UButton
            size="sm"
            color="amber"
            variant="soft"
            icon="i-heroicons-eye"
            label="دیدن جواب"
            :disabled="isScrambleWordCorrect || isScrambleAnswerRevealed || isScrambleWordWrong"
            class="font-semibold shadow-xs"
            @click="handleShowScrambleAnswer"
          />

          <UButton
            size="sm"
            color="gray"
            variant="ghost"
            icon="i-heroicons-backspace"
            label="پاک کردن حروف"
            :disabled="placedLettersList.length === 0 || isScrambleWordCorrect || isScrambleAnswerRevealed || isScrambleWordWrong"
            @click="handleClearAllPlacedLetters"
          />
        </div>
      </div>

      <!-- Result Banner when Answer is Revealed or Solved -->
      <div
        v-if="isScrambleWordCorrect || isScrambleAnswerRevealed"
        class="p-4 rounded-2xl border text-center space-y-3 transition-all"
        :class="[
          isScrambleWordCorrect
            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700/60'
            : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/60'
        ]"
      >
        <div class="flex items-center justify-center gap-2 flex-wrap">
          <UIcon
            :name="isScrambleWordCorrect ? 'i-heroicons-check-circle' : 'i-heroicons-information-circle'"
            class="w-6 h-6"
            :class="isScrambleWordCorrect ? 'text-emerald-600' : 'text-amber-600'"
          />
          <span class="text-xs font-bold" :class="isScrambleWordCorrect ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'">
            {{ isScrambleWordCorrect ? 'آفرین! کلمه را درست ساختید:' : 'پاسخ صحیح کلمه:' }}
          </span>
          <span class="font-arabic font-extrabold text-3xl text-slate-900 dark:text-white px-2">
            {{ currentFullArabicWord }}
          </span>
        </div>

        <div v-if="currentCardMetadata?.root" class="text-xs text-slate-500">
          ریشه: <strong class="font-arabic">{{ currentCardMetadata.root }}</strong>
          <span v-if="currentCardMetadata.frequency"> | تکرار در قرآن: {{ toPersianDigits(currentCardMetadata.frequency) }} بار</span>
        </div>

        <div class="pt-1 flex justify-center">
          <UButton
            size="md"
            color="indigo"
            icon="i-heroicons-arrow-left"
            label="رفتن به کلمه بعدی"
            class="font-black px-6 shadow-md"
            @click="goToNextScrambleWord"
          />
        </div>
      </div>

      <!-- Placed Letters Slots -->
      <div class="space-y-2">
        <div class="flex items-center justify-between text-xs text-slate-400">
          <span>
            {{
              isScrambleWordWrong
                ? 'اشتباه بود! در حال خالی کردن حروف...'
                : isScrambleAnswerRevealed
                  ? 'حروف چیده شده طبق پاسخ صحیح:'
                  : 'کلمه ساخته‌شده شما (کلیک روی هر حرف برای حذف):'
            }}
          </span>
          <button
            type="button"
            class="text-rose-500 hover:underline font-medium text-xs"
            :disabled="placedLettersList.length === 0 || isScrambleWordCorrect || isScrambleAnswerRevealed || isScrambleWordWrong"
            @click="handleClearAllPlacedLetters"
          >
            پاک کردن همه
          </button>
        </div>

        <div
          class="flex items-center justify-center gap-2 min-h-16 p-3 rounded-2xl border transition-colors flex-wrap"
          :class="[
            isScrambleWordWrong
              ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-400 dark:border-rose-700 ring-2 ring-rose-400/30'
              : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700/80'
          ]"
        >
          <template v-if="placedLettersList.length > 0">
            <button
              v-for="(placedTile, pIndex) in placedLettersList"
              :key="`placed_${pIndex}`"
              type="button"
              class="w-12 h-14 rounded-xl border font-arabic text-2xl font-black flex items-center justify-center transition-all shadow-xs"
              :class="[
                isScrambleWordWrong
                  ? 'bg-rose-500 text-white border-rose-600 scale-105 shadow-md ring-2 ring-rose-300'
                  : isScrambleWordCorrect
                    ? 'bg-emerald-500 text-white border-emerald-600 scale-105 shadow-md'
                    : isScrambleAnswerRevealed
                      ? 'bg-amber-500 text-white border-amber-600'
                      : 'bg-white dark:bg-slate-700 border-indigo-300 dark:border-indigo-600 text-indigo-700 dark:text-indigo-300 hover:bg-rose-50 hover:border-rose-400 hover:text-rose-600 cursor-pointer'
              ]"
              :disabled="isScrambleWordCorrect || isScrambleAnswerRevealed || isScrambleWordWrong"
              title="برای حذف این حرف کلیک کنید"
              @click="handleRemovePlacedLetter(pIndex)"
            >
              {{ placedTile.character }}
            </button>
          </template>
          <span v-else class="text-xs text-slate-400">
            حروف را از باکس پایین انتخاب کنید تا اینجا قرار گیرند...
          </span>
        </div>
      </div>

      <!-- Available Letters Bank -->
      <div class="space-y-2 pt-2">
        <span class="text-xs text-slate-500 font-medium block text-center">
          حروف موجود برای کلمه‌سازی:
        </span>

        <div class="flex items-center justify-center gap-2.5 flex-wrap">
          <button
            v-for="availTile in availableLettersList"
            :key="availTile.letterId"
            type="button"
            class="w-12 h-14 rounded-xl border font-arabic text-2xl font-bold flex items-center justify-center transition-all select-none"
            :class="[
              availTile.isUsed
                ? 'opacity-20 pointer-events-none bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white hover:border-indigo-500 hover:bg-indigo-50 dark:hover:bg-slate-700 shadow-xs'
            ]"
            :disabled="availTile.isUsed || isScrambleWordCorrect || isScrambleAnswerRevealed || isScrambleWordWrong"
            @click="handleAddScrambleLetter(availTile)"
          >
            {{ availTile.character }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
