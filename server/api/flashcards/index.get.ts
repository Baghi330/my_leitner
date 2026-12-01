import { exec } from 'child_process'
import { promisify } from 'util'
import { prisma } from '../../utils/prisma'
import { requireAuthenticatedUser } from '../../utils/auth'
import { evaluateCardSearchMatch } from '../../services/leitner/leitner.service'

const execPromise = promisify(exec)
const MEMORY_VERSE_CACHE = new Map<string, any>()

const SURAH_NAMES_PERSIAN: Record<number, string> = {
  1: 'فاتحه', 2: 'بقره', 3: 'آل‌عمران', 4: 'نساء', 5: 'مائده', 6: 'انعام',
  7: 'اعراف', 8: 'انفال', 9: 'توبه', 10: 'یونس', 11: 'هود', 12: 'یوسف',
  13: 'رعد', 14: 'ابراهیم', 15: 'حجر', 16: 'نحل', 17: 'اسراء', 18: 'کهف',
  19: 'مریم', 20: 'طه', 21: 'انبیاء', 22: 'حج', 23: 'مؤمنون', 24: 'نور',
  25: 'فرقان', 26: 'شعراء', 27: 'نمل', 28: 'قصص', 29: 'عنکبوت', 30: 'روم',
  31: 'لقمان', 32: 'سجده', 33: 'احزاب', 34: 'سبأ', 35: 'فاطر', 36: 'یس',
  37: 'صافات', 38: 'ص', 39: 'زمر', 40: 'غافر', 41: 'فصلت', 42: 'شوری',
  43: 'زخرف', 44: 'دخان', 45: 'جاثیه', 46: 'احقاف', 47: 'محمد', 48: 'فتح',
  49: 'حجرات', 50: 'ق', 51: 'ذاریات', 52: 'طور', 53: 'نجم', 54: 'قمر',
  55: 'الرحمن', 56: 'واقعه', 57: 'حدید', 58: 'مجادله', 59: 'حشر', 60: 'ممتحنه',
  61: 'صف', 62: 'جمعه', 63: 'منافقون', 64: 'تغابن', 65: 'طلاق', 66: 'تحریم',
  67: 'ملک', 68: 'قلم', 69: 'حاقه', 70: 'معارج', 71: 'نوح', 72: 'جن',
  73: 'مزمل', 74: 'مدثر', 75: 'قیامت', 76: 'انسان', 77: 'مرسلات', 78: 'نبأ',
  79: 'نازعات', 80: 'عبس', 81: 'تکویر', 82: 'انفطار', 83: 'مطففین', 84: 'انشقاق',
  85: 'بروج', 86: 'طارق', 87: 'اعلی', 88: 'غاشیه', 89: 'فجر', 90: 'بلد',
  91: 'شمس', 92: 'لیل', 93: 'ضحی', 94: 'شرح', 95: 'تین', 96: 'علق',
  97: 'قدر', 98: 'بینه', 99: 'زلزله', 100: 'عادیات', 101: 'قارعه', 102: 'تکاثر',
  103: 'عصر', 104: 'همزه', 105: 'فیل', 106: 'قریش', 107: 'ماعون', 108: 'کوثر',
  109: 'کافرون', 110: 'نصر', 111: 'مسد', 112: 'اخلاص', 113: 'فلق', 114: 'ناس'
}

function toPersianDigits(value: number | string): string {
  return String(value).replace(/[0-9]/g, (char) => '۰۱۲۳۴۵۶۷۸۹'[Number(char)])
}

