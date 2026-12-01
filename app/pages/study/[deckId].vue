<script setup lang="ts">
import { shuffleItemsList } from "~~/server/services/leitner/leitner.service";

const route = useRoute();
const router = useRouter();
const toast = useToast();
const {
  uepGetDataSearch,
  uepGetDocument,
  uepUpdateDocument,
  uepDeleteDocument,
} = useElpService();

const SURAH_NAMES_PERSIAN: Record<number, string> = {
  1: "فاتحه", 2: "بقره", 3: "آل‌عمران", 4: "نساء", 5: "مائده", 6: "انعام",
  7: "اعراف", 8: "انفال", 9: "توبه", 10: "یونس", 11: "هود", 12: "یوسف",
  13: "رعد", 14: "ابراهیم", 15: "حجر", 16: "نحل", 17: "اسراء", 18: "کهف",
  19: "مریم", 20: "طه", 21: "انبیاء", 22: "حج", 23: "مؤمنون", 24: "نور",
  25: "فرقان", 26: "شعراء", 27: "نمل", 28: "قصص", 29: "عنکبوت", 30: "روم",
  31: "لقمان", 32: "سجده", 33: "احزاب", 34: "سبأ", 35: "فاطر", 36: "یس",
  37: "صافات", 38: "ص", 39: "زمر", 40: "غافر", 41: "فصلت", 42: "شوری",
  43: "زخرف", 44: "دخان", 45: "جاثیه", 46: "احقاف", 47: "محمد", 48: "فتح",
  49: "حجرات", 50: "ق", 51: "ذاریات", 52: "طور", 53: "نجم", 54: "قمر",
  55: "الرحمن", 56: "واقعه", 57: "حدید", 58: "مجادله", 59: "حشر", 60: "ممتحنه",
  61: "صف", 62: "جمعه", 63: "منافقون", 64: "تغابن", 65: "طلاق", 66: "تحریم",
  67: "ملک", 68: "قلم", 69: "حاقه", 70: "معارج", 71: "نوح", 72: "جن",
  73: "مزمل", 74: "مدثر", 75: "قیامت", 76: "انسان", 77: "مرسلات", 78: "نبأ",
  79: "نازعات", 80: "عبس", 81: "تکویر", 82: "انفطار", 83: "مطففین", 84: "انشقاق",
  85: "بروج", 86: "طارق", 87: "اعلی", 88: "غاشیه", 89: "فجر", 90: "بلد",
  91: "شمس", 92: "لیل", 93: "ضحی", 94: "شرح", 95: "تین", 96: "علق",
  97: "قدر", 98: "بینه", 99: "زلزله", 100: "عادیات", 101: "قارعه", 102: "تکاثر",
  103: "عصر", 104: "همزه", 105: "فیل", 106: "قریش", 107: "ماعون", 108: "کوثر",
  109: "کافرون", 110: "نصر", 111: "مسد", 112: "اخلاص", 113: "فلق", 114: "ناس",
};

function stripArabicDiacritics(text: string): string {
  if (!text) return "";
  return String(text)
    .replace(/ىٰ(?=$|\s)/g, "ي")
    .replace(/ىٰ/g, "ا")
    .replace(/وٰا/g, "ا")
    .replace(/وٰ/g, "ا")
    .replace(/[\u064B-\u065F\u06D6-\u06ED\u0640]/g, "")
    .replace(/\u0670/g, "ا")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/[ءئ]/g, "")
    .replace(/ؤ/g, "و")
    .replace(/[ىيی]/g, "ي")
    .replace(/ک/g, "ك")
    .replace(/ة/g, "ه")
    .replace(/(^|\s)اا/g, "$1ا")
    .trim();
}

function getBoxIntervalsFromSettings(): number[] {
  if (import.meta.client) {
    try {
      const raw = localStorage.getItem("leitner_settings");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.boxIntervals) && parsed.boxIntervals.length === 5) {
          return parsed.boxIntervals.map((val: any) => Number(val) || 1);
        }
      }
    } catch {}
  }
  return [1, 2, 4, 8, 14];
}

function mapHitToStudyCard(hit: any) {
  const src = hit?._source || {};
  const id = src.id || hit?._id || "";
  const verb = src.verb || "";
  const root = src.root || "";
  const frequency = Number(src.frequency) || 0;
  const persianMeaning = src.persian_meaning || "";
  const englishMeaning = src.english_meaning || "";
  const metaSub = [];
  if (root) metaSub.push(`ریشه: ${root}`);
  if (frequency) metaSub.push(`تکرار: ${frequency} بار`);
  const frontText = src.content || [verb, metaSub.join(" | ")].filter(Boolean).join("\n");
  let backText = src.content_fa || persianMeaning || "";
  if (!src.content_fa && englishMeaning) {
    backText += (backText ? "\n" : "") + `(معادل انگلیسی: ${englishMeaning})`;
  }
  return {
    id,
    cardId: id,
    deckId: src.deck_id || "",
    deckTitle: src.deck_title || "",
    frontText,
    backText,
    notes: JSON.stringify({
      verb,
      root,
      form: src.form || "",
      frequency,
      searchUrl: src.search_url || "",
      english: englishMeaning,
      persianMeaning,
      derivatives: Array.isArray(src.derivatives) ? src.derivatives : [],
    }),
    tags: Array.isArray(src.tags) ? src.tags.join(", ") : (src.tags || ""),
    sortOrder: Number(src.sort_order) || frequency || 0,
    currentBox: Number(src.current_box) || 1,
    nextReviewDate: src.next_review_date || null,
    lastReviewedAt: src.last_reviewed_at || null,
    consecutiveCorrectCount: Number(src.consecutive_correct_count) || 0,
    totalCorrectCount: Number(src.total_correct_count) || 0,
    totalIncorrectCount: Number(src.total_incorrect_count) || 0,
    isLearned: Boolean(src.is_learned),
    isNewCard: src.is_new_card !== undefined ? Boolean(src.is_new_card) : true,
    _elpSource: src,
  };
}

async function updateStudyCardInElp(cardId: string, payload: any): Promise<void> {
  const existingRes = await uepGetDocument(cardId, "qucard");
  const existingSource = existingRes?.source || existingRes?._source || {};
  let parsedNotes: any = {};
  if (payload.notes) {
    try {
      parsedNotes = typeof payload.notes === "string" ? JSON.parse(payload.notes) : payload.notes;
    } catch {}
  }
  const firstLine = (payload.frontText || "").split("\n")[0]?.trim() || "";
  const firstBackLine = (payload.backText || "").split("\n")[0]?.trim() || "";
  const parsedTags = Array.isArray(payload.tags)
    ? payload.tags
    : String(payload.tags || "").split(",").map((t: string) => t.trim()).filter(Boolean);
  await uepUpdateDocument(
    cardId,
    {
      ...existingSource,
      verb: parsedNotes.verb || firstLine || existingSource.verb || "",
      root: parsedNotes.root !== undefined ? parsedNotes.root : (existingSource.root || ""),
      form: parsedNotes.form !== undefined ? parsedNotes.form : (existingSource.form || ""),
      frequency: parsedNotes.frequency !== undefined ? Number(parsedNotes.frequency) || 0 : (existingSource.frequency || 0),
      persian_meaning: parsedNotes.persianMeaning || firstBackLine || existingSource.persian_meaning || "",
      english_meaning: parsedNotes.english !== undefined ? parsedNotes.english : (existingSource.english_meaning || ""),
      search_url: parsedNotes.searchUrl !== undefined ? parsedNotes.searchUrl : (existingSource.search_url || ""),
      derivatives: Array.isArray(parsedNotes.derivatives) ? parsedNotes.derivatives : (existingSource.derivatives || []),
      tags: parsedTags,
      updated_at: new Date().toISOString(),
    },
    "qucard",
    false,
  );
}

const deckIdParam = computed(() => route.params.deckId as string);
const isGlobalStudy = computed(() => deckIdParam.value === "all");

const selectedSessionLimit = ref("all");
const studyLimitOptions = [
  { label: "همه کارت‌ها (نامحدود)", value: "all" },
  { label: "۱۰ کارت", value: "10" },
  { label: "۲۰ کارت", value: "20" },
  { label: "۵۰ کارت", value: "50" },
];

const selectedStudyOrder = ref<"in_order" | "random" | "reverse">("in_order");
const studyOrderOptions = [
  { label: "به ترتیب (از ابتدا به انتها)", value: "in_order" },
  { label: "تصادفی (رندوم)", value: "random" },
  { label: "از آخر به اول (معکوس)", value: "reverse" },
];

const targetBoxParam = computed(() => {
  const queryBox = route.query.box;
  if (!queryBox) return undefined;
  const parsedBox = Number.parseInt(String(queryBox), 10);
  return !Number.isNaN(parsedBox) && parsedBox >= 1 && parsedBox <= 5 ? parsedBox : undefined;
});

const BOX_ORDINAL_MAP: Record<number, string> = {
  1: "جعبه اول",
  2: "جعبه دوم",
  3: "جعبه سوم",
  4: "جعبه چهارم",
  5: "جعبه پنجم",
};

const {
  data: sessionData,
  refresh: refreshSession,
  pending: isLoadingSession,
} = await useAsyncData(
  () => `elp-study-session-${deckIdParam.value}`,
  async () => {
    const filters: Record<string, any> = {};
    if (deckIdParam.value && deckIdParam.value !== "all") filters.f_deck = deckIdParam.value;
    if (targetBoxParam.value) {
      filters.f_box = Number(targetBoxParam.value);
    } else {
      filters.f_learned = "false";
    }
    const limitVal = selectedSessionLimit.value === "all" ? 100 : Number(selectedSessionLimit.value) || 50;
    const res = await uepGetDataSearch({
      index_key: "qucard",
      filters,
      sortKey: "freq_desc",
      offset: 0,
      limit: targetBoxParam.value ? limitVal : Math.max(limitVal, 200),
    });
    const nowIso = new Date().toISOString();
    let hits = res?.hits?.hits || [];
    if (!targetBoxParam.value) {
      hits = hits.filter((h: any) => !h?._source?.next_review_date || h._source.next_review_date <= nowIso).slice(0, limitVal);
    }
    const cards = hits.map(mapHitToStudyCard);
    return {
      deckId: deckIdParam.value || "all",
      deckTitle: cards[0]?.deckTitle || "مرور کارت‌ها",
      cards,
      totalDueCount: cards.length,
    };
  },
  {
    watch: [deckIdParam, targetBoxParam, selectedSessionLimit],
  },
);

const cardsQueue = ref<any[]>([]);
const currentCardIndex = ref(0);
const isAnswerRevealed = ref(false);
const isSessionFinished = ref(false);

// Session metrics
const sessionStartTime = ref(Date.now());
const correctAnswersCount = ref(0);
const incorrectAnswersCount = ref(0);
const promotedToNextBoxCount = ref(0);
const demotedToFirstBoxCount = ref(0);
const incorrectCardsList = ref<any[]>([]);

function initializeSessionCards(): void {
  if (sessionData.value?.cards && sessionData.value.cards.length > 0) {
    let orderedCards = [...sessionData.value.cards];
    if (selectedStudyOrder.value === "reverse") {
      orderedCards = orderedCards.reverse();
    } else if (selectedStudyOrder.value === "random") {
      orderedCards = shuffleItemsList(orderedCards);
    }

    cardsQueue.value = orderedCards;
    currentCardIndex.value = 0;
    isAnswerRevealed.value = false;
    isSessionFinished.value = false;
    sessionStartTime.value = Date.now();
    correctAnswersCount.value = 0;
    incorrectAnswersCount.value = 0;
    promotedToNextBoxCount.value = 0;
    demotedToFirstBoxCount.value = 0;
    incorrectCardsList.value = [];
  } else {
    cardsQueue.value = [];
    isSessionFinished.value = true;
  }
}

function reShuffleCurrentQueue(): void {
  if (cardsQueue.value.length === 0) return;
  if (currentCardIndex.value === 0) {
    cardsQueue.value = shuffleItemsList([...cardsQueue.value]);
  } else {
    const answeredCards = cardsQueue.value.slice(0, currentCardIndex.value);
    const remainingCards = cardsQueue.value.slice(currentCardIndex.value);
    cardsQueue.value = [...answeredCards, ...shuffleItemsList(remainingCards)];
  }
  isAnswerRevealed.value = false;
  toast.add({
    title: "بُر زده شد",
    description: "ترتیب کارت‌ها به صورت تصادفی تغییر کرد.",
    color: "indigo",
  });
}

