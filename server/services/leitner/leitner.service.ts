import dayjs from 'dayjs'

export interface LeitnerSettingsConfiguration {
  totalBoxCount: number
  boxIntervalsInDays: number[]
  dailyNewCardsLimit: number
}

export const DEFAULT_LEITNER_CONFIGURATION: LeitnerSettingsConfiguration = {
  totalBoxCount: 5,
  boxIntervalsInDays: [1, 2, 4, 7, 14],
  dailyNewCardsLimit: 10
}

export const BOX_ORDINAL_NAMES: Record<number, string> = {
  1: 'جعبه اول',
  2: 'جعبه دوم',
  3: 'جعبه سوم',
  4: 'جعبه چهارم',
  5: 'جعبه پنجم'
}

export function getBoxOrdinalTitle(boxNumber: number): string {
  return BOX_ORDINAL_NAMES[boxNumber] || `جعبه شماره ${boxNumber}`
}

export function parseIntervalsConfiguration(intervalsString?: string): number[] {
  if (!intervalsString) {
    return [...DEFAULT_LEITNER_CONFIGURATION.boxIntervalsInDays]
  }

  const parsedNumbersList = intervalsString
    .split(',')
    .map(singleItem => Number.parseInt(singleItem.trim(), 10))
    .filter(numericValue => !Number.isNaN(numericValue) && numericValue > 0)

  if (parsedNumbersList.length === 0) {
    return [...DEFAULT_LEITNER_CONFIGURATION.boxIntervalsInDays]
  }

  return parsedNumbersList
}

export function calculateNextReviewDate(
  currentBoxNumber: number,
  intervalsInDaysList: number[],
  baseDate: Date = new Date()
): Date {
  const boxIndex = Math.max(0, currentBoxNumber - 1)
  const intervalInDays = intervalsInDaysList[boxIndex] ?? intervalsInDaysList[intervalsInDaysList.length - 1] ?? 1

  return dayjs(baseDate).add(intervalInDays, 'day').toDate()
}

export interface ReviewEvaluationInput {
  currentBoxNumber: number
  isAnswerCorrect: boolean
  totalBoxCount: number
  intervalsInDaysList: number[]
  consecutiveCorrectCount: number
  totalCorrectCount: number
  totalIncorrectCount: number
  currentDate?: Date
}

export interface ReviewEvaluationResult {
  nextBoxNumber: number
  nextReviewDate: Date
  isLearned: boolean
  isNewCard: boolean
  newConsecutiveCorrectCount: number
  newTotalCorrectCount: number
  newTotalIncorrectCount: number
}

export function evaluateCardReview(input: ReviewEvaluationInput): ReviewEvaluationResult {
  const evaluationDate = input.currentDate ?? new Date()

  if (input.isAnswerCorrect) {
    const isAtHighestBox = input.currentBoxNumber >= input.totalBoxCount
    const nextBoxNumber = isAtHighestBox ? input.totalBoxCount : input.currentBoxNumber + 1
    const isLearned = isAtHighestBox
    const nextReviewDate = calculateNextReviewDate(nextBoxNumber, input.intervalsInDaysList, evaluationDate)

    return {
      nextBoxNumber,
      nextReviewDate,
      isLearned,
      isNewCard: false,
      newConsecutiveCorrectCount: input.consecutiveCorrectCount + 1,
      newTotalCorrectCount: input.totalCorrectCount + 1,
      newTotalIncorrectCount: input.totalIncorrectCount
    }
  }

  // On incorrect answer, card falls back to Box 1
  const nextBoxNumber = 1
  const nextReviewDate = calculateNextReviewDate(1, input.intervalsInDaysList, evaluationDate)

  return {
    nextBoxNumber,
    nextReviewDate,
    isLearned: false,
    isNewCard: false,
    newConsecutiveCorrectCount: 0,
    newTotalCorrectCount: input.totalCorrectCount,
    newTotalIncorrectCount: input.totalIncorrectCount + 1
  }
}

/**
 * نرمال‌سازی متون عربی و فارسی برای جستجوی دقیق:
 * - حذف کامل اعراب و حرکات قرآنی (فتحه، کسره، ضمه، تنوین، تشدید، سکون، الف کوتاه و علامت‌های قاریان)
 * - یکسان‌سازی الف‌ها (آ، أ، إ، ٱ به ا)
 * - یکسان‌سازی ی‌ها (ي، ى، ئ به ی)
 * - یکسان‌سازی ک‌ها (ك به ک)
 * - یکسان‌سازی ت گرد و هاء (ة، ۀ به ه)
 * - حذف نیم‌فاصله، کشیدگی (تطویل ـ) و نویسه‌های نامرئی
 * - تبدیل اعداد فارسی/عربی به اعداد استاندارد
 */