const COMMON_GLOSS_MAP: Record<string, string> = {
  // قَالَ (say)
  'say': 'می‌گوید',
  'says': 'می‌گوید',
  'said': 'گفت / فرمود',
  'he said': 'گفت / فرمود',
  'she said': 'گفت',
  'they say': 'می‌گویند',
  'they said': 'گفتند',
  'they (will) say': 'خواهند گفت',
  'they will say': 'خواهند گفت',
  '[thus] they will say': 'بدین‌سان خواهند گفت',
  'so we said': 'پس گفتیم',
  'and we said': 'و گفتیم',
  'we said': 'گفتیم',
  'we say': 'می‌گوییم',
  'you say': 'می‌گویید',
  '(do) you say': 'آیا می‌گویید؟',
  'you said': 'گفتید',
  'it is said': 'گفته می‌شود / گفته شد',
  'it was said': 'گفته شد',
  'say!': 'بگو',

  // كَانَ (be)
  'is': 'است / هست',
  'was': 'بود',
  'were': 'بودند',
  'he was': 'بود',
  'they were': 'بودند',
  'we were': 'بودیم',
  'you were': 'بودید',
  'be!': 'باش',
  'to be': 'بودن',

  // عَلِمَ (know)
  'know': 'می‌داند',
  'knows': 'می‌داند',
  'he knows': 'می‌داند',
  'they know': 'می‌دانند',
  'you know': 'می‌دانید',
  'we know': 'می‌دانیم',
  'i know': 'می‌دانم',
  'knew': 'دانست',
  'he knew': 'دانست',
  'they knew': 'دانستند',
  'we knew': 'دانستیم',
  'you knew': 'دانستید',
  'know!': 'بدانید / بدان',

  // آمَنَ (believe)
  'believe': 'ایمان می‌آورد',
  'believes': 'ایمان می‌آورد',
  'believed': 'ایمان آورد',
  'he believed': 'ایمان آورد',
  'they believed': 'ایمان آوردند',
  'they believe': 'ایمان می‌آورند',
  'you believed': 'ایمان آوردید',
  'we believed': 'ایمان آوردیم',
  'believe!': 'ایمان بیاورید',

  // كَفَرَ (disbelieve)
  'disbelieve': 'کفر می‌ورزد / انکار می‌کند',
  'disbelieves': 'کفر می‌ورزد',
  'disbelieved': 'کفر ورزید / انکار کرد',
  'they disbelieved': 'کفر ورزیدند',
  'they disbelieve': 'کفر می‌ورزند',

  // جَعَلَ (make / place / set)
  'make': 'قرار می‌دهد / می‌سازد',
  'makes': 'قرار می‌دهد',
  'made': 'قرار داد / ساخت',
  'he made': 'قرار داد',
  'they made': 'قرار دادند',
  'we made': 'قرار دادیم',
  'set': 'نهاد / قرار داد',

  // جَاءَ (come)
  'come': 'می‌آید',
  'comes': 'می‌آید',
  'came': 'آمد',
  'he came': 'آمد',
  'they came': 'آمدند',
  'come!': 'بیایید',

  // عَمِلَ (do / work)
  'do': 'انجام می‌دهد',
  'does': 'انجام می‌دهد',
  'did': 'انجام داد / عمل کرد',
  'they did': 'انجام دادند / عمل کردند',
  'work': 'عمل می‌کند',
  'worked': 'عمل کرد',

  // رَأَى (see)
  'see': 'می‌بیند',
  'sees': 'می‌بیند',
  'saw': 'دید',
  'he saw': 'دید',
  'they saw': 'دیدند',
  'we saw': 'دیدیم',

  // خَلَقَ (create)
  'create': 'می‌آفریند',
  'creates': 'می‌آفریند',
  'created': 'آفرید',
  'he created': 'آفرید',
  'we created': 'آفریدیم',
  'they created': 'آفریدند',
  'was created': 'آفریده شد',

  // أَنزَلَ (send down)
  'sent down': 'نازل کرد / فرو فرستاد',
  'we sent down': 'نازل کردیم',
  'revealed': 'وحی کرد / نازل فرمود',
  'we revealed': 'نازل کردیم',

  // دَعَا (call / pray)
  'call': 'فرا می‌خواند',
  'calls': 'می‌خواند',
  'called': 'فراخواند / دعا کرد',
  'they called': 'فراخواندند',
  'call!': 'بخوان / دعا کن',

  // هَدَى (guide)
  'guide': 'هدایت می‌کند',
  'guides': 'هدایت می‌کند',
  'he guides': 'هدایت می‌کند',
  'guided': 'هدایت کرد',
  'we guided': 'هدایت کردیم',
  'guide!': 'هدایت فرما',

  // اتَّقَى (fear / guard against evil)
  'fear': 'پروا دارد / می‌ترسد',
  'feared': 'پروا داشت',
  'they feared': 'پروا داشتند',
  'fear!': 'تقوا پیشه کنید / پروا بدارید',

  // عَتَلَ (drag / push violently)
  'drag': 'پرتاب کردن / کشیدن',
  'drag him': 'او را پرتاب کنید / بکشید',
  'and drag him': 'و او را پرتاب کنید',

  // بَرَأَ / تُبْرِئُ (heal / cure)
  'cure': 'درمان کردن / شفا دادن',
  'and i cure': 'و درمان می‌کنم / و شفا می‌دهم',
  'i cure': 'درمان می‌کنم / شفا می‌دهم',
  'heal': 'شفا دادن',
  'and you heal': 'و شفا می‌دهی',
  'you heal': 'شفا می‌دهی',

  // أَخَذَ (take / seize)
  'take': 'گرفتن / برداشتن',
  'take him': 'او را بگیرید',
  'and take him': 'و او را بگیرید',
  'seize': 'فرا گرفتن / گرفتن',
  'seize him': 'او را بگیرید',
  'and seize him': 'و او را بگیرید',
  'they seized': 'گرفتند / فرا گرفتند',
  'he seized': 'فرا گرفت / گرفت',

  // خَرَّ (fall / fall down)
  'fell down': 'افتاد پایین / بر زمین افتاد',
  'and fell down': 'و افتاد پایین',
  'fell': 'افتاد / به زمین افتاد',
  'and fell': 'و افتاد / و به زمین افتاد',
  'they fell': 'افتادند / به سجده افتادند',
  'and they fell': 'و افتادند / و به سجده افتادند',
  'he fell': 'افتاد / بر زمین افتاد',
  'and he fell': 'و افتاد / و بر زمین افتاد',
  'fall down': 'افتادن / به سجده افتادن',
  'fall': 'می‌افتد / فرود می‌آید',

  // تَعْرَىٰ (unclothe)
  'you will be unclothed': 'برهنه خواهید شد',
  '(you will be unclothed)': 'برهنه خواهید شد',
  'unclothed': 'برهنه / بدون لباس',
  'unclothe': 'برهنه شدن / عریان گشتن'
}

const IRREGULAR_PAST_VERBS = new Set([
  'fell', 'went', 'came', 'took', 'saw', 'spoke', 'threw', 'fled', 'gave', 'brought',
  'bought', 'taught', 'thought', 'sought', 'found', 'became', 'began', 'forgot', 'forgave',
  'broke', 'chose', 'drove', 'ate', 'drank', 'blew', 'knew', 'grew', 'swore', 'tore',
  'wore', 'wrote', 'rose', 'arose', 'ran', 'met', 'led', 'heard', 'held', 'struck',
  'stood', 'sent', 'spent', 'built', 'lost', 'left', 'kept', 'slept', 'sold', 'told',
  'shook', 'shone', 'cast', 'cut', 'put', 'set', 'bid', 'said', 'paid', 'laid', 'made'
])