// When study order changes, re-order the cards
watch(selectedStudyOrder, (newOrder) => {
  if (!sessionData.value?.cards || sessionData.value.cards.length === 0) return;

  const sourceCards = [...sessionData.value.cards];
  if (newOrder === "reverse") {
    cardsQueue.value = sourceCards.reverse();
  } else if (newOrder === "random") {
    cardsQueue.value = shuffleItemsList(sourceCards);
  } else {
    cardsQueue.value = sourceCards;
  }
  currentCardIndex.value = 0;
  isAnswerRevealed.value = false;
});

watch(
  sessionData,
  () => {
    initializeSessionCards();
  },
  { immediate: true },
);

const currentCard = computed(() => {
  if (currentCardIndex.value < cardsQueue.value.length) {
    return cardsQueue.value[currentCardIndex.value];
  }
  return null;
});

const totalCardsInSession = computed(() => cardsQueue.value.length);
const progressPercentage = computed(() => {
  if (totalCardsInSession.value === 0) return 100;
  return Math.round((currentCardIndex.value / totalCardsInSession.value) * 100);
});

const studyDurationMinutes = computed(() => {
  const durationSeconds = Math.max(
    1,
    Math.round((Date.now() - sessionStartTime.value) / 1000),
  );
  const minutes = Math.floor(durationSeconds / 60);
  const seconds = durationSeconds % 60;
  return minutes > 0
    ? `${minutes} دقیقه و ${seconds} ثانیه`
    : `${seconds} ثانیه`;
});

const isDeletingCard = ref(false);

function revealAnswer(): void {
  isAnswerRevealed.value = true;
}

const isMovingCurrentCard = ref(false);

async function handleMoveCurrentCardToBox(targetBoxNumber: number): Promise<void> {
  if (!currentCard.value || isMovingCurrentCard.value) return;
  if (currentCard.value.currentBox === targetBoxNumber) return;

  isMovingCurrentCard.value = true;
  try {
    const existingRes = await uepGetDocument(currentCard.value.cardId, "qucard");
    const existingSource = existingRes?.source || existingRes?._source || {};
    const boxNum = Math.min(5, Math.max(1, Number(targetBoxNumber) || 1));
    const intervals = getBoxIntervalsFromSettings();
    const daysToAdd = boxNum === 1 ? 0 : intervals[boxNum - 1] || 1;
    await uepUpdateDocument(
      currentCard.value.cardId,
      {
        ...existingSource,
        current_box: boxNum,
        next_review_date: new Date(Date.now() + daysToAdd * 86400000).toISOString(),
        is_learned: boxNum === 5,
        is_new_card: false,
        updated_at: new Date().toISOString(),
      },
      "qucard",
      false,
    );

    toast.add({
      title: "انتقال موفق",
      description: `کارت با موفقیت به ${BOX_ORDINAL_MAP[targetBoxNumber]} منتقل شد.`,
      color: "green",
    });

    currentCard.value.currentBox = targetBoxNumber;
  } catch (error: any) {
    toast.add({
      title: "خطا در انتقال",
      description: error.data?.statusMessage || "خطا در جابجایی کارت.",
      color: "red",
    });
  } finally {
    isMovingCurrentCard.value = false;
  }
}

async function handleRemoveCurrentCard(): Promise<void> {
  if (!currentCard.value) return;

  const isUserConfirmed = confirm(
    "آیا مطمئن هستید؟ این کلمه به دلیل تسلط قبلی، به طور کامل از دسته و چرخه یادگیری حذف خواهد شد.",
  );
  if (!isUserConfirmed) {
    return;
  }

  isDeletingCard.value = true;
  const cardToDeleteId = currentCard.value.cardId;

  try {
    await uepDeleteDocument(cardToDeleteId, "qucard", false);

    toast.add({
      title: "حذف شد",
      description: "کلمه با موفقیت از چرخه یادگیری و دسته حذف شد.",
      color: "green",
    });

    // Remove the deleted card from the current queue
    cardsQueue.value.splice(currentCardIndex.value, 1);
    isAnswerRevealed.value = false;

    // Check if queue has finished
    if (cardsQueue.value.length === 0) {
      isSessionFinished.value = true;
    } else if (currentCardIndex.value >= cardsQueue.value.length) {
      currentCardIndex.value = cardsQueue.value.length - 1;
    }
  } catch (error: any) {
    toast.add({
      title: "خطا",
      description: error.data?.statusMessage || "خطا در حذف کارت.",
      color: "red",
    });
  } finally {
    isDeletingCard.value = false;
  }
}

// ==========================================
// EDIT TRANSLATIONS AND DERIVATIVES MODAL
// ==========================================
interface EditableDerivative {
  arabic: string;
  english: string;
  persian: string;
  count: number;
}

const isEditTranslationsModalOpen = ref(false);
const editWordArabic = ref("");
const editWordRoot = ref("");
const editMainPersianMeaning = ref("");
const editDerivativesList = ref<EditableDerivative[]>([]);
const editGenericNotes = ref("");
const isSavingTranslations = ref(false);

function openEditTranslationsModal(): void {
  if (!currentCard.value) return;

  const targetCard = currentCard.value;
  const verbMetadata = getQuranVerbMetadata(targetCard.notes);

  editWordArabic.value = verbMetadata?.verb || (targetCard.frontText || "").split("\n")[0].trim();
  editWordRoot.value = verbMetadata?.root || "";
  editMainPersianMeaning.value = verbMetadata?.persianMeaning || (targetCard.backText || "").split("\n")[0].trim();

  if (verbMetadata?.derivatives && Array.isArray(verbMetadata.derivatives)) {
    editDerivativesList.value = verbMetadata.derivatives.map((singleDerivative: any) => ({
      arabic: singleDerivative.arabic || "",
      english: singleDerivative.english || "",
      persian: singleDerivative.persian || "",
      count: Number(singleDerivative.count) || 0,
    }));
  } else {
    editDerivativesList.value = [];
  }

  editGenericNotes.value = targetCard.notes || "";
  isEditTranslationsModalOpen.value = true;
}

async function handleSaveTranslations(): Promise<void> {
  if (!currentCard.value) return;

  isSavingTranslations.value = true;
  try {
    const targetCardId = currentCard.value.cardId;
    let updatedNotesJsonString = currentCard.value.notes;

    if (currentCard.value.notes) {
      try {
        const parsedNotes = JSON.parse(currentCard.value.notes);
        parsedNotes.persianMeaning = editMainPersianMeaning.value.trim();
        if (Array.isArray(parsedNotes.derivatives)) {
          parsedNotes.derivatives = editDerivativesList.value.map((singleDerivative) => ({
            ...singleDerivative,
            persian: singleDerivative.persian.trim(),
          }));
        }
        updatedNotesJsonString = JSON.stringify(parsedNotes);
      } catch {
        updatedNotesJsonString = editGenericNotes.value.trim();
      }
    } else if (editGenericNotes.value) {
      updatedNotesJsonString = editGenericNotes.value.trim();
    }

    // Preserve English gloss in backText if present
    let updatedBackText = editMainPersianMeaning.value.trim();
    const englishMatch = (currentCard.value.backText || "").match(/\(معادل انگلیسی:.*?\)/);
    if (englishMatch) {
      updatedBackText += `\n${englishMatch[0]}`;
    }

    await updateStudyCardInElp(targetCardId, {
      frontText: currentCard.value.frontText,
      backText: updatedBackText,
      notes: updatedNotesJsonString,
      tags: currentCard.value.tags,
    });

    // Update current in-memory card object
    currentCard.value.backText = updatedBackText;
    currentCard.value.notes = updatedNotesJsonString;

    // Update in-queue item
    const queueCardItem = cardsQueue.value.find((queuedCard) => queuedCard.cardId === targetCardId);
    if (queueCardItem) {
      queueCardItem.backText = updatedBackText;
      queueCardItem.notes = updatedNotesJsonString;
    }

    toast.add({
      title: "ذخیره شد",
      description: "ترجمه کلمه و مشتقات با موفقیت در دیتابیس بروزرسانی شد.",
      color: "green",
    });

    isEditTranslationsModalOpen.value = false;
  } catch (error: any) {
    toast.add({
      title: "خطا در ذخیره‌سازی",
      description: error.data?.statusMessage || "خطا در ویرایش ترجمه.",
      color: "red",
    });
  } finally {
    isSavingTranslations.value = false;
  }
}

// ==========================================
// FAST INLINE EDITING (MAIN VERB, MEANING, VERSES)
// ==========================================
const isQuickEditingVerb = ref(false);
const quickEditVerbInput = ref("");

const isQuickEditingMeaning = ref(false);
const quickEditMeaningInput = ref("");

const isQuickEditingVerseMeaning = ref(false);
const quickEditVerseMeaningInput = ref("");
const activeVerseDerivativePersian = ref("");
const isSavingQuickEdit = ref(false);

function startQuickEditingVerb(): void {
  if (!currentCard.value) return;
  const verbMeta = getQuranVerbMetadata(currentCard.value.notes);
  quickEditVerbInput.value = verbMeta?.verb || (currentCard.value.frontText || "").split("\n")[0].trim();
  isQuickEditingVerb.value = true;
}

function cancelQuickEditVerb(): void {
  isQuickEditingVerb.value = false;
}

async function saveQuickEditVerb(): Promise<void> {
  if (!currentCard.value || !quickEditVerbInput.value.trim()) return;

  isSavingQuickEdit.value = true;
  try {
    const cardId = currentCard.value.cardId;
    const newVerb = quickEditVerbInput.value.trim();

    // 1. Update frontText: replace first line
    const frontLines = (currentCard.value.frontText || "").split("\n");
    frontLines[0] = newVerb;
    const updatedFrontText = frontLines.join("\n");

    // 2. Update notes
    let updatedNotesJsonString = currentCard.value.notes;
    if (currentCard.value.notes) {
      try {
        const parsed = JSON.parse(currentCard.value.notes);
        parsed.verb = newVerb;
        updatedNotesJsonString = JSON.stringify(parsed);
      } catch {}
    }

    await updateStudyCardInElp(cardId, {
      frontText: updatedFrontText,
      backText: currentCard.value.backText,
      notes: updatedNotesJsonString,
      tags: currentCard.value.tags,
    });

    currentCard.value.frontText = updatedFrontText;
    currentCard.value.notes = updatedNotesJsonString;

    const queueCard = cardsQueue.value.find((c) => c.cardId === cardId);
    if (queueCard) {
      queueCard.frontText = updatedFrontText;
      queueCard.notes = updatedNotesJsonString;
    }

    toast.add({
      title: "بروزرسانی شد",
      description: `کلمه اصلی به «${newVerb}» تغییر یافت.`,
      color: "green",
    });

    isQuickEditingVerb.value = false;
  } catch (error: any) {
    toast.add({
      title: "خطا",
      description: error.data?.statusMessage || "خطا در تغییر کلمه اصلی.",
      color: "red",
    });
  } finally {
    isSavingQuickEdit.value = false;
  }
}

function startQuickEditingMeaning(): void {
  if (!currentCard.value) return;
  const verbMeta = getQuranVerbMetadata(currentCard.value.notes);
  quickEditMeaningInput.value = verbMeta?.persianMeaning || (currentCard.value.backText || "").split("\n")[0].trim();
  isQuickEditingMeaning.value = true;
}

function cancelQuickEditMeaning(): void {
  isQuickEditingMeaning.value = false;
}

async function saveQuickEditMeaning(): Promise<void> {
  if (!currentCard.value || !quickEditMeaningInput.value.trim()) return;

  isSavingQuickEdit.value = true;
  try {
    const cardId = currentCard.value.cardId;
    const newMeaning = quickEditMeaningInput.value.trim();

    // 1. Update backText
    let updatedBackText = newMeaning;
    const englishMatch = (currentCard.value.backText || "").match(/\(معادل انگلیسی:.*?\)/);
    if (englishMatch) {
      updatedBackText += `\n${englishMatch[0]}`;
    }

    // 2. Update notes
    let updatedNotesJsonString = currentCard.value.notes;
    if (currentCard.value.notes) {
      try {
        const parsed = JSON.parse(currentCard.value.notes);
        parsed.persianMeaning = newMeaning;
        updatedNotesJsonString = JSON.stringify(parsed);
      } catch {}
    }

    await updateStudyCardInElp(cardId, {
      frontText: currentCard.value.frontText,
      backText: updatedBackText,
      notes: updatedNotesJsonString,
      tags: currentCard.value.tags,
    });

    currentCard.value.backText = updatedBackText;
    currentCard.value.notes = updatedNotesJsonString;

    const queueCard = cardsQueue.value.find((c) => c.cardId === cardId);
    if (queueCard) {
      queueCard.backText = updatedBackText;
      queueCard.notes = updatedNotesJsonString;
    }

    toast.add({
      title: "بروزرسانی شد",
      description: "معنای محوری در دیتابیس با موفقیت ثبت شد.",
      color: "green",
    });

    isQuickEditingMeaning.value = false;
  } catch (error: any) {
    toast.add({
      title: "خطا",
      description: error.data?.statusMessage || "خطا در تغییر معنای محوری.",
      color: "red",
    });
  } finally {
    isSavingQuickEdit.value = false;
  }
}