export function normalizeArabicPersianText(inputText: string): string {
  if (!inputText) return ''
  return inputText
    // حذف اعراب و نشانه‌های صوتی قرآن (Tashkeel / Harakat)
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    // یکدست‌سازی انواع الف
    .replace(/[آأإٱ]/g, 'ا')
    // یکدست‌سازی ی عربی و فارسی
    .replace(/[يىئ]/g, 'ی')
    // یکدست‌سازی ک
    .replace(/ك/g, 'ک')
    // یکدست‌سازی ة و ۀ
    .replace(/[ةۀ]/g, 'ه')
    // حذف نیم‌فاصله‌ها و کاراکترهای نامرئی
    .replace(/[\u200C\u200B\uFEFF\u00AD]/g, '')
    // حذف کشیدگی (تطویل)
    .replace(/ـ/g, '')
    // تبدیل ارقام عربی و فارسی به لاتین
    .replace(/[۰٠]/g, '0')
    .replace(/[۱١]/g, '1')
    .replace(/[۲٢]/g, '2')
    .replace(/[۳٣]/g, '3')
    .replace(/[۴٤]/g, '4')
    .replace(/[۵٥]/g, '5')
    .replace(/[۶٦]/g, '6')
    .replace(/[۷٧]/g, '7')
    .replace(/[۸٨]/g, '8')
    .replace(/[۹٩]/g, '9')
    .trim()
    .toLowerCase()
}

/**
 * حذف علائم نگارشی و فاصله‌ها جهت تطبیق ریشه‌ها (مانند م - و - ت با موت)
 */
export function stripNonLetterCharacters(inputText: string): string {
  if (!inputText) return ''
  return inputText.replace(/[\s\-_/\\()«»[\]{},.،:;!؟?]/g, '')
}

export interface SearchMatchEvaluationResult {
  isMatch: boolean
  isFrontMatch: boolean
  isBackMatch: boolean
  relevanceScore: number
}

/**
 * ارزیابی تطابق هوشمند جستجو با رویه و پشت کارت
 */
export function evaluateCardSearchMatch(
  frontText: string,
  backText: string,
  notesText: string | null | undefined,
  tagsText: string | null | undefined,
  rawSearchQuery: string
): SearchMatchEvaluationResult {
  const normalizedQuery = normalizeArabicPersianText(rawSearchQuery)
  if (!normalizedQuery) {
    return { isMatch: true, isFrontMatch: false, isBackMatch: false, relevanceScore: 0 }
  }

  const queryStripped = stripNonLetterCharacters(normalizedQuery)
  const queryTokensList = normalizedQuery.split(/\s+/).filter(Boolean)

  const normalizedFront = normalizeArabicPersianText(frontText)
  const normalizedBack = normalizeArabicPersianText(backText)
  const normalizedNotes = normalizeArabicPersianText(notesText || '')
  const normalizedTags = normalizeArabicPersianText(tagsText || '')

  const strippedFront = stripNonLetterCharacters(normalizedFront)
  const strippedBack = stripNonLetterCharacters(normalizedBack)

  let isFrontMatch = false
  let isBackMatch = false
  let isNotesOrTagsMatch = false
  let relevanceScore = 0

  // ۱. بررسی تطابق مستقیم در رویه کارت
  if (normalizedFront.includes(normalizedQuery)) {
    isFrontMatch = true
    relevanceScore += normalizedFront === normalizedQuery ? 150 : 80
  } else if (queryStripped.length >= 2 && strippedFront.includes(queryStripped)) {
    isFrontMatch = true
    relevanceScore += strippedFront === queryStripped ? 140 : 70
  }

  // ۲. بررسی تطابق مستقیم در پشت کارت
  if (normalizedBack.includes(normalizedQuery)) {
    isBackMatch = true
    relevanceScore += 50
  } else if (queryStripped.length >= 2 && strippedBack.includes(queryStripped)) {
    isBackMatch = true
    relevanceScore += 40
  }

  // ۳. بررسی توضیحات و برچسب‌ها
  if (normalizedNotes.includes(normalizedQuery) || normalizedTags.includes(normalizedQuery)) {
    isNotesOrTagsMatch = true
    relevanceScore += 20
  }

  // ۴. در صورتی که جستجو چندکلمه‌ای باشد (مانند "روزی رساندن" یا "مردن و سکون")
  if (!isFrontMatch && !isBackMatch && queryTokensList.length > 1) {
    const combinedFullText = `${normalizedFront} ${normalizedBack} ${normalizedNotes} ${normalizedTags}`
    const areAllTokensPresent = queryTokensList.every(singleToken => {
      const singleTokenStripped = stripNonLetterCharacters(singleToken)
      return combinedFullText.includes(singleToken) ||
        (singleTokenStripped.length >= 2 && (strippedFront.includes(singleTokenStripped) || strippedBack.includes(singleTokenStripped)))
    })

    if (areAllTokensPresent) {
      isFrontMatch = queryTokensList.some(singleToken => normalizedFront.includes(singleToken))
      isBackMatch = queryTokensList.some(singleToken => normalizedBack.includes(singleToken))
      relevanceScore += 35
    }
  }

  const isMatch = isFrontMatch || isBackMatch || isNotesOrTagsMatch
  return {
    isMatch,
    isFrontMatch,
    isBackMatch,
    relevanceScore
  }
}

/**
 * بر زدن تصادفی آرایه بر اساس الگوریتم فیشر-یتس (Fisher-Yates)
 */
export function shuffleItemsList<T>(sourceItemsList: T[]): T[] {
  const clonedItemsList = [...sourceItemsList]
  for (let currentIndex = clonedItemsList.length - 1; currentIndex > 0; currentIndex--) {
    const randomPickIndex = Math.floor(Math.random() * (currentIndex + 1))
    const temporaryItem = clonedItemsList[currentIndex]
    clonedItemsList[currentIndex] = clonedItemsList[randomPickIndex]
    clonedItemsList[randomPickIndex] = temporaryItem
  }
  return clonedItemsList
}