function conjugatePersianVerbFromBase(
  baseMeaning: string,
  pronoun: string,
  tense: 'past' | 'present' | 'future',
  isImperative: boolean,
  isPassive: boolean
): string {
  if (!baseMeaning) return ''
  const first = baseMeaning.split(/[\/,]/)[0].trim()

  const compoundMatch = first.match(/^(.*?)\s+(دادن|کردن|آوردن|ورزیدن|ساختن|زدن|شدن|داشتن|نهادن|یافتن|بردن|کشیدن)$/)
  if (compoundMatch) {
    const head = compoundMatch[1].trim()
    const aux = compoundMatch[2]

    if (isImperative) {
      if (aux === 'دادن') return `${head} دهید / بدهید`
      if (aux === 'کردن') return `${head} کنید`
      if (aux === 'آوردن') return `${head} بیاورید`
      if (aux === 'ورزیدن') return `${head} بورزید`
      if (aux === 'ساختن') return `${head} بسازید`
      if (aux === 'زدن') return `${head} بزنید`
      if (aux === 'داشتن') return `${head} بدارید`
      if (aux === 'بردن') return `${head} ببرید`
      if (aux === 'کشیدن') return `${head} بکشید`
      return `${head}ید`
    }

    if (isPassive) {
      if (tense === 'past') {
        if (pronoun === 'they') return `${head} شدند`
        return `${head} شد`
      }
      if (pronoun === 'they') return `${head} می‌شوند`
      return `${head} می‌شود`
    }

    if (tense === 'past') {
      const pastStem = aux.replace(/ن$/, '')
      if (pronoun === 'they') return `${head} ${pastStem}ند`
      if (pronoun === 'we') return `${head} ${pastStem}یم`
      if (pronoun === 'you') return `${head} ${pastStem}ید`
      if (pronoun === 'i') return `${head} ${pastStem}م`
      return `${head} ${pastStem}`
    }

    if (tense === 'future') {
      const pastStem = aux.replace(/ن$/, '')
      if (pronoun === 'they') return `${head} خواهند ${pastStem}`
      if (pronoun === 'we') return `${head} خواهیم ${pastStem}`
      if (pronoun === 'you') return `${head} خواهید ${pastStem}`
      return `${head} خواهد ${pastStem}`
    }

    let presStem = ''
    if (aux === 'دادن') presStem = 'ده'
    else if (aux === 'کردن') presStem = 'کن'
    else if (aux === 'آوردن') presStem = 'آور'
    else if (aux === 'ورزیدن') presStem = 'ورز'
    else if (aux === 'ساختن') presStem = 'ساز'
    else if (aux === 'زدن') presStem = 'زن'
    else if (aux === 'شدن') presStem = 'شو'
    else if (aux === 'داشتن') presStem = 'دار'
    else if (aux === 'نهادن') presStem = 'نه'
    else if (aux === 'یافتن') presStem = 'یاب'
    else if (aux === 'بردن') presStem = 'بر'
    else if (aux === 'کشیدن') presStem = 'کش'

    if (presStem) {
      const mi = aux === 'آوردن' ? 'می‌آور' : `می‌${presStem}`
      if (pronoun === 'they') return `${head} ${mi}ند`
      if (pronoun === 'we') return `${head} ${mi}یم`
      if (pronoun === 'you') return `${head} ${mi}ید`
      if (pronoun === 'i') return `${head} ${mi}م`
      return `${head} ${mi}د`
    }
  }

  // افعال ساده متداول
  const simplePastStems: Record<string, { past: string, pres: string, miPres: string, imp: string }> = {
    'گفتن': { past: 'گفت', pres: 'گو', miPres: 'می‌گوید', imp: 'بگو / بگویید' },
    'آفریدن': { past: 'آفرید', pres: 'آفرین', miPres: 'می‌آفریند', imp: 'بیافرینید' },
    'دیدن': { past: 'دید', pres: 'بین', miPres: 'می‌بیند', imp: 'ببینید' },
    'شنیدن': { past: 'شنید', pres: 'شنو', miPres: 'می‌شنود', imp: 'بشنوید' },
    'دانستن': { past: 'دانست', pres: 'دان', miPres: 'می‌داند', imp: 'بدانید / بدان' },
    'آمدن': { past: 'آمد', pres: 'آی', miPres: 'می‌آید', imp: 'بیایید' },
    'رفتن': { past: 'رفت', pres: 'رو', miPres: 'می‌رود', imp: 'بروید' },
    'کشیدن': { past: 'کشید', pres: 'کش', miPres: 'می‌کشد', imp: 'بکشید' },
    'یافتن': { past: 'یافت', pres: 'یاب', miPres: 'می‌یابد', imp: 'بیابید' }
  }

  for (const [inf, cfg] of Object.entries(simplePastStems)) {
    if (first.startsWith(inf)) {
      if (isImperative) return cfg.imp
      if (isPassive) return tense === 'past' ? `${cfg.past}ه شد` : `${cfg.past}ه می‌شود`
      if (tense === 'past') {
        if (pronoun === 'they') return `${cfg.past}ند`
        if (pronoun === 'we') return `${cfg.past}یم`
        if (pronoun === 'you') return `${cfg.past}ید`
        if (pronoun === 'i') return `${cfg.past}م`
        return cfg.past
      }
      if (tense === 'future') {
        if (pronoun === 'they') return `خواهند ${cfg.past}`
        if (pronoun === 'we') return `خواهیم ${cfg.past}`
        if (pronoun === 'you') return `خواهید ${cfg.past}`
        return `خواهد ${cfg.past}`
      }
      if (pronoun === 'they') return `می‌${cfg.pres}ند`
      if (pronoun === 'we') return `می‌${cfg.pres}یم`
      if (pronoun === 'you') return `می‌${cfg.pres}ید`
      if (pronoun === 'i') return `می‌${cfg.pres}م`
      return cfg.miPres
    }
  }

  return first
}