function startQuickEditingVerseMeaning(): void {
  if (activeVerseFilterDerivative.value) {
    quickEditVerseMeaningInput.value = activeVerseDerivativePersian.value;
  } else {
    quickEditVerseMeaningInput.value = activeVersePersianMeaning.value;
  }
  isQuickEditingVerseMeaning.value = true;
}

function cancelQuickEditVerseMeaning(): void {
  isQuickEditingVerseMeaning.value = false;
}

async function saveQuickEditVerseMeaning(): Promise<void> {
  if (!currentCard.value || !quickEditVerseMeaningInput.value.trim()) return;

  isSavingQuickEdit.value = true;
  try {
    const cardId = currentCard.value.cardId;
    const newMeaning = quickEditVerseMeaningInput.value.trim();
    let updatedNotesJsonString = currentCard.value.notes;
    let updatedBackText = currentCard.value.backText;

    if (currentCard.value.notes) {
      try {
        const parsed = JSON.parse(currentCard.value.notes);

        if (activeVerseFilterDerivative.value) {
          // Editing derivative's translation
          if (Array.isArray(parsed.derivatives)) {
            const matched = parsed.derivatives.find(
              (d: any) => (d.arabic || "").trim() === activeVerseFilterDerivative.value.trim()
            );
            if (matched) {
              matched.persian = newMeaning;
            }
          }
        } else {
          // Editing main verb's Persian meaning
          parsed.persianMeaning = newMeaning;
          updatedBackText = newMeaning;
          const englishMatch = (currentCard.value.backText || "").match(/\(معادل انگلیسی:.*?\)/);
          if (englishMatch) {
            updatedBackText += `\n${englishMatch[0]}`;
          }
        }

        updatedNotesJsonString = JSON.stringify(parsed);
      } catch {}
    }

    await updateStudyCardInElp(cardId, {
      frontText: currentCard.value.frontText,
      backText: updatedBackText,
      notes: updatedNotesJsonString,
      tags: currentCard.value.tags,
    });

    currentCard.value.backText = updatedBackText;
    currentCard.value.notes = updatedNotesJsonString;

    const queueCard = cardsQueue.value.find((c) => c.cardId === cardId);
    if (queueCard) {
      queueCard.backText = updatedBackText;
      queueCard.notes = updatedNotesJsonString;
    }

    // Synchronize meaning with all verses in the list
    for (const v of versesList.value) {
      v.persianMeaning = newMeaning;
    }

    if (activeVerseFilterDerivative.value) {
      activeVerseDerivativePersian.value = newMeaning;
      toast.add({
        title: "بروزرسانی شد",
        description: `ترجمه مشتق «${activeVerseFilterDerivative.value}» در تمام آیات و دیتابیس ثبت شد.`,
        color: "green",
      });
    } else {
      activeVersePersianMeaning.value = newMeaning;
      toast.add({
        title: "بروزرسانی شد",
        description: "معنای کلمه در دیتابیس و تمام آیات بروزرسانی شد.",
        color: "green",
      });
    }

    isQuickEditingVerseMeaning.value = false;
  } catch (error: any) {
    toast.add({
      title: "خطا",
      description: error.data?.statusMessage || "خطا در ویرایش ترجمه.",
      color: "red",
    });
  } finally {
    isSavingQuickEdit.value = false;
  }
}

// In-verse meaning editing
const editingVerseIndex = ref<number | null>(null);
const editingVerseItemInput = ref("");

function startEditingVerseItemMeaning(index: number, verseItem: any): void {
  editingVerseIndex.value = index;
  editingVerseItemInput.value =
    verseItem.persianMeaning ||
    activeVerseDerivativePersian.value ||
    activeVersePersianMeaning.value ||
    "";
}

function cancelEditingVerseItemMeaning(): void {
  editingVerseIndex.value = null;
}

async function saveEditingVerseItemMeaning(index: number, verseItem: any): Promise<void> {
  if (!currentCard.value || !editingVerseItemInput.value.trim()) return;

  const newMeaning = editingVerseItemInput.value.trim();
  isSavingQuickEdit.value = true;
  try {
    const cardId = currentCard.value.cardId;
    let updatedNotesJsonString = currentCard.value.notes;
    let updatedBackText = currentCard.value.backText;

    if (currentCard.value.notes) {
      try {
        const parsed = JSON.parse(currentCard.value.notes);

        if (activeVerseFilterDerivative.value) {
          // Editing derivative's translation
          if (Array.isArray(parsed.derivatives)) {
            const matched = parsed.derivatives.find(
              (d: any) => (d.arabic || "").trim() === activeVerseFilterDerivative.value.trim()
            );
            if (matched) {
              matched.persian = newMeaning;
            }
          }
        } else {
          // Editing main verb's Persian meaning
          parsed.persianMeaning = newMeaning;
          updatedBackText = newMeaning;
          const englishMatch = (currentCard.value.backText || "").match(/\(معادل انگلیسی:.*?\)/);
          if (englishMatch) {
            updatedBackText += `\n${englishMatch[0]}`;
          }
        }

        updatedNotesJsonString = JSON.stringify(parsed);
      } catch {}
    }

    await updateStudyCardInElp(cardId, {
      frontText: currentCard.value.frontText,
      backText: updatedBackText,
      notes: updatedNotesJsonString,
      tags: currentCard.value.tags,
    });

    currentCard.value.backText = updatedBackText;
    currentCard.value.notes = updatedNotesJsonString;

    const queueCard = cardsQueue.value.find((c) => c.cardId === cardId);
    if (queueCard) {
      queueCard.backText = updatedBackText;
      queueCard.notes = updatedNotesJsonString;
    }

    // Update verse meanings for all verses in the current list
    for (const v of versesList.value) {
      v.persianMeaning = newMeaning;
    }

    if (activeVerseFilterDerivative.value) {
      activeVerseDerivativePersian.value = newMeaning;
      toast.add({
        title: "بروزرسانی شد",
        description: `ترجمه مشتق «${activeVerseFilterDerivative.value}» در تمام آیات و دیتابیس ثبت شد.`,
        color: "green",
      });
    } else {
      activeVersePersianMeaning.value = newMeaning;
      toast.add({
        title: "بروزرسانی شد",
        description: "معنای کلمه در دیتابیس و تمام آیات بروزرسانی شد.",
        color: "green",
      });
    }

    editingVerseIndex.value = null;
  } catch (error: any) {
    toast.add({
      title: "خطا",
      description: error.data?.statusMessage || "خطا در ویرایش ترجمه.",
      color: "red",
    });
  } finally {
    isSavingQuickEdit.value = false;
  }
}

async function handleAnswerEvaluation(isCorrect: boolean): Promise<void> {
  if (!currentCard.value) return;

  const cardUnderReview = currentCard.value;

  try {
    const cId = cardUnderReview.cardId || cardUnderReview.id;
    const curBox = Number(cardUnderReview.currentBox || cardUnderReview._elpSource?.current_box || 1);
    const intervals = getBoxIntervalsFromSettings();
    const newBox = isCorrect ? Math.min(5, curBox + 1) : 1;
    const isLearned = isCorrect && curBox === 5;
    const daysToAdd = intervals[newBox - 1] || 1;
    const nowIso = new Date().toISOString();
    await uepUpdateDocument(
      cId,
      {
        ...(cardUnderReview._elpSource || {}),
        current_box: newBox,
        next_review_date: new Date(Date.now() + daysToAdd * 86400000).toISOString(),
        last_reviewed_at: nowIso,
        consecutive_correct_count: isCorrect ? (Number(cardUnderReview.consecutiveCorrectCount) || 0) + 1 : 0,
        total_correct_count: isCorrect ? (Number(cardUnderReview.totalCorrectCount) || 0) + 1 : (Number(cardUnderReview.totalCorrectCount) || 0),
        total_incorrect_count: !isCorrect ? (Number(cardUnderReview.totalIncorrectCount) || 0) + 1 : (Number(cardUnderReview.totalIncorrectCount) || 0),
        is_learned: isLearned,
        is_new_card: false,
        updated_at: nowIso,
      },
      "qucard",
      false,
    );

    if (isCorrect) {
      correctAnswersCount.value += 1;
      promotedToNextBoxCount.value += 1;
    } else {
      incorrectAnswersCount.value += 1;
      demotedToFirstBoxCount.value += 1;
      incorrectCardsList.value.push(cardUnderReview);
    }

    // Move to next card
    if (currentCardIndex.value + 1 < cardsQueue.value.length) {
      currentCardIndex.value += 1;
      isAnswerRevealed.value = false;
    } else {
      isSessionFinished.value = true;
    }
  } catch (error: any) {
    toast.add({
      title: "خطا",
      description: error.data?.statusMessage || "خطا در ثبت نتیجه مرور.",
      color: "red",
    });
  }
}

function repeatIncorrectCards(): void {
  if (incorrectCardsList.value.length === 0) return;
  cardsQueue.value = [...incorrectCardsList.value];
  currentCardIndex.value = 0;
  isAnswerRevealed.value = false;
  isSessionFinished.value = false;
  incorrectCardsList.value = [];
}

// Quran Verses Modal State & Logic
const isVersesModalOpen = ref(false);
const activeVerseVerbTitle = ref("");
const activeVerseSearchUrl = ref("");
const activeVersePersianMeaning = ref("");
const activeVerseVerbRoot = ref("");
const activeVerseFilterDerivative = ref("");
const isLoadingInitialVerses = ref(false);
const isLoadingMoreVerses = ref(false);
const versesErrorMessage = ref("");
const versesCurrentPage = ref(1);
const versesTotalCount = ref(0);
const versesTotalPages = ref(1);
const hasMoreVerses = ref(false);

const versesList = ref<
  Array<{
    location: string;
    surahNumber: number;
    surahName: string;
    ayahNumber: number;
    transliteration: string;
    englishMeaning: string;
    persianMeaning: string;
    makaremTranslation?: string;
    shirvaniTranslation?: string;
    verseHtml: string;
    addressText: string;
  }>
>([]);

interface QuranVerbDerivative {
  arabic: string;
  persian: string;
  english?: string;
  count?: number;
}

interface VerbParadigm {
  mazi?: string | null;
  mozare?: string | null;
  masdar?: string | null;
  meaning?: string | null;
  sourceLemma?: string | null;
  frequency?: number;
  reviewNote?: string | null;
}

interface QuranVerbMetadata {
  verb: string;
  root: string;
  baseWords: string[];
  verbParadigms: VerbParadigm[];
  rootMeanings: string[];
  form?: string;
  frequency: number;
  searchUrl: string;
  english: string;
  persianMeaning: string;
  derivatives: QuranVerbDerivative[];
}

function toPersianDigits(value: number | string): string {
  const persianDigits = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
  return String(value).replace(
    /[0-9]/g,
    (digit) => persianDigits[Number(digit)] || digit,
  );
}

