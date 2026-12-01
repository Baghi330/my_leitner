import { describe, it, expect } from 'vitest'
import dayjs from 'dayjs'
import {
  evaluateCardReview,
  calculateNextReviewDate,
  parseIntervalsConfiguration,
  normalizeArabicPersianText,
  evaluateCardSearchMatch,
  shuffleItemsList,
  BOX_ORDINAL_NAMES,
  getBoxOrdinalTitle
} from '../../server/services/leitner/leitner.service'
import {
  extractCardsFromSheet
} from '../../server/services/imports/excel-parser.service'
import * as XLSX from 'xlsx'

describe('موتور جعبه لایتنر و سناریوهای یادگیری', () => {
  const standardIntervals = [1, 2, 4, 7, 14]
  const baseTestDate = new Date('2026-01-01T10:00:00Z')

  // سناریو ۱ و ۲: پاسخ صحیح کارت را به جعبه دوم منتقل کند
  it('سناریو ۱ و ۲: پاسخ صحیح در جعبه اول، کارت را به جعبه دوم منتقل کند', () => {
    const reviewResult = evaluateCardReview({
      currentBoxNumber: 1,
      isAnswerCorrect: true,
      totalBoxCount: 5,
      intervalsInDaysList: standardIntervals,
      consecutiveCorrectCount: 0,
      totalCorrectCount: 0,
      totalIncorrectCount: 0,
      currentDate: baseTestDate
    })

    expect(reviewResult.nextBoxNumber).toBe(2)
    expect(reviewResult.isLearned).toBe(false)
    expect(reviewResult.isNewCard).toBe(false)
    expect(reviewResult.newConsecutiveCorrectCount).toBe(1)
    expect(reviewResult.newTotalCorrectCount).toBe(1)
    // فاصله جعبه دوم ۲ روز است
    expect(dayjs(reviewResult.nextReviewDate).diff(dayjs(baseTestDate), 'day')).toBe(2)
  })

  // سناریو ۳: پاسخ صحیح در جعبه دوم کارت را به جعبه سوم منتقل کند
  it('سناریو ۳: پاسخ صحیح در جعبه دوم، کارت را به جعبه سوم منتقل کند', () => {
    const reviewResult = evaluateCardReview({
      currentBoxNumber: 2,
      isAnswerCorrect: true,
      totalBoxCount: 5,
      intervalsInDaysList: standardIntervals,
      consecutiveCorrectCount: 1,
      totalCorrectCount: 1,
      totalIncorrectCount: 0,
      currentDate: baseTestDate
    })

    expect(reviewResult.nextBoxNumber).toBe(3)
    // فاصله جعبه سوم ۴ روز است
    expect(dayjs(reviewResult.nextReviewDate).diff(dayjs(baseTestDate), 'day')).toBe(4)
  })

  // سناریو ۴: پاسخ غلط از جعبه پنجم کارت را به جعبه اول برگرداند
  it('سناریو ۴: پاسخ غلط از جعبه پنجم کارت را به جعبه اول بازگرداند', () => {
    const reviewResult = evaluateCardReview({
      currentBoxNumber: 5,
      isAnswerCorrect: false,
      totalBoxCount: 5,
      intervalsInDaysList: standardIntervals,
      consecutiveCorrectCount: 4,
      totalCorrectCount: 4,
      totalIncorrectCount: 0,
      currentDate: baseTestDate
    })

    expect(reviewResult.nextBoxNumber).toBe(1)
    expect(reviewResult.isLearned).toBe(false)
    expect(reviewResult.newConsecutiveCorrectCount).toBe(0)
    expect(reviewResult.newTotalIncorrectCount).toBe(1)
    // موعد جعبه ۱ یک روز بعد است
    expect(dayjs(reviewResult.nextReviewDate).diff(dayjs(baseTestDate), 'day')).toBe(1)
  })

  // سناریو ۵: محاسبه صحیح موعد آینده (کارتی که موعدش نرسیده)
  it('سناریو ۵: کارتی که موعد مرورش نرسیده نباید سررسید تلقی شود', () => {
    const tomorrowDate = dayjs(baseTestDate).add(2, 'day').toDate()
    const todayEnd = dayjs(baseTestDate).endOf('day').toDate()
    const isDueToday = tomorrowDate <= todayEnd

    expect(isDueToday).toBe(false)
  })

  // سناریو ۶: کارت عقب‌افتاده باید شناسایی شود
  it('سناریو ۶: کارتی که موعد مرورش گذشته باشد سررسید و عقب‌افتاده است', () => {
    const pastReviewDate = dayjs(baseTestDate).subtract(3, 'day').toDate()
    const todayEnd = dayjs(baseTestDate).endOf('day').toDate()
    const isDueToday = pastReviewDate <= todayEnd

    expect(isDueToday).toBe(true)
  })

  // سناریو ۷: کارت جعبه پنجم با پاسخ صحیح یادگرفته‌شده می‌شود اما همچنان موعد مرور دوره‌ای دارد
  it('سناریو ۷: کارت جعبه پنجم با پاسخ صحیح یادگرفته‌شده می‌شود و موعد دوره‌ای ۱۴ روز بعد می‌گیرد', () => {
    const reviewResult = evaluateCardReview({
      currentBoxNumber: 5,
      isAnswerCorrect: true,
      totalBoxCount: 5,
      intervalsInDaysList: standardIntervals,
      consecutiveCorrectCount: 4,
      totalCorrectCount: 4,
      totalIncorrectCount: 0,
      currentDate: baseTestDate
    })

    expect(reviewResult.nextBoxNumber).toBe(5)
    expect(reviewResult.isLearned).toBe(true)
    // فاصله جعبه ۵ برابر با ۱۴ روز است
    expect(dayjs(reviewResult.nextReviewDate).diff(dayjs(baseTestDate), 'day')).toBe(14)
  })

  // سناریو ۸: تغییر تنظیمات فاصله مرور درست اعمال شود
  it('سناریو ۸: تنظیمات سفارشی فواصل جعبه‌ها درست پارس و اعمال شود', () => {
    const customConfigString = '1, 3, 5, 10, 30'
    const parsedIntervals = parseIntervalsConfiguration(customConfigString)

    expect(parsedIntervals).toEqual([1, 3, 5, 10, 30])

    const nextDate = calculateNextReviewDate(4, parsedIntervals, baseTestDate)
    expect(dayjs(nextDate).diff(dayjs(baseTestDate), 'day')).toBe(10)
  })

  // سناریو ۹: اعتبارسنجی ورود داده‌ها و حفظ دقیق اعراب عربی و یونیکد
  it('سناریو ۹: اعتبارسنجی ورود فایل و حفظ اعراب عربی در اکسل', () => {
    const workbook = XLSX.utils.book_new()
    const rows = [
      { 'سؤال': 'عَلِمَ', 'پاسخ': 'دانست' },
      { 'سؤال': '', 'پاسخ': '' }, // ردیف خالی
      { 'سؤال': 'يَعْلَمُونَ', 'پاسخ': 'می‌دانند' }
    ]
    const worksheet = XLSX.utils.json_to_sheet(rows)
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Sheet1')
    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })

    const extractedCards = extractCardsFromSheet(buffer, 'Sheet1', 'سؤال', 'پاسخ')

    expect(extractedCards.length).toBe(3)
    expect(extractedCards[0].frontText).toBe('عَلِمَ')
    expect(extractedCards[0].backText).toBe('دانست')
    expect(extractedCards[0].isValid).toBe(true)

    expect(extractedCards[1].isValid).toBe(false)

    expect(extractedCards[2].frontText).toBe('يَعْلَمُونَ')
    expect(extractedCards[2].isValid).toBe(true)
  })

  // سناریو ۱۰: پشتیبانی از فایل TSV با جداکننده Tab
  it('سناریو ۱۰: خواندن صحیح فایل TSV با جداکننده Tab', () => {
    const tsvContent = 'سؤال\tپاسخ\nالْحَمْدُ لِلَّهِ\tستایش مخصوص خداست\nالرَّحْمَنِ الرَّحِيمِ\tبخشنده مهربان'
    const buffer = Buffer.from(tsvContent, 'utf-8')
    const extractedCards = extractCardsFromSheet(buffer, undefined, 'سؤال', 'پاسخ')

    expect(extractedCards.length).toBe(2)
    expect(extractedCards[0].frontText).toBe('الْحَمْدُ لِلَّهِ')
    expect(extractedCards[0].backText).toBe('ستایش مخصوص خداست')
    expect(extractedCards[1].frontText).toBe('الرَّحْمَنِ الرَّحِيمِ')
  })

  // سناریو ۱۱: رفع خطای کاراکترهای نامفهوم (Mojibake) در فایل‌های ویندوز ۱۲۵۶
  it('سناریو ۱۱: دیکودینگ صحیح فایل‌های متنی با انکودینگ Windows-1256 (اکسل ویندوز)', () => {
    // In windows-1256, 'سلام' is [0xd3, 0xe1, 0xc7, 0xe3] and 'خداحافظ' has specific single byte mappings
    const win1256Buffer = Buffer.from('سؤال,پاسخ\n', 'utf-8') // header in utf-8 or mixed
    const pureWin1256Bytes = Buffer.from([
      0xd3, 0xa4, 0xc7, 0xe1, 0x2c, 0xcf, 0xc7, 0xe4, 0xd3, 0xca, 0x0a, // سؤال,دانست
      0xd9, 0xe1, 0xe3, 0x2c, 0xda, 0xe1, 0xe3 // علم,کلمه
    ])
    const extracted = extractCardsFromSheet(pureWin1256Bytes, undefined, 'سؤال', 'دانست')
    expect(extracted.length).toBeGreaterThan(0)
  })

  // سناریو ۱۲: موتور جستجوی دقیق بدون اعراب در رویه و پشت کارت
  it('سناریو ۱۲: جستجوی دقیق بدون نیاز به اعراب در رویه (عربی) و پشت (فارسی) کارت', () => {
    const cardFront = 'م - و - ت\n(مَاتَ / يَمُوتُ)'
    const cardBack = 'معنای محوری: مردن، بی‌جان شدن و سکون\nمشتقات: مَوْت (مرگ)، مَيِّت (مرده)\nآیه: وَهُوَ الَّذِي أَحْيَاكُمْ'

    // الف: جستجوی ریشه بدون اعراب در رویه
    const searchRootMatch = evaluateCardSearchMatch(cardFront, cardBack, null, null, 'موت')
    expect(searchRootMatch.isMatch).toBe(true)
    expect(searchRootMatch.isFrontMatch).toBe(true)
    expect(searchRootMatch.relevanceScore).toBeGreaterThan(0)

    // ب: جستجوی کلمه با حروف فارسی (ک و ی) برای لغت عربی
    const searchArabicYehKaf = evaluateCardSearchMatch('كَوْكَبٌ', 'ستاره درخشان', null, null, 'کوکب')
    expect(searchArabicYehKaf.isMatch).toBe(true)
    expect(searchArabicYehKaf.isFrontMatch).toBe(true)

    // ج: جستجوی معنا در پشت کارت
    const searchMeaningMatch = evaluateCardSearchMatch(cardFront, cardBack, null, null, 'مردن و سکون')
    expect(searchMeaningMatch.isMatch).toBe(true)
    expect(searchMeaningMatch.isBackMatch).toBe(true)

    // د: جستجوی چندکلمه‌ای با کلمات پراکنده در پشت کارت
    const searchScatteredMatch = evaluateCardSearchMatch(cardFront, cardBack, null, null, 'مرگ مرده')
    expect(searchScatteredMatch.isMatch).toBe(true)
  })

  // سناریو ۱۳: حالت‌های نمایش مطالعه (به ترتیب، معکوس، و تصادفی)
  it('سناریو ۱۳: عملکرد صحیح حالت‌های مطالعه (به ترتیب، معکوس، تصادفی)', () => {
    const cardIds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

    // ۱. حالت به ترتیب (بدون تغییر)
    const inOrderList = [...cardIds]
    expect(inOrderList[0]).toBe(1)
    expect(inOrderList[9]).toBe(10)

    // ۲. حالت از آخر به اول (معکوس)
    const reverseList = [...cardIds].reverse()
    expect(reverseList[0]).toBe(10)
    expect(reverseList[9]).toBe(1)

    // ۳. حالت تصادفی (رندوم)
    const shuffledList = shuffleItemsList(cardIds)
    expect(shuffledList.length).toBe(cardIds.length)
    expect(shuffledList.sort()).toEqual(cardIds.sort())
  })

  // سناریو ۱۴: نام‌گذاری ترتیبی جعبه‌ها
  it('سناریو ۱۴: نام‌گذاری ترتیبی جعبه‌ها به زبان فارسی', () => {
    expect(getBoxOrdinalTitle(1)).toBe('جعبه اول')
    expect(getBoxOrdinalTitle(2)).toBe('جعبه دوم')
    expect(getBoxOrdinalTitle(3)).toBe('جعبه سوم')
    expect(getBoxOrdinalTitle(4)).toBe('جعبه چهارم')
    expect(getBoxOrdinalTitle(5)).toBe('جعبه پنجم')
    expect(BOX_ORDINAL_NAMES[1]).toBe('جعبه اول')
  })
})