function translateEnglishGlossToPersian(rawGloss: string, basePersianMeaning = ''): string {
  if (!rawGloss) return ''
  const cleanedTagFree = rawGloss.replace(/<[^>]*>/g, '').trim()
  let normalized = cleanedTagFree.toLowerCase()
    .replace(/\[d\]/g, 'd')
    .replace(/\[ed\]/g, 'ed')
    .replace(/\[s\]/g, 's')
    .replace(/\s+/g, ' ')

  if (COMMON_GLOSS_MAP[normalized]) {
    return COMMON_GLOSS_MAP[normalized]
  }

  let prefix = ''
  if (/^(\[and\]|and|&)\s+/i.test(normalized)) {
    prefix = 'و '
    normalized = normalized.replace(/^(\[and\]|and|&)\s+/, '')
  } else if (/^(\[so\]|so)\s+/i.test(normalized)) {
    prefix = 'پس '
    normalized = normalized.replace(/^(\[so\]|so)\s+/, '')
  } else if (/^(\[then\]|then)\s+/i.test(normalized)) {
    prefix = 'سپس '
    normalized = normalized.replace(/^(\[then\]|then)\s+/, '')
  } else if (/^(\[thus\]|thus)\s+/i.test(normalized)) {
    prefix = 'بدین‌سان '
    normalized = normalized.replace(/^(\[thus\]|thus)\s+/, '')
  } else if (/^(\[that\]|that)\s+/i.test(normalized)) {
    prefix = 'که '
    normalized = normalized.replace(/^(\[that\]|that)\s+/, '')
  }

  if (COMMON_GLOSS_MAP[normalized]) {
    return prefix + COMMON_GLOSS_MAP[normalized]
  }

  let isQuestion = false
  let pronoun = ''
  let tense: 'past' | 'present' | 'future' = 'present'
  let isImperative = normalized.endsWith('!') || /^(make|let|say|call|guide|fear|believe|ask|enter|give|bring|drag|take|seize|look)\b/i.test(normalized)

  if (/^(should we|shall we)\s+/i.test(normalized)) {
    isQuestion = true
    pronoun = 'we'
    prefix += 'آیا ما '
    normalized = normalized.replace(/^(should we|shall we)\s+/, '')
  } else if (/^((do|did|\(do\)|\(did\)|will|\(will\)|shall|\(shall\)|should|can)\s+you)\s+/i.test(normalized)) {
    isQuestion = true
    pronoun = 'you'
    prefix += 'آیا شما '
    normalized = normalized.replace(/^((do|did|\(do\)|\(did\)|will|\(will\)|shall|\(shall\)|should|can)\s+you)\s+/, '')
  } else if (/^(\(do\)|\(did\)|do|did|\(will\)|will|shall|\(shall\)|should|can)\s+/i.test(normalized)) {
    isQuestion = true
    prefix += 'آیا '
    normalized = normalized.replace(/^(\(do\)|\(did\)|do|did|\(will\)|will|shall|\(shall\)|should|can)\s+/, '')
  }

  let objectLabel = ''
  if (normalized.endsWith(' him')) {
    objectLabel = 'او را '
    normalized = normalized.slice(0, -4).trim()
  } else if (normalized.endsWith(' them')) {
    objectLabel = 'آن‌ها را '
    normalized = normalized.slice(0, -5).trim()
  } else if (normalized.endsWith(' it')) {
    objectLabel = 'آن را '
    normalized = normalized.slice(0, -3).trim()
  } else if (normalized.endsWith(' us')) {
    objectLabel = 'ما را '
    normalized = normalized.slice(0, -3).trim()
  } else if (normalized.endsWith(' you')) {
    objectLabel = 'شما را '
    normalized = normalized.slice(0, -4).trim()
  } else if (normalized.endsWith(' me')) {
    objectLabel = 'مرا '
    normalized = normalized.slice(0, -3).trim()
  }

  if (COMMON_GLOSS_MAP[normalized]) {
    return prefix + objectLabel + COMMON_GLOSS_MAP[normalized] + (isQuestion ? '؟' : '')
  }

  if (!pronoun) {
    if (/^they\s+(\(will\)|will)\s+/i.test(normalized)) {
      pronoun = 'they'
      tense = 'future'
      normalized = normalized.replace(/^they\s+(\(will\)|will)\s+/, '')
    } else if (/^they\s+/i.test(normalized)) {
      pronoun = 'they'
      normalized = normalized.replace(/^they\s+/, '')
    } else if (/^we\s+(\(will\)|will)\s+/i.test(normalized)) {
      pronoun = 'we'
      tense = 'future'
      normalized = normalized.replace(/^we\s+(\(will\)|will)\s+/, '')
    } else if (/^we\s+/i.test(normalized)) {
      pronoun = 'we'
      normalized = normalized.replace(/^we\s+/, '')
    } else if (/^you\s+(\(will\)|will)\s+/i.test(normalized)) {
      pronoun = 'you'
      tense = 'future'
      normalized = normalized.replace(/^you\s+(\(will\)|will)\s+/, '')
    } else if (/^you\s+/i.test(normalized)) {
      pronoun = 'you'
      normalized = normalized.replace(/^you\s+/, '')
    } else if (/^he\s+(\(will\)|will)\s+/i.test(normalized)) {
      pronoun = 'he'
      tense = 'future'
      normalized = normalized.replace(/^he\s+(\(will\)|will)\s+/, '')
    } else if (/^he\s+/i.test(normalized)) {
      pronoun = 'he'
      normalized = normalized.replace(/^he\s+/, '')
    } else if (/^she\s+/i.test(normalized)) {
      pronoun = 'she'
      normalized = normalized.replace(/^she\s+/, '')
    } else if (/^i\s+(\(will\)|will)\s+/i.test(normalized)) {
      pronoun = 'i'
      tense = 'future'
      normalized = normalized.replace(/^i\s+(\(will\)|will)\s+/, '')
    } else if (/^i\s+/i.test(normalized)) {
      pronoun = 'i'
      normalized = normalized.replace(/^i\s+/, '')
    }
  }

  if (COMMON_GLOSS_MAP[normalized]) {
    return prefix + objectLabel + COMMON_GLOSS_MAP[normalized] + (isQuestion ? '؟' : '')
  }

  const wordsList = normalized.split(/\s+/)
  if (wordsList.some((w) => IRREGULAR_PAST_VERBS.has(w) || /ed$/.test(w))) {
    if (tense !== 'future') tense = 'past'
  }

  const isPassive = normalized.startsWith('is ') || normalized.startsWith('was ') || normalized.startsWith('were ') || normalized.startsWith('are ')

  if (basePersianMeaning && !/[a-zA-Z]/.test(basePersianMeaning)) {
    const conjugated = conjugatePersianVerbFromBase(basePersianMeaning, pronoun, tense, isImperative, isPassive)
    if (conjugated) {
      return prefix + objectLabel + conjugated + (isQuestion ? '؟' : '')
    }
  }

  return prefix + objectLabel + (COMMON_GLOSS_MAP[normalized] || normalized) + (isQuestion ? '؟' : '')
}

const GOOGLE_GLOSS_CACHE = new Map<string, string>()