function getQuranVerbMetadata(notes?: string | null): QuranVerbMetadata | null {
  if (!notes) return null;
  try {
    const parsedNotes = JSON.parse(notes);
    if (
      parsedNotes &&
      typeof parsedNotes === "object" &&
      (parsedNotes.root || parsedNotes.verb || parsedNotes.baseWords || parsedNotes.verbParadigms || parsedNotes.searchUrl)
    ) {
      const root = (parsedNotes.root || "").trim();
      const baseWords: string[] = Array.isArray(parsedNotes.baseWords)
        ? parsedNotes.baseWords
        : parsedNotes.verb
          ? [parsedNotes.verb]
          : [];
      const verbParadigms: VerbParadigm[] = Array.isArray(parsedNotes.verbParadigms)
        ? parsedNotes.verbParadigms
        : [];
      const rootMeanings: string[] = Array.isArray(parsedNotes.rootMeanings)
        ? parsedNotes.rootMeanings
        : parsedNotes.rootMeaning
          ? [parsedNotes.rootMeaning]
          : parsedNotes.persianMeaning
            ? [parsedNotes.persianMeaning]
            : [];

      const searchUrl =
        parsedNotes.searchUrl ||
        (root
          ? `https://corpus.quran.com/qurandic.jsp?q=${encodeURIComponent(root.replace(/\s+/g, ""))}`
          : "");

      const persianMeaning =
        parsedNotes.rootMeaning ||
        parsedNotes.persianMeaning ||
        rootMeanings.join(" / ") ||
        "";

      return {
        verb: baseWords.length > 0 ? baseWords.join("، ") : (parsedNotes.verb || root),
        root: root,
        baseWords: baseWords,
        verbParadigms: verbParadigms,
        rootMeanings: rootMeanings,
        form: parsedNotes.form || "",
        frequency: Number(parsedNotes.sourceFrequencySum || parsedNotes.frequency) || 0,
        searchUrl: searchUrl,
        english: parsedNotes.english || "",
        persianMeaning: persianMeaning,
        derivatives: Array.isArray(parsedNotes.derivatives)
          ? parsedNotes.derivatives
          : [],
      };
    }
  } catch {
    // not JSON
  }
  return null;
}

const currentVerbMetadata = computed<QuranVerbMetadata | null>(() => {
  return getQuranVerbMetadata(currentCard.value?.notes);
});

function getCardSearchUrl(notes?: string | null): string | null {
  return getQuranVerbMetadata(notes)?.searchUrl || null;
}

function getCardDerivatives(notes?: string | null): QuranVerbDerivative[] {
  return getQuranVerbMetadata(notes)?.derivatives || [];
}

function formatCardNotes(notes?: string | null): string {
  if (!notes) return "";
  try {
    const parsedNotes = JSON.parse(notes);
    if (parsedNotes && typeof parsedNotes === "object") {
      if (parsedNotes.searchUrl) {
        // اطلاعات افعال قرآن به صورت بهینه و اختصاصی نمایش داده می‌شود تا از تکرار جلوگیری شود
        return "";
      }
      return parsedNotes.text || parsedNotes.content || "";
    }
  } catch {
    // plain text
  }
  return notes;
}

function buildVersesQueryString(pageNumber: number): string {
  const queryParams = new URLSearchParams();
  if (currentCard.value?.cardId || currentCard.value?.id) {
    queryParams.set("cardId", currentCard.value.cardId || currentCard.value.id);
  }
  queryParams.set("searchVersesUrl", activeVerseSearchUrl.value);
  queryParams.set("searchPage", String(pageNumber));
  if (activeVersePersianMeaning.value) {
    queryParams.set("verbPersianMeaning", activeVersePersianMeaning.value);
  }
  if (activeVerseVerbRoot.value) {
    queryParams.set("verbRoot", activeVerseVerbRoot.value);
  }
  if (activeVerseFilterDerivative.value) {
    queryParams.set("filterDerivative", activeVerseFilterDerivative.value);
  }
  return queryParams.toString();
}

async function openVersesModal(
  card: any,
  derivativeArabic?: string,
): Promise<void> {
  const searchUrl = getCardSearchUrl(card.notes);
  if (!searchUrl) return;

  let verbTitle = (card.frontText || "").split("\n")[0];
  let persianMeaning = "";
  let verbRoot = "";
  let derivativePersian = "";
  try {
    const parsedNotes = JSON.parse(card.notes);
    if (parsedNotes.verb) {
      verbTitle = parsedNotes.verb;
    } else if (Array.isArray(parsedNotes.baseWords) && parsedNotes.baseWords.length > 0) {
      verbTitle = parsedNotes.baseWords.join("، ");
    } else if (parsedNotes.root) {
      verbTitle = `ریشه: ${parsedNotes.root}`;
    }

    if (parsedNotes.persianMeaning) {
      persianMeaning = parsedNotes.persianMeaning;
    } else if (Array.isArray(parsedNotes.rootMeanings)) {
      persianMeaning = parsedNotes.rootMeanings.join("؛ ");
    }

    if (parsedNotes.root) {
      verbRoot = parsedNotes.root.replace(/\s+/g, "");
    }
    if (derivativeArabic && Array.isArray(parsedNotes.derivatives)) {
      const matched = parsedNotes.derivatives.find(
        (d: any) => (d.arabic || "").trim() === derivativeArabic.trim()
      );
      if (matched) {
        derivativePersian = matched.persian || "";
      }
    }
  } catch {
    // ignore
  }

  activeVerseVerbTitle.value = verbTitle;
  activeVerseSearchUrl.value = searchUrl;
  activeVersePersianMeaning.value = persianMeaning;
  activeVerseVerbRoot.value = verbRoot;
  activeVerseFilterDerivative.value = (derivativeArabic || "").trim();
  activeVerseDerivativePersian.value = derivativePersian;
  isQuickEditingVerseMeaning.value = false;
  isVersesModalOpen.value = true;

  versesCurrentPage.value = 1;
  versesList.value = [];
  versesTotalCount.value = 0;
  versesTotalPages.value = 1;
  hasMoreVerses.value = false;
  versesErrorMessage.value = "";

  await loadInitialVerses();
}

function cleanUthmaniMarksOnly(text: string): string {
  if (!text) return "";
  return String(text)
    .replace(/[\u0653\u06D6-\u06ED\u0640]/g, "")
    .replace(/ءَا/g, "آ")
    .replace(/ءا/g, "آ")
    .replace(/ىٰ/g, "ا")
    .replace(/\u0670/g, "ا")
    .replace(/ٱ/g, "ا")
    .trim();
}

async function queryVersesInStudyFromElp(pageNumber: number) {
  const isDerivativeFilter = Boolean(activeVerseFilterDerivative.value);
  const rawTarget = (activeVerseFilterDerivative.value || activeVerseVerbTitle.value || activeVerseVerbRoot.value || "").trim();
  const fetchLimit = isDerivativeFilter ? 500 : 10;
  const offset = isDerivativeFilter ? 0 : Math.max(0, (pageNumber - 1) * 10);

  const allDerivatives = !isDerivativeFilter && currentCard.value
    ? getCardDerivatives(currentCard.value.notes).map((d: any) => d.arabic || "").filter(Boolean)
    : [];
  const normalizedDerivativesList = Array.from(
    new Set(
      [rawTarget, ...allDerivatives]
        .map((w) => stripArabicDiacritics(w))
        .filter(Boolean),
    ),
  );
  const normalizedSet = new Set(normalizedDerivativesList);

  let res: any = {};
  if (!isDerivativeFilter && normalizedDerivativesList.length > 1) {
    const combinedQuery = normalizedDerivativesList.slice(0, 80).join(" ");
    res = await uepGetDataSearch({ index_key: "quverse", textSearch: combinedQuery, offset, limit: fetchLimit });
  } else {
    const candidates = [rawTarget];
    if (rawTarget) {
      const stripped = stripArabicDiacritics(rawTarget);
      if (stripped && !candidates.includes(stripped)) candidates.push(stripped);
      if (/و[\u064B-\u065F]*ا$/.test(rawTarget)) {
        candidates.push(`${rawTarget}۟`);
        candidates.push(rawTarget.replace(/و([\u064B-\u065F]*)ا$/, "وٓا۟"));
      }
      if (rawTarget.includes("آ")) candidates.push(rawTarget.replace(/آ/g, "ءَا"));
      if (/ا[\u064B-\u065F]*ء/.test(rawTarget)) {
        candidates.push(rawTarget.replace(/ا([\u064B-\u065F]*)ء/g, "ا\u0653ء"));
      }
      if (/^ا/.test(rawTarget)) candidates.push(rawTarget.replace(/^ا/, "ٱ"));
    }
    for (const candidate of candidates) {
      if (!candidate) continue;
      res = await uepGetDataSearch({ index_key: "quverse", textSearch: candidate, offset, limit: fetchLimit });
      if ((res?.hits?.total?.value || 0) > 0) break;
    }
  }
  let hits = res?.hits?.hits || [];
  let totalCount = res?.hits?.total?.value || 0;

  if (isDerivativeFilter && hits.length > 0 && totalCount <= 500) {
    const cleanTarget = cleanUthmaniMarksOnly(rawTarget);
    const exactHits = hits.filter((h: any) =>
      (h?._source?.words || []).some((w: any) => cleanUthmaniMarksOnly(w.text_uthmani || "") === cleanTarget),
    );
    if (exactHits.length > 0) {
      hits = exactHits;
      totalCount = exactHits.length;
    }
    const startIdx = (pageNumber - 1) * 10;
    hits = hits.slice(startIdx, startIdx + 10);
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / 10));
  const normalizedTarget = stripArabicDiacritics(rawTarget);

  const verses = hits.map((h: any) => {
    const src = h._source || {};
    const surahNum = Number(src.surah_number) || 1;
    const ayahNum = Number(src.ayah_number) || 1;
    const surahName = SURAH_NAMES_PERSIAN[surahNum] || `سوره ${surahNum}`;
    const words = Array.isArray(src.words) ? src.words : [];
    let matchedWordObj: any = null;
    let verseHtml = "";
    if (words.length > 0) {
      const htmlParts: string[] = [];
      for (const w of words) {
        const wordText = w.text_uthmani || "";
        const wNorm = stripArabicDiacritics(wordText);
        const isMatch = isDerivativeFilter
          ? wordText.trim() === rawTarget || (normalizedTarget && wNorm === normalizedTarget)
          : normalizedSet.has(wNorm);
        if (isMatch) {
          htmlParts.push(`<span class="auu">${wordText}</span>`);
          if (!matchedWordObj) matchedWordObj = w;
        } else {
          htmlParts.push(wordText);
        }
      }
      verseHtml = htmlParts.join(" ");
    } else {
      verseHtml = src.content || "";
    }
    return {
      id: src.id || `${surahNum}:${ayahNum}`,
      verseKey: src.id || `${surahNum}:${ayahNum}`,
      surahNumber: surahNum,
      ayahNumber: ayahNum,
      surahName,
      addressText: `سوره ${surahName}، آیه ${toPersianDigits(ayahNum)}`,
      verseArabic: src.content || "",
      verseHtml,
      makaremTranslation: src.content_fa || "",
      shirvaniTranslation: src.shirvani_translation || "",
      persianMeaning: matchedWordObj?.persian_meaning || activeVersePersianMeaning.value || "",
      englishMeaning: "",
      transliteration: "",
      location: matchedWordObj?.location || `${surahNum}:${ayahNum}:1`,
      matchedWord: matchedWordObj?.text_uthmani || rawTarget,
      words,
    };
  });
  return { verses, totalCount, totalPages, hasMore: pageNumber < totalPages };
}

async function loadInitialVerses(): Promise<void> {
  if (!activeVerseSearchUrl.value) return;

  isLoadingInitialVerses.value = true;
  versesErrorMessage.value = "";

  try {
    const response: any = await queryVersesInStudyFromElp(1);
    versesList.value = response?.verses || [];
    const effectiveMeaning = activeVerseFilterDerivative.value
      ? activeVerseDerivativePersian.value
      : activeVersePersianMeaning.value;
    if (effectiveMeaning) {
      for (const v of versesList.value) {
        v.persianMeaning = effectiveMeaning;
      }
    }
    versesTotalCount.value = response?.totalCount || versesList.value.length;
    versesTotalPages.value = response?.totalPages || 1;
    hasMoreVerses.value = !!response?.hasMore;
    versesCurrentPage.value = 1;

    if (versesList.value.length === 0) {
      versesErrorMessage.value =
        "هیچ آیه‌ای برای این مورد در پایگاه داده قرآن یافت نشد.";
    }
  } catch (error: any) {
    versesErrorMessage.value =
      "خطا در بارگذاری آیات. لطفاً اتصال اینترنت خود را بررسی کرده و مجدداً تلاش نمایید.";
  } finally {
    isLoadingInitialVerses.value = false;
  }
}

async function loadMoreVerses(): Promise<void> {
  if (
    isLoadingMoreVerses.value ||
    !hasMoreVerses.value ||
    !activeVerseSearchUrl.value
  )
    return;

  isLoadingMoreVerses.value = true;
  const nextPage = versesCurrentPage.value + 1;

  try {
    const response: any = await queryVersesInStudyFromElp(nextPage);
    const newVerses = response?.verses || [];
    const effectiveMeaning = activeVerseFilterDerivative.value
      ? activeVerseDerivativePersian.value
      : activeVersePersianMeaning.value;
    if (effectiveMeaning) {
      for (const v of newVerses) {
        v.persianMeaning = effectiveMeaning;
      }
    }
    if (newVerses.length > 0) {
      versesList.value.push(...newVerses);
      versesCurrentPage.value = nextPage;
      hasMoreVerses.value = !!response?.hasMore;
      if (response?.totalCount) {
        versesTotalCount.value = response.totalCount;
      }
    } else {
      hasMoreVerses.value = false;
    }
  } catch (error: any) {
    // Keep existing verses if next page fails
  } finally {
    isLoadingMoreVerses.value = false;
  }
}