async function translateAllVersesWithGoogle(
  versesList: Array<{ englishMeaning: string; persianMeaning: string }>,
  basePersianMeaning = ''
): Promise<void> {
  const uncachedList: Array<{ index: number; text: string }> = []

  for (let i = 0; i < versesList.length; i++) {
    const orig = versesList[i].englishMeaning.trim()
    const cleanKey = orig.replace(/[()]/g, '').trim().toLowerCase()
    if (COMMON_GLOSS_MAP[cleanKey]) {
      versesList[i].persianMeaning = COMMON_GLOSS_MAP[cleanKey]
    } else if (GOOGLE_GLOSS_CACHE.has(cleanKey)) {
      versesList[i].persianMeaning = GOOGLE_GLOSS_CACHE.get(cleanKey)!
    } else {
      uncachedList.push({ index: i, text: cleanKey })
    }
  }

  if (uncachedList.length > 0) {
    try {
      const uniqueTexts = Array.from(new Set(uncachedList.map((item) => item.text)))
      const payload = uniqueTexts.join('\n')
      const url =
        'https://translate.googleapis.com/translate_a/single?client=dict-chrome-ex&sl=en&tl=fa&dt=t&q=' +
        encodeURIComponent(payload)
      const response = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(4500)
      })
      const data = await response.json()
      const fullTranslatedText = data[0].map((x: any) => x[0] || '').join('')
      const lines = fullTranslatedText.split('\n')

      const translationMap = new Map<string, string>()
      for (let k = 0; k < uniqueTexts.length; k++) {
        let tr = (lines[k] || '').trim()
        if (tr.startsWith('برای ')) {
          tr = tr.replace(/^برای\s+/, '')
        }
        if (tr && !/[a-zA-Z]/.test(tr)) {
          translationMap.set(uniqueTexts[k], tr)
          GOOGLE_GLOSS_CACHE.set(uniqueTexts[k], tr)
        }
      }

      for (const item of uncachedList) {
        if (translationMap.has(item.text)) {
          versesList[item.index].persianMeaning = translationMap.get(item.text)!
        }
      }
    } catch {
      // Fallback below
    }
  }

  // Fallback for any items that didn't get translated
  for (const v of versesList) {
    if (!v.persianMeaning) {
      v.persianMeaning = translateEnglishGlossToPersian(v.englishMeaning, basePersianMeaning)
    }
  }
}

async function fetchQuranVersesFromCorpus(
  searchVersesUrl: string,
  requestedPageNumber = 1,
  basePersianMeaning = ''
) {
  let targetUrl = searchVersesUrl
  if (requestedPageNumber > 1) {
    if (targetUrl.includes('page=')) {
      targetUrl = targetUrl.replace(/page=[0-9]+/, `page=${requestedPageNumber}`)
    } else {
      targetUrl += `${targetUrl.includes('?') ? '&' : '?'}page=${requestedPageNumber}`
    }
  }

  // اولویت ۱: آی‌پی فعال و سریع کلودفلر (۱۰۴.۲۶.۱۰.۲۵۰)
  // اولویت ۲: آدرس مستقیم دی‌ان‌اس
  // اولویت ۳: آی‌پی جایگزین
  const strategies = [
    `curl -s -m 4 --resolve corpus.quran.com:443:104.26.10.250 "https://corpus.quran.com${targetUrl}"`,
    `curl -s -m 4 "https://corpus.quran.com${targetUrl}"`,
    `curl -s -m 4 --resolve corpus.quran.com:443:104.26.11.250 "https://corpus.quran.com${targetUrl}"`
  ]

  let rawHtmlContent = ''
  for (const cmd of strategies) {
    try {
      const { stdout } = await execPromise(cmd)
      if (stdout && stdout.includes('table class="taf"')) {
        rawHtmlContent = stdout
        break
      }
    } catch {
      // تست استراتژی بعدی
    }
  }

  const countMatch = /of\s*<b>([0-9]+)<\/b>\s*for/i.exec(rawHtmlContent)
  const totalCount = countMatch ? Number.parseInt(countMatch[1], 10) : 0

  const rowRegex = /<tr>\s*<td class="c1">\s*<span class="l">\(([0-9]+):([0-9]+):([0-9]+)\)<\/span>\s*<i class="ab">([\s\S]*?)<\/i><\/td>\s*<td class="c2"><a[^>]*>([\s\S]*?)<\/a><\/td>\s*<td class="c3">([\s\S]*?)<\/td>\s*<\/tr>/gi
  const versesList: Array<{
    location: string
    surahNumber: number
    surahName: string
    ayahNumber: number
    transliteration: string
    englishMeaning: string
    persianMeaning: string
    verseHtml: string
    addressText: string
  }> = []

  let regexMatchResult: RegExpExecArray | null
  while ((regexMatchResult = rowRegex.exec(rawHtmlContent)) !== null) {
    const surahNumber = Number.parseInt(regexMatchResult[1], 10)
    const ayahNumber = Number.parseInt(regexMatchResult[2], 10)
    const wordNumber = Number.parseInt(regexMatchResult[3], 10)
    const surahName = SURAH_NAMES_PERSIAN[surahNumber] || `سوره ${surahNumber}`
    const rawEnglishMeaning = regexMatchResult[5].trim()

    versesList.push({
      location: `${surahNumber}:${ayahNumber}:${wordNumber}`,
      surahNumber,
      surahName,
      ayahNumber,
      transliteration: regexMatchResult[4].trim(),
      englishMeaning: rawEnglishMeaning,
      persianMeaning: '',
      verseHtml: regexMatchResult[6].trim(),
      addressText: `سوره ${surahName}، آیه ${toPersianDigits(ayahNumber)}`
    })
  }

  await translateAllVersesWithGoogle(versesList, basePersianMeaning)

  const effectiveTotalCount = totalCount > 0 ? totalCount : versesList.length
  const totalPages = Math.max(1, Math.ceil(effectiveTotalCount / 50))
  const hasMore = requestedPageNumber < totalPages

  return {
    verses: versesList,
    totalCount: effectiveTotalCount,
    totalPages,
    currentPage: requestedPageNumber,
    hasMore
  }
}

async function loadTranslationMapByKeys(tableName: string, ayahKeys: string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>()
  if (ayahKeys.length === 0) return result
  try {
    const placeholders = ayahKeys.map(() => '?').join(',')
    const rows: Array<{ key: string; text: string }> = await prisma.$queryRawUnsafe(
      `SELECT key, text FROM ${tableName} WHERE key IN (${placeholders})`,
      ...ayahKeys
    )
    for (const row of rows) {
      result.set(row.key, row.text.replace(/\[\s*⺜\s*/g, '[= ').replace(/⺜/g, '='))
    }
  } catch {
    // در صورت عدم وجود جدول یا خطا
  }
  return result
}

async function attachQuranTranslations(verses: Array<any>): Promise<void> {
  if (!verses || verses.length === 0) return

  const missingMakarem = verses.filter((v) => !v.makaremTranslation)
  const missingShirvani = verses.filter((v) => !v.shirvaniTranslation)
  const locationsList = Array.from(new Set(verses.map((v) => v.location).filter(Boolean)))

  const ayahKeys = Array.from(
    new Set([...missingMakarem, ...missingShirvani].map((v) => `${v.surahNumber}:${v.ayahNumber}`))
  )

  const [makaremMap, shirvaniMap, wordMeaningMap] = await Promise.all([
    missingMakarem.length > 0 ? loadTranslationMapByKeys('QuranTranslation', ayahKeys) : Promise.resolve(new Map()),
    missingShirvani.length > 0 ? loadTranslationMapByKeys('QuranShirvaniTranslation', ayahKeys) : Promise.resolve(new Map()),
    (async () => {
      const map = new Map<string, string>()
      if (locationsList.length === 0) return map
      try {
        const placeholders = locationsList.map(() => '?').join(',')
        const rows: Array<{ location: string; persianMeaning: string }> = await prisma.$queryRawUnsafe(
          `SELECT location, persianMeaning FROM QuranWordTranslation WHERE location IN (${placeholders})`,
          ...locationsList
        )
        for (const row of rows) {
          if (row.persianMeaning) map.set(row.location, row.persianMeaning)
        }
      } catch {
        // جدول کلمه به کلمه در صورت عدم وجود نادیده گرفته شود
      }
      return map
    })()
  ])

  for (const verseItem of verses) {
    const ayahKey = `${verseItem.surahNumber}:${verseItem.ayahNumber}`
    if (!verseItem.makaremTranslation && makaremMap.has(ayahKey)) {
      verseItem.makaremTranslation = makaremMap.get(ayahKey) || ''
    }
    if (!verseItem.shirvaniTranslation && shirvaniMap.has(ayahKey)) {
      verseItem.shirvaniTranslation = shirvaniMap.get(ayahKey) || ''
    }
    if (verseItem.location && wordMeaningMap.has(verseItem.location) && !verseItem.persianMeaning) {
      verseItem.persianMeaning = wordMeaningMap.get(verseItem.location) || ''
    }
  }
}

async function getFilteredVersesByDerivative(
  searchVersesUrl: string,
  filterDerivative: string,
  requestedPage: number,
  basePersianMeaning: string
) {
  const derivativeCacheKey = `${searchVersesUrl}:derivative=${filterDerivative}:page=${requestedPage}`
  if (MEMORY_VERSE_CACHE.has(derivativeCacheKey)) {
    const cachedDerivativeResult = MEMORY_VERSE_CACHE.get(derivativeCacheKey)
    if (cachedDerivativeResult?.verses) {
      await attachQuranTranslations(cachedDerivativeResult.verses)
    }
    return cachedDerivativeResult
  }

  let allVerses: Array<any> = []
  try {
    const cachedPages: Array<{ cacheKey: string; dataJson: string }> = await prisma.$queryRawUnsafe(
      'SELECT cacheKey, dataJson FROM QuranVerseCache WHERE cacheKey LIKE ?',
      `${searchVersesUrl}:page=%`
    )
    if (cachedPages && cachedPages.length > 0) {
      cachedPages.sort((a, b) => {
        const pageA = Number.parseInt(a.cacheKey.split(':page=').pop() || '1', 10)
        const pageB = Number.parseInt(b.cacheKey.split(':page=').pop() || '1', 10)
        return pageA - pageB
      })
      for (const row of cachedPages) {
        try {
          const parsed = JSON.parse(row.dataJson)
          if (Array.isArray(parsed?.verses)) {
            allVerses.push(...parsed.verses)
          }
        } catch {
          // ignore malformed row
        }
      }
    }
  } catch {
    // fallback below if cache query fails
  }

  if (allVerses.length === 0) {
    const firstPage = await fetchQuranVersesFromCorpus(searchVersesUrl, 1, basePersianMeaning)
    allVerses.push(...(firstPage.verses || []))
  }

  const normalizedTarget = filterDerivative.trim()
  const matchingVerses = allVerses.filter((verseItem) => {
    const auuMatch = /<span class="auu">([^<]+)<\/span>/i.exec(verseItem.verseHtml || '')
    const highlightedWord = auuMatch ? auuMatch[1].trim() : ''
    return highlightedWord === normalizedTarget
  })

  const totalCount = matchingVerses.length
  const totalPages = Math.max(1, Math.ceil(totalCount / 50))
  const startIndex = (requestedPage - 1) * 50
  const paginatedVerses = matchingVerses.slice(startIndex, startIndex + 50)

  await attachQuranTranslations(paginatedVerses)

  const result = {
    verses: paginatedVerses,
    totalCount,
    totalPages,
    currentPage: requestedPage,
    hasMore: requestedPage < totalPages
  }
  MEMORY_VERSE_CACHE.set(derivativeCacheKey, result)
  return result
}

async function getVersesFromDatabaseByCard(
  cardId: string,
  filterDerivative: string,
  requestedPage: number,
  basePersianMeaning: string
) {
  try {
    const targetCard = await prisma.flashcard.findUnique({ where: { id: cardId } })
    if (!targetCard || !targetCard.notes) return null

    const parsedNotes = JSON.parse(targetCard.notes)
    let targetVersesList: string[] = []
    const highlightTargetWord = filterDerivative.trim()
    let derivativeTranslation = ''

    if (filterDerivative && Array.isArray(parsedNotes.derivatives)) {
      const d = parsedNotes.derivatives.find(
        (item: any) => (item.arabic || '').trim() === filterDerivative.trim()
      )
      if (d) {
        targetVersesList = Array.isArray(d.verses) ? d.verses : []
        derivativeTranslation = d.persian || ''
      }
    } else if (Array.isArray(parsedNotes.derivatives)) {
      for (const d of parsedNotes.derivatives) {
        if (Array.isArray(d.verses)) {
          for (const vKey of d.verses) {
            if (!targetVersesList.includes(vKey)) {
              targetVersesList.push(vKey)
            }
          }
        }
      }
    }

    if (targetVersesList.length === 0) return null

    const totalCount = targetVersesList.length
    const totalPages = Math.max(1, Math.ceil(totalCount / 50))
    const startIndex = (requestedPage - 1) * 50
    const pageVersesKeys = targetVersesList.slice(startIndex, startIndex + 50)

    const verses: Array<any> = []

    for (const vKey of pageVersesKeys) {
      const parts = vKey.split(':').map(Number)
      if (parts.length < 2) continue
      const [surahNum, ayahNum] = parts

      const wordsRows: Array<{ position: number; textUthmani: string; persianMeaning: string }> =
        await prisma.$queryRawUnsafe(
          'SELECT position, textUthmani, persianMeaning FROM QuranWordTranslation WHERE surah = ? AND ayah = ? ORDER BY position',
          surahNum,
          ayahNum
        )

      let verseHtml = ''
      let matchedWordMeaning = ''
      let matchedLocation = ''

      if (wordsRows.length > 0) {
        const htmlParts: string[] = []
        let hasHighlighted = false

        for (const w of wordsRows) {
          const cleanUthmani = w.textUthmani.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
          const cleanTarget = highlightTargetWord.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')

          if (
            !hasHighlighted &&
            cleanTarget &&
            (cleanUthmani.includes(cleanTarget) || cleanTarget.includes(cleanUthmani))
          ) {
            htmlParts.push(`<span class="auu">${w.textUthmani}</span>`)
            matchedWordMeaning = w.persianMeaning || ''
            matchedLocation = `${surahNum}:${ayahNum}:${w.position}`
            hasHighlighted = true
          } else {
            htmlParts.push(w.textUthmani)
          }
        }
        verseHtml = htmlParts.join(' ')
      } else {
        verseHtml = `آیه ${ayahNum} از سوره ${surahNum}`
      }

      const surahName = SURAH_NAMES_PERSIAN[surahNum] || `سوره ${surahNum}`

      verses.push({
        location: matchedLocation || `${surahNum}:${ayahNum}`,
        surahNumber: surahNum,
        surahName,
        ayahNumber: ayahNum,
        transliteration: '',
        englishMeaning: '',
        persianMeaning: derivativeTranslation || matchedWordMeaning || basePersianMeaning || '',
        verseHtml,
        addressText: `سوره ${surahName}، آیه ${ayahNum}`
      })
    }

    await attachQuranTranslations(verses)

    return {
      verses,
      totalCount,
      totalPages,
      currentPage: requestedPage,
      hasMore: requestedPage < totalPages
    }
  } catch {
    return null
  }
}

export default defineEventHandler(async (event) => {
  const currentUser = await requireAuthenticatedUser(event)
  const queryParameters = getQuery(event)

  // درخواست اختصاصی استخراج آیات مرتبط با فعل (همراه با صفحه‌بندی ۵۰ تایی و ترجمه فارسی)
  const requestedSearchVersesUrl = queryParameters.searchVersesUrl as string | undefined
  const requestedCardId = queryParameters.cardId as string | undefined

  if (requestedCardId || requestedSearchVersesUrl) {
    const requestedPage = queryParameters.searchPage ? Math.max(1, Number.parseInt(queryParameters.searchPage as string, 10)) : 1
    const basePersianMeaning = (queryParameters.verbPersianMeaning as string || '').trim()
    const filterDerivative = (queryParameters.filterDerivative as string || '').trim()

    if (requestedCardId) {
      const localResult = await getVersesFromDatabaseByCard(
        requestedCardId,
        filterDerivative,
        requestedPage,
        basePersianMeaning
      )
      if (localResult) {
        return localResult
      }
    }

    if (!requestedSearchVersesUrl) {
      return { verses: [], totalCount: 0, totalPages: 1, currentPage: 1, hasMore: false }
    }

    if (filterDerivative) {
      return await getFilteredVersesByDerivative(requestedSearchVersesUrl, filterDerivative, requestedPage, basePersianMeaning)
    }

    const cacheKey = `${requestedSearchVersesUrl}:page=${requestedPage}`

    // لایه ۱: کش در حافظه رم (پاسخ آنی در کمتر از ۰.۱ میلی‌ثانیه)
    if (MEMORY_VERSE_CACHE.has(cacheKey)) {
      const cachedMem = MEMORY_VERSE_CACHE.get(cacheKey)
      if (cachedMem?.verses?.some((v: any) => !v.makaremTranslation || !v.shirvaniTranslation)) {
        await attachQuranTranslations(cachedMem.verses)
      }
      return cachedMem
    }

    // لایه ۲: کش پایگاه‌داده اسکیولایت (پاسخ بسیار سریع در ۱ میلی‌ثانیه بدون نیاز به شبکه)
    try {
      const cachedRows: Array<{ dataJson: string }> = await prisma.$queryRawUnsafe(
        'SELECT dataJson FROM QuranVerseCache WHERE cacheKey = ?',
        cacheKey
      )
      if (cachedRows && cachedRows.length > 0 && cachedRows[0].dataJson) {
        const parsed = JSON.parse(cachedRows[0].dataJson)
        if (Array.isArray(parsed?.verses)) {
          await attachQuranTranslations(parsed.verses)
        }
        MEMORY_VERSE_CACHE.set(cacheKey, parsed)
        return parsed
      }
    } catch {
      // در صورت عدم وجود جدول
    }

    const searchResults = await fetchQuranVersesFromCorpus(requestedSearchVersesUrl, requestedPage, basePersianMeaning)

    // تطبیق ترجمه‌های فارسی (مکارم شیرازی و دکتر علی شیروانی) بر اساس شماره سوره و آیه
    if (searchResults.verses && searchResults.verses.length > 0) {
      await attachQuranTranslations(searchResults.verses)
    }

    // ذخیره در هر دو لایه کش برای درخواست‌های بعدی
    if (searchResults.verses && searchResults.verses.length > 0) {
      MEMORY_VERSE_CACHE.set(cacheKey, searchResults)
      try {
        await prisma.$executeRawUnsafe(
          'INSERT OR REPLACE INTO QuranVerseCache (cacheKey, dataJson) VALUES (?, ?)',
          cacheKey,
          JSON.stringify(searchResults)
        )
      } catch {
        // نادیده گرفتن خطای ذخیره کش
      }
    }

    return searchResults
  }

  const targetDeckId = queryParameters.deckId as string | undefined
  const boxFilterNumber = queryParameters.box ? Number.parseInt(queryParameters.box as string, 10) : undefined
  const searchQuery = (queryParameters.search as string || '').trim()

  const requestedPageNumber = queryParameters.page ? Math.max(1, Number.parseInt(queryParameters.page as string, 10)) : 1
  const requestedPageSize = queryParameters.limit ? Math.max(1, Math.min(200, Number.parseInt(queryParameters.limit as string, 10))) : 50

  const whereClause: Record<string, unknown> = {
    deck: {
      userId: currentUser.id
    }
  }

  if (targetDeckId) {
    whereClause.deckId = targetDeckId
  }

  if (boxFilterNumber !== undefined && !Number.isNaN(boxFilterNumber)) {
    whereClause.progresses = {
      some: {
        userId: currentUser.id,
        currentBox: boxFilterNumber
      }
    }
  }

  // سناریو ۱: جستجوی هوشمند در رویه و پشت کارت (با اعراب‌زدایی و پشتیبانی کامل عربی/فارسی)
  if (searchQuery) {
    const allCandidateCards = await prisma.flashcard.findMany({
      where: whereClause,
      orderBy: {
        createdAt: 'desc'
      },
      include: {
        deck: {
          select: {
            id: true,
            title: true,
            color: true
          }
        },
        progresses: {
          where: {
            userId: currentUser.id
          }
        }
      }
    })

    // ارزیابی و امتیازدهی به تمام کارت‌ها بر اساس تطابق با جستجو
    const matchedCardsWithScores = allCandidateCards
      .map((singleCard) => {
        const searchEvaluation = evaluateCardSearchMatch(
          singleCard.frontText,
          singleCard.backText,
          singleCard.notes,
          singleCard.tags,
          searchQuery
        )
        return {
          cardItem: singleCard,
          searchEvaluation
        }
      })
      .filter((evaluatedItem) => evaluatedItem.searchEvaluation.isMatch)
      .sort((itemA, itemB) => {
        // مرتب‌سازی بر اساس بالاترین امتیاز تطابق (رویه بالاتر از پشت)
        if (itemB.searchEvaluation.relevanceScore !== itemA.searchEvaluation.relevanceScore) {
          return itemB.searchEvaluation.relevanceScore - itemA.searchEvaluation.relevanceScore
        }
        return itemB.cardItem.createdAt.getTime() - itemA.cardItem.createdAt.getTime()
      })

    const totalFilteredCardsCount = matchedCardsWithScores.length
    const totalPagesCount = Math.max(1, Math.ceil(totalFilteredCardsCount / requestedPageSize))
    const paginatedSlice = matchedCardsWithScores.slice(
      (requestedPageNumber - 1) * requestedPageSize,
      requestedPageNumber * requestedPageSize
    )

    return {
      cards: paginatedSlice.map(({ cardItem, searchEvaluation }) => ({
        id: cardItem.id,
        deckId: cardItem.deckId,
        deckTitle: cardItem.deck.title,
        deckColor: cardItem.deck.color,
        frontText: cardItem.frontText,
        backText: cardItem.backText,
        notes: cardItem.notes,
        tags: cardItem.tags,
        currentBox: cardItem.progresses[0]?.currentBox ?? 1,
        isLearned: cardItem.progresses[0]?.isLearned ?? false,
        isNewCard: cardItem.progresses[0]?.isNewCard ?? true,
        nextReviewDate: cardItem.progresses[0]?.nextReviewDate ?? null,
        totalCorrectCount: cardItem.progresses[0]?.totalCorrectCount ?? 0,
        totalIncorrectCount: cardItem.progresses[0]?.totalIncorrectCount ?? 0,
        createdAt: cardItem.createdAt,
        isFrontMatch: searchEvaluation.isFrontMatch,
        isBackMatch: searchEvaluation.isBackMatch
      })),
      pagination: {
        currentPage: requestedPageNumber,
        pageSize: requestedPageSize,
        totalCardsCount: totalFilteredCardsCount,
        totalPagesCount
      }
    }
  }

  // سناریو ۲: بدون جستجو (مرور عادی با صفحه‌بندی مستقیم در دیتابیس)
  const [totalFilteredCardsCount, flashcardsList] = await Promise.all([
    prisma.flashcard.count({
      where: whereClause
    }),
    prisma.flashcard.findMany({
      where: whereClause,
      skip: (requestedPageNumber - 1) * requestedPageSize,
      take: requestedPageSize,
      orderBy: {
        createdAt: 'desc'
      },
      include: {
        deck: {
          select: {
            id: true,
            title: true,
            color: true
          }
        },
        progresses: {
          where: {
            userId: currentUser.id
          }
        }
      }
    })
  ])

  const totalPagesCount = Math.max(1, Math.ceil(totalFilteredCardsCount / requestedPageSize))

  return {
    cards: flashcardsList.map((cardItem) => ({
      id: cardItem.id,
      deckId: cardItem.deckId,
      deckTitle: cardItem.deck.title,
      deckColor: cardItem.deck.color,
      frontText: cardItem.frontText,
      backText: cardItem.backText,
      notes: cardItem.notes,
      tags: cardItem.tags,
      currentBox: cardItem.progresses[0]?.currentBox ?? 1,
      isLearned: cardItem.progresses[0]?.isLearned ?? false,
      isNewCard: cardItem.progresses[0]?.isNewCard ?? true,
      nextReviewDate: cardItem.progresses[0]?.nextReviewDate ?? null,
      totalCorrectCount: cardItem.progresses[0]?.totalCorrectCount ?? 0,
      totalIncorrectCount: cardItem.progresses[0]?.totalIncorrectCount ?? 0,
      createdAt: cardItem.createdAt
    })),
    pagination: {
      currentPage: requestedPageNumber,
      pageSize: requestedPageSize,
      totalCardsCount: totalFilteredCardsCount,
      totalPagesCount
    }
  }
})