function handleVersesModalScroll(event: Event): void {
  const target = event.target as HTMLElement;
  if (!target) return;
  const distanceFromBottom =
    target.scrollHeight - target.scrollTop - target.clientHeight;
  if (
    distanceFromBottom < 180 &&
    hasMoreVerses.value &&
    !isLoadingMoreVerses.value
  ) {
    loadMoreVerses();
  }
}

// Keyboard shortcuts (Space to reveal, 1 for Incorrect, 2 for Correct)
function handleKeydown(event: KeyboardEvent): void {
  const eventTarget = event.target as HTMLElement | null;
  if (
    eventTarget &&
    (eventTarget.tagName === "INPUT" ||
      eventTarget.tagName === "TEXTAREA" ||
      eventTarget.isContentEditable)
  ) {
    return;
  }

  if (
    isSessionFinished.value ||
    !currentCard.value ||
    isVersesModalOpen.value ||
    isEditTranslationsModalOpen.value ||
    isQuickEditingVerb.value ||
    isQuickEditingMeaning.value ||
    isQuickEditingVerseMeaning.value ||
    editingVerseIndex.value !== null
  ) {
    return;
  }

  if (event.code === "Space") {
    event.preventDefault();
    if (!isAnswerRevealed.value) {
      revealAnswer();
    }
  } else if (isAnswerRevealed.value) {
    if (event.key === "1" || event.code === "ArrowLeft") {
      event.preventDefault();
      handleAnswerEvaluation(false);
    } else if (event.key === "2" || event.code === "ArrowRight") {
      event.preventDefault();
      handleAnswerEvaluation(true);
    }
  }
}

onMounted(() => {
  window.addEventListener("keydown", handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener("keydown", handleKeydown);
});
</script>

<template>
  <div class="w-full max-w-4xl lg:max-w-5xl mx-auto space-y-6">
    <!-- STUDY ACTIVE VIEW -->
    <div v-if="!isSessionFinished && currentCard" class="space-y-4">
      <!-- Session Top Bar -->
      <div
        class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs"
      >
        <div
          class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-3"
        >
          <div class="flex items-center gap-2.5">
            <span
              class="w-3.5 h-3.5 rounded-full shrink-0"
              :style="{ backgroundColor: currentCard.deckColor }"
            />
            <h2
              class="font-bold text-base sm:text-lg text-slate-800 dark:text-slate-200"
            >
              {{ currentCard.deckTitle }}
            </h2>
            <UDropdown
              :items="[
                [
                  { label: 'انتقال به جعبه اول', icon: 'i-heroicons-arrow-right-circle', disabled: currentCard.currentBox === 1, click: () => handleMoveCurrentCardToBox(1) },
                  { label: 'انتقال به جعبه دوم', icon: 'i-heroicons-arrow-right-circle', disabled: currentCard.currentBox === 2, click: () => handleMoveCurrentCardToBox(2) },
                  { label: 'انتقال به جعبه سوم', icon: 'i-heroicons-arrow-right-circle', disabled: currentCard.currentBox === 3, click: () => handleMoveCurrentCardToBox(3) },
                  { label: 'انتقال به جعبه چهارم', icon: 'i-heroicons-arrow-right-circle', disabled: currentCard.currentBox === 4, click: () => handleMoveCurrentCardToBox(4) },
                  { label: 'انتقال به جعبه پنجم', icon: 'i-heroicons-arrow-right-circle', disabled: currentCard.currentBox === 5, click: () => handleMoveCurrentCardToBox(5) },
                ]
              ]"
            >
              <button
                type="button"
                class="px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-bold text-xs border border-indigo-100 dark:border-indigo-900/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors inline-flex items-center gap-1"
                title="کلیک برای انتقال کارت به جعبه دلخواه"
              >
                <span>{{ BOX_ORDINAL_MAP[currentCard.currentBox] || ('جعبه ' + currentCard.currentBox) }}</span>
                <UIcon name="i-heroicons-chevron-down" class="w-3 h-3" />
              </button>
            </UDropdown>
          </div>

          <div
            class="flex items-center gap-2.5 text-xs w-full sm:w-auto justify-between sm:justify-end flex-wrap"
          >
            <div class="flex items-center gap-1.5">
              <span class="text-slate-500 shrink-0">ترتیب:</span>
              <USelect
                v-model="selectedStudyOrder"
                :options="studyOrderOptions"
                option-attribute="label"
                value-attribute="value"
                size="xs"
                class="w-44 sm:w-48"
              />
              <UButton
                v-if="selectedStudyOrder === 'random'"
                icon="i-heroicons-arrow-path"
                color="indigo"
                variant="soft"
                size="xs"
                title="بُر زدن مجدد کارت‌ها"
                @click="reShuffleCurrentQueue"
              />
            </div>

            <div class="flex items-center gap-1.5">
              <span class="text-slate-500 shrink-0">حجم:</span>
              <USelect
                v-model="selectedSessionLimit"
                :options="studyLimitOptions"
                option-attribute="label"
                value-attribute="value"
                size="xs"
                class="w-36 sm:w-40"
              />
            </div>

            <UButton
              to="/study"
              icon="i-heroicons-arrow-left"
              color="gray"
              variant="ghost"
              size="xs"
              label="خروج"
            />
          </div>
        </div>

        <!-- Progress Bar -->
        <div
          class="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden mb-2.5"
        >
          <div
            class="h-full bg-indigo-600 rounded-full transition-all duration-300"
            :style="{ width: `${progressPercentage}%` }"
          />
        </div>

        <!-- Sub counts -->
        <div
          class="flex items-center justify-between text-xs text-slate-500 font-medium"
        >
          <div class="flex items-center gap-4 sm:gap-6">
            <span class="text-slate-700 dark:text-slate-300 font-bold">
              کارت {{ currentCardIndex + 1 }} از {{ totalCardsInSession }}
            </span>
            <span class="text-emerald-600 font-bold flex items-center gap-1">
              <UIcon name="i-heroicons-check-circle" class="w-4 h-4" />
              درست: {{ correctAnswersCount }}
            </span>
            <span class="text-rose-500 font-bold flex items-center gap-1">
              <UIcon name="i-heroicons-x-circle" class="w-4 h-4" />
              اشتباه: {{ incorrectAnswersCount }}
            </span>
          </div>
          <span class="text-indigo-600 dark:text-indigo-400 font-bold"
            >پیشرفت: {{ progressPercentage }}%</span
          >
        </div>
      </div>

      <!-- FLASHCARD CONTAINER -->
      <div
        class="w-full h-[460px] sm:h-[540px] md:h-[580px] lg:h-[620px]"
      >
        <!-- FRONT FACE -->
        <div
          v-if="!isAnswerRevealed"
          key="study-front-face"
          class="study-card-face study-card-appear w-full h-full rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 shadow-xl p-4 sm:p-6 md:p-8 flex flex-col justify-between cursor-pointer"
          @click="revealAnswer"
        >
            <div
              class="flex items-center justify-between gap-2 text-xs text-slate-400 shrink-0"
            >
              <span class="flex items-center gap-1.5 font-medium">
                <UIcon
                  name="i-heroicons-question-mark-circle"
                  class="w-4 h-4 text-indigo-500"
                />
                رویه کارت (سؤال)
              </span>
              <div
                class="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end"
              >
                <UButton
                  v-if="getCardSearchUrl(currentCard.notes)"
                  color="amber"
                  variant="soft"
                  size="2xs"
                  icon="iآیات مرتبطn"
                  label="در کدام آیات مرتبط؟"
                  title="مشاهده آیات مرتبط با این فعل در قرآن"
                  @click.stop="openVersesModal(currentCard)"
                />
                <UButton
                  color="red"
                  variant="ghost"
                  size="2xs"
                  icon="i-heroicons-trash"
                  label="از قبل بلدم (حذف)"
                  :loading="isDeletingCard"
                  title="حذف کامل این کلمه به دلیل تسلط قبلی"
                  @click.stop="handleRemoveCurrentCard"
                />
                <span
                  class="text-xs hidden sm:inline text-slate-400 font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded"
                  >کلید Space برای پاسخ</span
                >
              </div>
            </div>

            <div
              class="flex-1 flex flex-col items-center justify-center py-6 px-4 gap-4"
            >
              <template v-if="currentVerbMetadata">
                <!-- Main Word / Verb Display -->
                <div
                  class="font-arabic text-4xl sm:text-5xl md:text-6xl font-extrabold text-slate-900 dark:text-white leading-relaxed text-center tracking-wide"
                >
                  {{ currentVerbMetadata.verb }}
                </div>

                <!-- Verb Paradigms Display (ماضی / مضارع / مصدر) -->
                <div
                  v-if="currentVerbMetadata.verbParadigms && currentVerbMetadata.verbParadigms.length > 0"
                  class="flex flex-col items-center gap-2 w-full max-w-xl"
                >
                  <span class="text-xs text-slate-400 font-semibold">صرف صیغه‌ها (ماضی، مضارع، مصدر):</span>
                  <div class="flex flex-col gap-2 w-full">
                    <div
                      v-for="(p, pIdx) in currentVerbMetadata.verbParadigms"
                      :key="pIdx"
                      class="bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl p-2.5 sm:p-3 flex items-center justify-around gap-2 text-center shadow-2xs"
                    >
                      <!-- ماضی -->
                      <div class="flex flex-col items-center flex-1">
                        <span class="text-[10px] text-slate-400 font-bold mb-0.5">ماضی</span>
                        <span class="font-arabic text-lg sm:text-2xl font-black text-rose-600 dark:text-rose-400 leading-tight">
                          {{ p.mazi || '—' }}
                        </span>
                      </div>

                      <div class="w-px h-8 bg-slate-200 dark:bg-slate-700"></div>

                      <!-- مضارع -->
                      <div class="flex flex-col items-center flex-1">
                        <span class="text-[10px] text-slate-400 font-bold mb-0.5">مضارع</span>
                        <span class="font-arabic text-lg sm:text-2xl font-black text-sky-600 dark:text-sky-400 leading-tight">
                          {{ p.mozare || '—' }}
                        </span>
                      </div>

                      <div class="w-px h-8 bg-slate-200 dark:bg-slate-700"></div>

                      <!-- مصدر -->
                      <div class="flex flex-col items-center flex-1">
                        <span class="text-[10px] text-slate-400 font-bold mb-0.5">مصدر</span>
                        <span class="font-arabic text-lg sm:text-2xl font-black text-amber-600 dark:text-amber-400 leading-tight">
                          {{ p.masdar || '—' }}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- Base Words Display -->
                <div
                  v-else-if="currentVerbMetadata.baseWords && currentVerbMetadata.baseWords.length > 0 && currentVerbMetadata.baseWords.join('، ') !== currentVerbMetadata.verb"
                  class="flex flex-col items-center gap-2"
                >
                  <span class="text-xs text-slate-400 font-semibold">فعل‌های پایه / واژه‌ها:</span>
                  <div class="flex flex-wrap items-center justify-center gap-2.5 max-w-xl">
                    <span
                      v-for="(word, wIdx) in currentVerbMetadata.baseWords"
                      :key="wIdx"
                      class="font-arabic text-2xl sm:text-3xl font-extrabold text-slate-800 dark:text-slate-100 bg-slate-100/90 dark:bg-slate-800/90 px-4 py-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs"
                    >
                      {{ word }}
                    </span>
                  </div>
                </div>

                <!-- Metadata Badges -->
                <div class="flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm pt-1">
                  <span
                    v-if="currentVerbMetadata.root"
                    class="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold border border-indigo-200/70 dark:border-indigo-800/50"
                  >
                    ریشه:
                    <strong class="font-arabic text-base leading-none">{{ currentVerbMetadata.root }}</strong>
                  </span>
                  <span
                    v-if="currentVerbMetadata.frequency > 0"
                    class="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-200/70 dark:border-emerald-800/50"
                  >
                    تکرار در قرآن:
                    <strong
                      >{{
                        toPersianDigits(currentVerbMetadata.frequency)
                      }}
                      بار</strong
                    >
                  </span>
                  <span
                    v-if="currentVerbMetadata.derivatives && currentVerbMetadata.derivatives.length > 0 && (!currentVerbMetadata.frequency || currentVerbMetadata.frequency === 0)"
                    class="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-semibold border border-amber-200/70 dark:border-amber-800/50"
                  >
                    تعداد مشتقات:
                    <strong>{{ toPersianDigits(currentVerbMetadata.derivatives.length) }} مشتق</strong>
                  </span>
                </div>
              </template>
              <div
                v-else
                class="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-extrabold text-slate-900 dark:text-white leading-relaxed text-center arabic-text tracking-wide whitespace-pre-wrap"
              >
                {{ currentCard.frontText }}
              </div>
            </div>

            <div
              class="text-center pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-400 shrink-0"
            >
              {{
                currentCard.tags
                  ? `برچسب‌ها: ${currentCard.tags}`
                  : "برای چرخش کارت و مشاهده پاسخ، روی کارت کلیک کنید یا کلید Space را بزنید"
              }}
            </div>
          </div>

        <!-- BACK FACE -->
        <div
          v-else
          key="study-back-face"
          class="study-card-face study-card-flip-in w-full h-full rounded-3xl bg-white dark:bg-slate-900 border-2 border-indigo-400/80 dark:border-indigo-800 shadow-xl p-4 sm:p-6 md:p-7 flex flex-col gap-3 overflow-hidden"
        >
            <!-- Top Bar (Fixed) -->
            <div
              class="flex items-center justify-between gap-2 text-xs text-indigo-600 dark:text-indigo-400 font-medium shrink-0"
            >
              <span class="flex items-center gap-1.5">
                <UIcon
                  name="i-heroicons-check-circle"
                  class="w-4 h-4 shrink-0"
                />
                <span>پشت کارت (پاسخ و معانی)</span>
              </span>
              <div class="flex items-center gap-1.5 sm:gap-2">
                <UButton
                  color="red"
                  variant="ghost"
                  size="2xs"
                  icon="i-heroicons-trash"
                  label="از قبل بلدم (حذف)"
                  :loading="isDeletingCard"
                  title="حذف کامل این کلمه به دلیل تسلط قبلی"
                  @click.stop="handleRemoveCurrentCard"
                />
                <span class="hidden sm:inline text-xs text-slate-400"
                  >دکمه‌های ارزیابی در زیر</span
                >
              </div>
            </div>

            <!-- Quran Verb Structured Layout: Fixed Core Summary + Scrollable Numbered Derivatives -->
            <template v-if="currentVerbMetadata">
              <!-- Fixed Core Info Card -->
              <div
                class="shrink-0 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl p-3 sm:p-4 space-y-2.5"
              >
                <div
                  class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-slate-700/70"
                >
                  <div class="flex flex-wrap items-center gap-2 sm:gap-2.5">
                    <template v-if="!isQuickEditingVerb">
                      <span
                        class="font-arabic text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-none"
                      >
                        {{ currentVerbMetadata.verb }}
                      </span>
                      <button
                        type="button"
                        class="text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="ویرایش سریع کلمه اصلی"
                        @click.stop="startQuickEditingVerb"
                      >
                        <UIcon name="i-heroicons-pencil-square" class="w-4 h-4" />
                      </button>
                    </template>
                    <div v-else class="flex items-center gap-1.5" @click.stop @keydown.stop>
                      <UInput
                        v-model="quickEditVerbInput"
                        size="xs"
                        class="w-36 font-arabic text-base font-bold"
                        placeholder="کلمه عربی..."
                        @keyup.enter="saveQuickEditVerb"
                        @keyup.esc="cancelQuickEditVerb"
                      />
                      <UButton
                        size="2xs"
                        color="green"
                        icon="i-heroicons-check"
                        :loading="isSavingQuickEdit"
                        title="ذخیره کلمه اصلی"
                        @click.stop="saveQuickEditVerb"
                      />
                      <UButton
                        size="2xs"
                        color="gray"
                        variant="ghost"
                        icon="i-heroicons-x-mark"
                        title="انصراف"
                        @click.stop="cancelQuickEditVerb"
                      />
                    </div>

                    <span
                      class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-100/80 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-300 text-xs font-semibold border border-indigo-200/70 dark:border-indigo-800/50"
                    >
                      ریشه:
                      <strong class="font-arabic text-sm leading-none">{{
                        currentVerbMetadata.root
                      }}</strong>
                    </span>
                    <span
                      class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100/80 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 text-xs font-semibold border border-emerald-200/70 dark:border-emerald-800/50"
                    >
                      تکرار:
                      <strong
                        >{{
                          toPersianDigits(currentVerbMetadata.frequency)
                        }}
                        بار</strong
                      >
                    </span>
                  </div>

                  <UButton
                    color="amber"
                    variant="soft"
                    size="xs"
                    icon="iآیات مرتبطn"
                    label="در کدام آیات مرتبط؟"
                    class="font-bold shadow-sm hover:bg-amber-100 dark:hover:bg-amber-950/60"
                    @click.stop="openVersesModal(currentCard)"
                  />
                </div>

                <div
                  class="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-4 text-right"
                >
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span
                      class="text-xs font-semibold text-slate-500 dark:text-slate-400"
                      >معنای محوری:</span
                    >
                    <template v-if="!isQuickEditingMeaning">
                      <span
                        class="text-base sm:text-xl font-extrabold text-indigo-700 dark:text-indigo-300 leading-snug"
                      >
                        {{
                          currentVerbMetadata.persianMeaning ||
                          (currentCard.backText || "").split("\n")[0]
                        }}
                      </span>
                      <button
                        type="button"
                        class="text-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors mr-1 p-0.5 rounded hover:bg-indigo-50 dark:hover:bg-indigo-950/60"
                        title="ویرایش سریع معنای محوری"
                        @click.stop="startQuickEditingMeaning"
                      >
                        <UIcon name="i-heroicons-pencil-square" class="w-4 h-4" />
                      </button>
                    </template>
                    <div v-else class="flex items-center gap-1.5" @click.stop @keydown.stop>
                      <UInput
                        v-model="quickEditMeaningInput"
                        size="xs"
                        class="w-48 sm:w-64 font-bold text-sm"
                        placeholder="معنای محوری کلمه..."
                        @keyup.enter="saveQuickEditMeaning"
                        @keyup.esc="cancelQuickEditMeaning"
                      />
                      <UButton
                        size="2xs"
                        color="green"
                        icon="i-heroicons-check"
                        :loading="isSavingQuickEdit"
                        title="ذخیره معنای محوری"
                        @click.stop="saveQuickEditMeaning"
                      />
                      <UButton
                        size="2xs"
                        color="gray"
                        variant="ghost"
                        icon="i-heroicons-x-mark"
                        title="انصراف"
                        @click.stop="cancelQuickEditMeaning"
                      />
                    </div>
                  </div>
                  <div
                    v-if="currentVerbMetadata.english"
                    class="flex items-center gap-1.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400 shrink-0"
                  >
                    <span>معادل انگلیسی:</span>
                    <span
                      class="font-sans font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 dir-ltr"
                    >
                      {{ currentVerbMetadata.english }}
                    </span>
                  </div>
                </div>
              </div>

              <!-- Scrollable Aligned Derivatives Table with Sticky Header -->
              <div
                v-if="currentVerbMetadata.derivatives.length > 0"
                class="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-800/40 rounded-2xl overflow-hidden"
                @click.stop
              >
                <div
                  class="shrink-0 px-3.5 py-2 border-b border-amber-200/70 dark:border-amber-800/40 bg-amber-50/80 dark:bg-amber-950/30 flex items-center justify-between gap-2"
                >
                  <div
                    class="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-300"
                  >
                    <UIcon
                      name="i-heroicons-table-cells"
                      class="w-4 h-4 text-amber-600 shrink-0"
                    />
                    <span
                      >مشتقات این ریشه در قرآن (برای مشاهده آیات هر مشتق، روی
                      سطر کلیک کنید)</span
                    >
                  </div>
                  <div class="flex items-center gap-2 shrink-0">
                    <UButton
                      color="amber"
                      variant="ghost"
                      size="2xs"
                      icon="i-heroicons-pencil-square"
                      label="ویرایش مشتقات"
                      class="font-bold text-xs"
                      title="ویرایش ترجمه فارسی مشتقات"
                      @click.stop="openEditTranslationsModal"
                    />
                    <span
                      class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/50"
                    >
                      {{
                        toPersianDigits(currentVerbMetadata.derivatives.length)
                      }}
                      مورد
                    </span>
                  </div>
                </div>

                <div class="flex-1 min-h-0 overflow-auto">
                  <table class="w-full min-w-[540px] text-right border-collapse table-fixed">
                    <thead
                      class="sticky top-0 z-10 bg-amber-100/95 dark:bg-slate-800 border-b border-amber-200 dark:border-slate-700 text-[11px] sm:text-xs font-bold text-amber-950 dark:text-amber-200"
                    >
                      <tr class="divide-x divide-x-reverse divide-amber-200/70 dark:divide-slate-700">
                        <th class="py-2.5 px-3 text-right w-14 whitespace-nowrap">
                          شماره
                        </th>
                        <th class="py-2.5 px-3 sm:px-4 text-right w-[22%] whitespace-nowrap">
                          مشتق شده
                        </th>
                        <th class="py-2.5 px-3 sm:px-4 text-right w-[30%]">
                          ترجمه
                        </th>
                        <th class="py-2.5 px-3 sm:px-4 text-right w-[18%] whitespace-nowrap">
                          تکرار در قرآن
                        </th>
                        <th class="py-2.5 px-3 sm:px-4 text-right w-[22%]">
                          معادل انگلیسی
                        </th>
                      </tr>
                    </thead>
                    <tbody
                      class="divide-y divide-amber-100/80 dark:divide-slate-800"
                    >
                      <tr
                        v-for="(
                          derivative, index
                        ) in currentVerbMetadata.derivatives"
                        :key="index"
                        class="cursor-pointer odd:bg-white even:bg-amber-50/25 dark:odd:bg-slate-900 dark:even:bg-slate-800/30 hover:bg-amber-50/90 dark:hover:bg-amber-950/30 transition-colors group divide-x divide-x-reverse divide-amber-100/60 dark:divide-slate-800/70"
                        title="برای مشاهده آیات مربوط به این مشتق کلیک کنید"
                        @click.stop="
                          openVersesModal(currentCard, derivative.arabic)
                        "
                      >
                        <td
                          class="py-2.5 px-3 text-right align-middle whitespace-nowrap"
                        >
                          <span
                            class="inline-flex w-6 h-6 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 font-bold text-xs items-center justify-center border border-amber-200/80 dark:border-amber-800/60 group-hover:bg-amber-200 dark:group-hover:bg-amber-900"
                          >
                            {{ toPersianDigits(index + 1) }}
                          </span>
                        </td>
                        <td
                          class="py-2.5 px-3 sm:px-4 text-right align-middle whitespace-nowrap"
                        >
                          <span
                            class="font-arabic font-bold text-lg sm:text-xl text-red-600 dark:text-rose-400 leading-normal"
                          >
                            {{ derivative.arabic }}
                          </span>
                        </td>
                        <td class="py-2.5 px-3 sm:px-4 text-right align-middle">
                          <span
                            class="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 leading-relaxed"
                          >
                            {{ derivative.persian }}
                          </span>
                        </td>
                        <td
                          class="py-2.5 px-3 sm:px-4 text-right align-middle whitespace-nowrap"
                        >
                          <span
                            class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-bold text-xs border border-emerald-200/70 dark:border-emerald-800/50"
                          >
                            {{
                              derivative.count
                                ? `${toPersianDigits(derivative.count)} بار`
                                : "-"
                            }}
                          </span>
                        </td>
                        <td class="py-2.5 px-3 sm:px-4 text-right align-middle">
                          <span
                            class="text-xs text-slate-500 dark:text-slate-400 font-sans inline-block dir-ltr break-words"
                          >
                            {{ derivative.english || "-" }}
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div
                v-else
                class="flex-1 flex items-center justify-center text-xs text-slate-400"
              >
                مشتق دیگری برای این فعل ثبت نشده است.
              </div>
            </template>

            <!-- Generic Non-Quran Flashcard Layout -->
            <div
              v-else
              class="flex-1 min-h-0 flex flex-col items-center py-4 px-2 space-y-4 overflow-y-auto"
            >
              <div class="my-auto flex flex-col items-center space-y-4 w-full">
                <div
                  class="inline-block px-4 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-bold arabic-text border border-slate-200 dark:border-slate-700"
                >
                  سؤال: {{ currentCard.frontText }}
                </div>

                <div
                  class="text-xl sm:text-2xl md:text-3xl font-bold text-slate-900 dark:text-white leading-relaxed text-center max-w-2xl whitespace-pre-wrap"
                >
                  {{ currentCard.backText }}
                </div>

                <div
                  v-if="formatCardNotes(currentCard.notes)"
                  class="text-xs sm:text-sm text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/80 p-3 sm:p-4 rounded-xl border border-slate-200/60 dark:border-slate-700 max-w-2xl text-center leading-relaxed"
                >
                  {{ formatCardNotes(currentCard.notes) }}
                </div>
              </div>
            </div>

            <!-- Bottom Evaluation Hint (Fixed) -->
            <div
              class="text-center pt-2.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-400 shrink-0"
            >
              آیا این کارت را در حافظه داشتید؟ یکی از گزینه‌های زیر را انتخاب
              کنید:
            </div>
          </div>
        </div>

      <!-- Action Buttons below the Card -->
      <div class="pt-2">
        <!-- Reveal Answer Button -->
        <div v-if="!isAnswerRevealed">
          <UButton
            block
            size="xl"
            color="indigo"
            class="py-4 sm:py-5 text-base sm:text-lg font-bold shadow-lg shadow-indigo-500/20"
            icon="i-heroicons-arrow-path-rounded-square"
            @click="revealAnswer"
          >
            نمایش پاسخ (کلید Space)
          </UButton>
        </div>

        <!-- Evaluation Buttons (I Knew it / I Forgot) -->
        <div v-else class="space-y-3">
          <div class="grid grid-cols-2 gap-3 sm:gap-6">
            <UButton
              size="xl"
              color="red"
              variant="solid"
              class="py-4 sm:py-5 text-sm sm:text-base md:text-lg font-bold justify-center shadow-lg shadow-red-500/20"
              icon="i-heroicons-x-circle"
              @click="handleAnswerEvaluation(false)"
            >
              بلد نبودم (کلید ۱ یا ←)
            </UButton>

            <UButton
              size="xl"
              color="emerald"
              variant="solid"
              class="py-4 sm:py-5 text-sm sm:text-base md:text-lg font-bold justify-center shadow-lg shadow-emerald-500/20"
              icon="i-heroicons-check-circle"
              @click="handleAnswerEvaluation(true)"
            >
              بلد بودم (کلید ۲ یا →)
            </UButton>
          </div>

          <div class="flex justify-center pt-1">
            <UButton
              color="gray"
              variant="ghost"
              size="xs"
              icon="i-heroicons-trash"
              class="text-slate-400 hover:text-red-600 text-xs"
              label="این کلمه را از قبل بلد بودم (حذف کامل کارت)"
              :loading="isDeletingCard"
              @click="handleRemoveCurrentCard"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- SESSION COMPLETED VIEW -->
    <div
      v-else
      class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 shadow-lg text-center space-y-6"
    >
      <div
        class="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-600 mx-auto flex items-center justify-center"
      >
        <UIcon name="i-heroicons-trophy" class="w-8 h-8" />
      </div>

      <div>
        <h2 class="text-2xl font-black text-slate-900 dark:text-white">
          آفرین! جلسه مرور به پایان رسید
        </h2>
        <p class="text-xs sm:text-sm text-slate-500 mt-1">
          کارت‌های امروز با موفقیت در جعبه لایتنر ثبت و ارتقا یافتند.
        </p>
      </div>

      <!-- Results Grid -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div class="p-3 bg-slate-50 dark:bg-slate-800 rounded-2xl">
          <span class="text-xs text-slate-400 block mb-1">مرور شده</span>
          <span class="text-xl font-bold">{{ totalCardsInSession }} کارت</span>
        </div>

        <div
          class="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-2xl text-emerald-600"
        >
          <span class="text-xs text-emerald-500 block mb-1">پاسخ‌های صحیح</span>
          <span class="text-xl font-bold">{{ correctAnswersCount }}</span>
        </div>

        <div
          class="p-3 bg-rose-50 dark:bg-rose-950/40 rounded-2xl text-rose-500"
        >
          <span class="text-xs text-rose-400 block mb-1">پاسخ‌های اشتباه</span>
          <span class="text-xl font-bold">{{ incorrectAnswersCount }}</span>
        </div>

        <div
          class="p-3 bg-indigo-50 dark:bg-indigo-950/40 rounded-2xl text-indigo-600"
        >
          <span class="text-xs text-indigo-400 block mb-1">مدت زمان</span>
          <span class="text-sm font-bold block mt-1">{{
            studyDurationMinutes
          }}</span>
        </div>
      </div>

      <!-- Actions -->
      <div
        class="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4"
      >
        <UButton
          to="/dashboard"
          size="lg"
          color="gray"
          variant="soft"
          icon="i-heroicons-home"
          label="بازگشت به داشبورد"
        />

        <UButton
          v-if="incorrectCardsList.length > 0"
          size="lg"
          color="amber"
          variant="soft"
          icon="i-heroicons-arrow-path"
          :label="`مرور مجدد اشتباهات (${incorrectCardsList.length})`"
          @click="repeatIncorrectCards"
        />

        <UButton
          to="/decks"
          size="lg"
          color="indigo"
          icon="i-heroicons-folder"
          label="مشاهده دسته‌ها"
        />
      </div>
    </div>

    <!-- Quran Verses Modal -->
    <UModal
      v-model="isVersesModalOpen"
      :ui="{
        width: 'w-full sm:max-w-3xl md:max-w-4xl',
        rounded: 'rounded-3xl',
      }"
    >
      <div
        class="flex flex-col max-h-[88vh] overflow-hidden bg-white dark:bg-slate-900 rounded-3xl"
      >
        <!-- Modal Header -->
        <div
          class="shrink-0 flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-3 gap-y-2 px-3 sm:px-5 py-2.5 bg-slate-50/90 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800"
        >
          <div class="flex items-center gap-2 sm:gap-3 flex-wrap sm:flex-nowrap min-w-0 flex-1">
            <!-- Icon -->
            <div
              class="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-200/60 dark:border-amber-800/40 hidden sm:flex"
            >
              <UIcon name="i-heroicons-book-open" class="w-4 h-4" />
            </div>

            <!-- Derivative or Verb Section -->
            <div class="flex items-center gap-1.5 shrink-0">
              <template v-if="activeVerseFilterDerivative">
                <span class="text-xs text-slate-500 font-medium shrink-0">مشتق:</span>

                <span
                  class="font-arabic text-red-600 dark:text-rose-400 font-bold text-base sm:text-lg leading-tight px-2 py-0.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200/70 dark:border-rose-800/50 inline-flex items-center"
                >
                  {{ activeVerseFilterDerivative }}
                </span>

                <span
                  class="text-[11px] px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 text-slate-500 border border-slate-200 dark:border-slate-700 shrink-0 hidden md:inline-flex items-center gap-1"
                >
                  از فعل
                  <strong class="font-arabic text-xs font-bold text-slate-700 dark:text-slate-200">
                    {{ activeVerseVerbTitle }}
                  </strong>
                </span>
              </template>

              <template v-else>
                <span class="text-xs text-slate-500 font-medium shrink-0">فعل:</span>
                <span
                  class="font-arabic text-amber-700 dark:text-amber-300 font-bold text-base sm:text-lg leading-tight px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200/70 dark:border-amber-800/50"
                >
                  {{ activeVerseVerbTitle }}
                </span>
              </template>
            </div>

            <!-- Separator on desktop -->
            <span class="hidden sm:inline text-slate-300 dark:text-slate-700">|</span>

            <!-- Meaning Section -->
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="text-xs text-slate-500 font-medium shrink-0">ترجمه:</span>

              <!-- Display mode -->
              <template v-if="!isQuickEditingVerseMeaning">
                <span
                  class="font-bold text-xs sm:text-sm text-indigo-700 dark:text-indigo-300 bg-indigo-50/80 dark:bg-indigo-950/50 px-2 py-0.5 rounded-lg border border-indigo-200/60 dark:border-indigo-800/40 shrink-0 max-w-[140px] sm:max-w-[200px] truncate"
                  :title="activeVerseFilterDerivative ? activeVerseDerivativePersian : activeVersePersianMeaning"
                >
                  {{
                    activeVerseFilterDerivative
                      ? (activeVerseDerivativePersian || "بدون ترجمه")
                      : (activeVersePersianMeaning || "بدون ترجمه")
                  }}
                </span>
                <button
                  type="button"
                  class="text-indigo-500 hover:text-indigo-700 dark:hover:text-indigo-300 p-0.5 rounded hover:bg-indigo-50 dark:hover:bg-indigo-950/60 transition-colors shrink-0"
                  :title="activeVerseFilterDerivative ? 'ویرایش سریع ترجمه این مشتق' : 'ویرایش سریع معنای کلمه'"
                  @click="startQuickEditingVerseMeaning"
                >
                  <UIcon name="i-heroicons-pencil-square" class="w-3.5 h-3.5" />
                </button>
              </template>

              <!-- Edit mode -->
              <div v-else class="flex items-center gap-1" @click.stop @keydown.stop>
                <UInput
                  v-model="quickEditVerseMeaningInput"
                  size="2xs"
                  class="w-32 sm:w-48 font-medium text-xs"
                  :placeholder="activeVerseFilterDerivative ? 'ترجمه فارسی مشتق...' : 'معنای اصلی کلمه...'"
                  @keyup.enter="saveQuickEditVerseMeaning"
                  @keyup.esc="cancelQuickEditVerseMeaning"
                />
                <UButton
                  size="2xs"
                  color="green"
                  icon="i-heroicons-check"
                  :loading="isSavingQuickEdit"
                  title="ذخیره در دیتابیس"
                  @click="saveQuickEditVerseMeaning"
                />
                <UButton
                  size="2xs"
                  color="gray"
                  variant="ghost"
                  icon="i-heroicons-x-mark"
                  title="انصراف"
                  @click="cancelQuickEditVerseMeaning"
                />
              </div>
            </div>

            <!-- Separator on desktop -->
            <span class="hidden sm:inline text-slate-300 dark:text-slate-700">|</span>

            <!-- Verses Count Badge -->
            <div class="flex items-center gap-1 shrink-0 text-xs text-slate-500">
              <span v-if="isLoadingInitialVerses" class="text-[11px] text-slate-400">در حال دریافت آیات...</span>
              <span
                v-else
                class="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60 shrink-0 whitespace-nowrap"
              >
                نمایش
                <strong class="text-slate-800 dark:text-slate-100 font-bold">{{ toPersianDigits(versesList.length) }}</strong>
                از
                <strong class="text-amber-600 dark:text-amber-400 font-bold">{{ toPersianDigits(versesTotalCount) }}</strong>
                آیه
              </span>
            </div>
          </div>

          <!-- Close Button -->
          <UButton
            color="gray"
            variant="ghost"
            icon="i-heroicons-x-mark"
            size="sm"
            class="rounded-xl shrink-0"
            title="بستن پنجره"
            @click="isVersesModalOpen = false"
          />
        </div>

        <!-- Modal Body (Scrollable Container with Infinite Scroll) -->
        <div
          class="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4"
          @scroll="handleVersesModalScroll"
        >
          <!-- Initial Loading State -->
          <div
            v-if="isLoadingInitialVerses"
            class="py-16 flex flex-col items-center justify-center space-y-3 text-slate-500"
          >
            <UIcon
              name="i-heroicons-arrow-path"
              class="w-10 h-10 animate-spin text-amber-500"
            />
            <p class="text-xs font-semibold">
              در حال بارگذاری آیات مرتبط و هایلایت فعل در متن قرآن...
            </p>
          </div>

          <!-- Error State -->
          <div
            v-else-if="versesErrorMessage"
            class="py-12 flex flex-col items-center justify-center text-center space-y-3"
          >
            <UIcon
              name="i-heroicons-exclamation-triangle"
              class="w-10 h-10 text-rose-500"
            />
            <p class="text-sm font-medium text-slate-700 dark:text-slate-300">
              {{ versesErrorMessage }}
            </p>
            <UButton
              color="amber"
              variant="soft"
              size="xs"
              label="تلاش مجدد"
              icon="i-heroicons-arrow-path"
              @click="loadInitialVerses"
            />
          </div>

          <!-- Verses List -->
          <div v-else-if="versesList.length > 0" class="space-y-3.5">
            <div
              v-for="(verseItem, index) in versesList"
              :key="index"
              class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-2xs hover:border-amber-300 dark:hover:border-amber-900/60 transition-all flex flex-col justify-between"
            >
              <!-- Top Row: Address Badge & Location Index -->
              <div
                class="flex items-center justify-between pb-2.5 mb-2 border-b border-slate-100 dark:border-slate-800/80 text-xs"
              >
                <div class="flex items-center gap-2">
                  <span
                    class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold text-xs border border-amber-200/70 dark:border-amber-900/50"
                  >
                    <UIcon name="i-heroicons-bookmark" class="w-3.5 h-3.5" />
                    {{ verseItem.addressText }}
                  </span>
                  <span
                    class="text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500"
                  >
                    #{{ index + 1 }}
                  </span>
                </div>
              </div>

              <!-- Center: Arabic Verse Text with Highlighted Verb -->
              <div
                class="quran-verse-text text-slate-900 dark:text-slate-100 py-3 leading-loose"
                v-html="verseItem.verseHtml"
              />

              <!-- Persian Word-by-Word Translation (Dr. Ali Shirvani) -->
              <div
                v-if="verseItem.shirvaniTranslation"
                class="my-2 p-3 sm:p-3.5 bg-sky-50/75 dark:bg-sky-950/25 rounded-xl border border-sky-200/75 dark:border-sky-900/40 text-xs sm:text-sm"
              >
                <div
                  class="flex items-center gap-1.5 font-bold text-sky-800 dark:text-sky-300 text-xs mb-1.5"
                >
                  <UIcon
                    name="i-heroicons-language"
                    class="w-4 h-4 shrink-0 text-sky-600 dark:text-sky-400"
                  />
                  <span>ترجمه واژه به واژه (دکتر علی شیروانی):</span>
                </div>
                <p
                  class="text-slate-800 dark:text-slate-200 leading-relaxed font-sans text-justify text-xs sm:text-sm font-medium"
                >
                  {{ verseItem.shirvaniTranslation }}
                </p>
              </div>

              <!-- Persian Translation (Ayatollah Makarem Shirazi) -->
              <div
                v-if="verseItem.makaremTranslation"
                class="my-2 p-3 sm:p-3.5 bg-emerald-50/70 dark:bg-emerald-950/25 rounded-xl border border-emerald-200/70 dark:border-emerald-900/40 text-xs sm:text-sm"
              >
                <div
                  class="flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300 text-xs mb-1.5"
                >
                  <UIcon
                    name="i-heroicons-document-text"
                    class="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  />
                  <span>ترجمه روان قرآن (آیت‌الله مکارم شیرازی):</span>
                </div>
                <p
                  class="text-slate-800 dark:text-slate-200 leading-relaxed font-sans text-justify text-xs sm:text-sm font-medium"
                >
                  {{ verseItem.makaremTranslation }}
                </p>
              </div>

              <!-- Bottom Row: Persian Meaning + English Meaning + Transliteration -->
              <div
                class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 mt-1 border-t border-slate-100 dark:border-slate-800/80 text-xs"
              >
                <!-- Meaning in Persian and English -->
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="text-slate-400 text-[11px]"
                    >معنی در این آیه:</span
                  >
                  <template v-if="editingVerseIndex !== index">
                    <span
                      class="font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-md border border-amber-200/50 dark:border-amber-900/30"
                    >
                      {{ verseItem.persianMeaning || activeVerseDerivativePersian || activeVersePersianMeaning || "بدون ترجمه" }}
                    </span>
                    <button
                      type="button"
                      class="text-amber-500 hover:text-amber-700 dark:hover:text-amber-300 p-0.5 rounded hover:bg-amber-50 dark:hover:bg-amber-950/60 transition-colors"
                      title="ویرایش سریع این معنی"
                      @click.stop="startEditingVerseItemMeaning(index, verseItem)"
                    >
                      <UIcon name="i-heroicons-pencil-square" class="w-3.5 h-3.5" />
                    </button>
                  </template>
                  <div v-else class="flex items-center gap-1.5" @click.stop @keydown.stop>
                    <UInput
                      v-model="editingVerseItemInput"
                      size="2xs"
                      class="w-44 sm:w-56 text-xs font-bold"
                      placeholder="معنی جدید در این آیه..."
                      @keyup.enter="saveEditingVerseItemMeaning(index, verseItem)"
                      @keyup.esc="cancelEditingVerseItemMeaning"
                    />
                    <UButton
                      size="2xs"
                      color="green"
                      icon="i-heroicons-check"
                      :loading="isSavingQuickEdit"
                      title="ذخیره در دیتابیس"
                      @click="saveEditingVerseItemMeaning(index, verseItem)"
                    />
                    <UButton
                      size="2xs"
                      color="gray"
                      variant="ghost"
                      icon="i-heroicons-x-mark"
                      title="انصراف"
                      @click="cancelEditingVerseItemMeaning"
                    />
                  </div>
                  <span
                    class="text-slate-500 dark:text-slate-400 font-sans text-xs dir-ltr"
                  >
                    ({{ verseItem.englishMeaning }})
                  </span>
                </div>

                <!-- Transliteration -->
                <div
                  v-if="verseItem.transliteration"
                  class="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono dir-ltr shrink-0"
                >
                  <span
                    class="text-slate-300 dark:text-slate-600 font-sans text-[10px]"
                    >تلفظ:</span
                  >
                  <span
                    class="bg-slate-50 dark:bg-slate-800 px-2 py-0.5 rounded"
                    >{{ verseItem.transliteration }}</span
                  >
                </div>
              </div>
            </div>

            <!-- Pagination / Load More Footer -->
            <div
              v-if="hasMoreVerses"
              class="py-4 flex flex-col items-center justify-center gap-2"
            >
              <UButton
                color="amber"
                variant="solid"
                size="sm"
                icon="i-heroicons-arrow-down-tray"
                :loading="isLoadingMoreVerses"
                :label="
                  isLoadingMoreVerses
                    ? 'در حال دریافت ۵۰ آیه بعدی...'
                    : `بارگذاری ۵۰ آیه بعدی (تاکنون ${versesList.length} از ${versesTotalCount})`
                "
                class="font-semibold shadow-xs"
                @click="loadMoreVerses"
              />
              <span class="text-[11px] text-slate-400"
                >یا اسکرول کنید تا ۵۰ آیه بعدی خودکار اضافه شوند</span
              >
            </div>
            <div
              v-else-if="versesList.length > 0"
              class="py-4 text-center text-xs text-slate-400 font-medium"
            >
              پایان تمام {{ toPersianDigits(versesTotalCount) }} آیه یافت‌شده
              {{
                activeVerseFilterDerivative
                  ? "برای این مشتق"
                  : "برای این فعل در قرآن کریم"
              }}.
            </div>
          </div>

          <!-- Empty State -->
          <div v-else class="py-14 text-center text-slate-400 text-xs">
            هیچ آیه‌ای برای نمایش یافت نشد.
          </div>
        </div>

        <!-- Modal Footer -->
        <div
          class="shrink-0 px-4 sm:px-6 py-3.5 bg-slate-50/90 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400"
        >
          <div class="flex items-center gap-1.5">
            <UIcon
              name="i-heroicons-information-circle"
              class="w-4 h-4 text-slate-400 shrink-0"
            />
            <span>
              مجموع کل:
              <strong class="text-slate-800 dark:text-slate-100">{{
                toPersianDigits(versesTotalCount)
              }}</strong>
              آیه
              {{
                activeVerseFilterDerivative ? "برای این مشتق" : "در سراسر قرآن"
              }}
            </span>
          </div>
          <UButton
            color="gray"
            variant="solid"
            label="بستن پنجره"
            size="sm"
            class="px-4 font-semibold rounded-xl"
            @click="isVersesModalOpen = false"
          />
        </div>
      </div>
    </UModal>

    <!-- Edit Translations and Derivatives Modal -->
    <UModal v-model="isEditTranslationsModalOpen" :ui="{ width: 'sm:max-w-2xl' }">
      <div class="p-5 sm:p-6 space-y-4 max-h-[85vh] flex flex-col">
        <!-- Modal Header -->
        <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 shrink-0">
          <div>
            <h3 class="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <UIcon name="i-heroicons-pencil-square" class="w-5 h-5 text-indigo-600" />
              <span>ویرایش ترجمه کلمه و مشتقات در دیتابیس</span>
            </h3>
            <p class="text-xs text-slate-400 mt-0.5">
              ترجمه اصلاح‌شده مستقیماً در دیتابیس برنامه ذخیره خواهد شد.
            </p>
          </div>
          <UButton
            color="gray"
            variant="ghost"
            icon="i-heroicons-x-mark"
            size="xs"
            @click="isEditTranslationsModalOpen = false"
          />
        </div>

        <!-- Scrollable Form Body -->
        <div class="space-y-4 overflow-y-auto pr-1 flex-1 min-h-0">
          <!-- Word Arabic Display Box -->
          <div class="bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/60 dark:border-indigo-800/40 rounded-2xl p-3 sm:p-4 flex items-center justify-between">
            <div class="flex items-center gap-3">
              <span class="text-xs text-indigo-700 dark:text-indigo-300 font-medium">کلمه:</span>
              <span class="font-arabic text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
                {{ editWordArabic }}
              </span>
            </div>
            <span v-if="editWordRoot" class="text-xs font-semibold px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 text-indigo-800 dark:text-indigo-200 border border-indigo-200/50 shadow-2xs">
              ریشه: <strong class="font-arabic">{{ editWordRoot }}</strong>
            </span>
          </div>

          <!-- Section 1: Main Word Persian Meaning -->
          <div class="space-y-1.5">
            <label class="block text-xs font-bold text-slate-700 dark:text-slate-200">
              معنای اصلی کلمه (معنای محوری پشت کارت) *
            </label>
            <UInput
              v-model="editMainPersianMeaning"
              size="md"
              class="w-full"
              placeholder="معنای اصلی کلمه را وارد کنید..."
              autofocus
            />
          </div>

          <!-- Section 2: Quran Derivatives Persian Meanings List -->
          <div v-if="editDerivativesList.length > 0" class="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div class="flex items-center justify-between">
              <label class="block text-xs font-bold text-amber-800 dark:text-amber-300">
                ترجمه مشتقات این کلمه در قرآن ({{ toPersianDigits(editDerivativesList.length) }} مشتق):
              </label>
              <span class="text-[11px] text-slate-400">
                ترجمه هر مشتق را مستقلاً اصلاح کنید
              </span>
            </div>

            <div class="space-y-2.5 max-h-72 overflow-y-auto pl-1">
              <div
                v-for="(derivativeItem, dIndex) in editDerivativesList"
                :key="`deriv_${dIndex}`"
                class="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3 space-y-2"
              >
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <span class="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center justify-center">
                      {{ toPersianDigits(dIndex + 1) }}
                    </span>
                    <span class="font-arabic text-xl font-bold text-rose-600 dark:text-rose-400">
                      {{ derivativeItem.arabic }}
                    </span>
                    <span v-if="derivativeItem.count" class="text-[11px] text-slate-400">
                      ({{ toPersianDigits(derivativeItem.count) }} بار در قرآن)
                    </span>
                  </div>

                  <span v-if="derivativeItem.english" class="text-[11px] text-slate-400 font-sans dir-ltr">
                    {{ derivativeItem.english }}
                  </span>
                </div>

                <div class="flex items-center gap-2">
                  <span class="text-xs text-slate-500 shrink-0">ترجمه فارسی:</span>
                  <UInput
                    v-model="derivativeItem.persian"
                    size="sm"
                    class="flex-1"
                    placeholder="ترجمه این مشتق در قرآن..."
                  />
                </div>
              </div>
            </div>
          </div>

          <!-- Section 3: Generic notes (if not Quran word with derivatives) -->
          <div v-else-if="!currentVerbMetadata" class="space-y-1.5">
            <label class="block text-xs font-bold text-slate-700 dark:text-slate-200">
              توضیحات و یادداشت‌ها
            </label>
            <UTextarea
              v-model="editGenericNotes"
              size="sm"
              :rows="3"
              class="w-full"
              placeholder="توضیحات اضافی..."
            />
          </div>
        </div>

        <!-- Modal Footer -->
        <div class="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 shrink-0">
          <UButton
            color="gray"
            variant="ghost"
            label="انصراف"
            @click="isEditTranslationsModalOpen = false"
          />
          <UButton
            color="indigo"
            icon="i-heroicons-check"
            label="ذخیره تغییرات در دیتابیس"
            :loading="isSavingTranslations"
            class="font-bold px-5 shadow-sm"
            @click="handleSaveTranslations"
          />
        </div>
      </div>
    </UModal>
  </div>
</template>
