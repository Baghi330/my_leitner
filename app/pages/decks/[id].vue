<script setup lang="ts">
const route = useRoute();
const router = useRouter();
const toast = useToast();
const {
  uepGetDataSearch,
  uepGetDocument,
  uepAddDocument,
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

function mapHitToCard(hit: any) {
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
  const progress = {
    currentBox: Number(src.current_box) || 1,
    nextReviewDate: src.next_review_date || null,
    lastReviewedAt: src.last_reviewed_at || null,
    consecutiveCorrectCount: Number(src.consecutive_correct_count) || 0,
    totalCorrectCount: Number(src.total_correct_count) || 0,
    totalIncorrectCount: Number(src.total_incorrect_count) || 0,
    isLearned: Boolean(src.is_learned),
    isNewCard: src.is_new_card !== undefined ? Boolean(src.is_new_card) : true,
  };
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
    ...progress,
    progress,
  };
}

function buildElpCardPatch(payload: any, existingSource: any = {}) {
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
    : String(payload.tags || "")
        .split(",")
        .map((t: string) => t.trim())
        .filter(Boolean);
  return {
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
  };
}

const currentDeckId = computed(() => route.params.id as string);

const currentPageNumber = ref(1);
const currentPageSize = ref(50);

const pageSizeOptions = [
  { label: "۲۵ کارت در صفحه", value: 25 },
  { label: "۵۰ کارت در صفحه (پیش‌فرض)", value: 50 },
  { label: "۱۰۰ کارت در صفحه", value: 100 },
];

const searchQuery = ref("");
const selectedBoxFilter = ref<string>("all");

const { data: deckData, refresh: refreshDeck } = await useAsyncData(
  () => `elp-deck-${currentDeckId.value}`,
  async () => {
    const res = await uepGetDataSearch({
      index_key: "qucard",
      limit: 1,
      filters: { f_deck: currentDeckId.value },
    });
    const sampleSrc = res?.hits?.hits?.[0]?._source || {};
    return {
      deck: {
        id: currentDeckId.value,
        title: sampleSrc.deck_title || "دسته فلش‌کارت",
        description: "",
        color: currentDeckId.value.startsWith("5187") ? "#059669" : "#0284c7",
      },
    };
  },
);

const {
  data: cardsResponse,
  refresh: refreshCards,
  pending: isLoadingCards,
} = await useAsyncData(
  () => `elp-deck-cards-${currentDeckId.value}`,
  async () => {
    const filters: Record<string, any> = { f_deck: currentDeckId.value };
    if (selectedBoxFilter.value !== "all") filters.f_box = Number(selectedBoxFilter.value);
    const res = await uepGetDataSearch({
      index_key: "qucard",
      textSearch: searchQuery.value.trim(),
      filters,
      sortKey: "freq_desc",
      offset: Math.max(0, (currentPageNumber.value - 1) * currentPageSize.value),
      limit: currentPageSize.value,
    });
    const totalCount = res?.hits?.total?.value || 0;
    return {
      cards: (res?.hits?.hits || []).map(mapHitToCard),
      pagination: {
        currentPage: currentPageNumber.value,
        pageSize: currentPageSize.value,
        totalCount,
        totalPagesCount: Math.max(1, Math.ceil(totalCount / currentPageSize.value)),
      },
    };
  },
  {
    watch: [currentDeckId, currentPageNumber, currentPageSize, selectedBoxFilter, searchQuery],
  },
);

watch([searchQuery, selectedBoxFilter, currentPageSize, currentPageNumber], () => {
  selectedCardsSet.value.clear();
});

// When search or box filter changes, reset to page 1
watch([searchQuery, selectedBoxFilter, currentPageSize], () => {
  currentPageNumber.value = 1;
});

// Scroll smoothly to top of cards list when page changes
watch(currentPageNumber, () => {
  if (typeof window !== "undefined") {
    const cardsContainer = document.getElementById("cards-scroll-container");
    if (cardsContainer) {
      cardsContainer.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }
});

const cardsList = computed(() => cardsResponse.value?.cards || []);
const paginationInfo = computed(
  () =>
    cardsResponse.value?.pagination || {
      currentPage: 1,
      pageSize: 50,
      totalCardsCount: 0,
      totalPagesCount: 1,
    },
);

const isCreateCardModalOpen = ref(false);
const isEditCardModalOpen = ref(false);
const isSubmitting = ref(false);
const shouldKeepFormOpenForContinuousCreation = ref(true);

const BOX_ORDINAL_MAP: Record<number, string> = {
  1: "جعبه اول",
  2: "جعبه دوم",
  3: "جعبه سوم",
  4: "جعبه چهارم",
  5: "جعبه پنجم",
};

const boxFilterOptions = [
  { label: "همه جعبه‌ها", value: "all" },
  { label: "جعبه اول (کارت‌های تازه / خطا رفته)", value: "1" },
  { label: "جعبه دوم (یک پاسخ صحیح)", value: "2" },
  { label: "جعبه سوم (دو پاسخ صحیح)", value: "3" },
  { label: "جعبه چهارم (سه پاسخ صحیح)", value: "4" },
  { label: "جعبه پنجم (یادگرفته‌شده)", value: "5" },
];

// Single & Bulk Box Move State
const selectedCardsSet = ref<Set<string>>(new Set());
const selectedBulkTargetBox = ref(2);
const bulkTargetBoxOptions = [
  { label: "جعبه اول", value: 1 },
  { label: "جعبه دوم", value: 2 },
  { label: "جعبه سوم", value: 3 },
  { label: "جعبه چهارم", value: 4 },
  { label: "جعبه پنجم", value: 5 },
];
const isMovingBulkCards = ref(false);

function toggleCardSelection(cardId: string): void {
  if (selectedCardsSet.value.has(cardId)) {
    selectedCardsSet.value.delete(cardId);
  } else {
    selectedCardsSet.value.add(cardId);
  }
}

const isAllCurrentPageCardsSelected = computed(() => {
  if (cardsList.value.length === 0) return false;
  return cardsList.value.every((card: any) => selectedCardsSet.value.has(card.id));
});

function toggleSelectAllCurrentPage(): void {
  if (isAllCurrentPageCardsSelected.value) {
    for (const card of cardsList.value) {
      selectedCardsSet.value.delete(card.id);
    }
  } else {
    for (const card of cardsList.value) {
      selectedCardsSet.value.add(card.id);
    }
  }
}

function clearAllSelectedCards(): void {
  selectedCardsSet.value.clear();
}

async function moveSingleCardBoxInElp(cardId: string, targetBoxNumber: number): Promise<void> {
  const existingRes = await uepGetDocument(cardId, "qucard");
  const existingSource = existingRes?.source || existingRes?._source || {};
  const boxNum = Math.min(5, Math.max(1, Number(targetBoxNumber) || 1));
  const intervals = [1, 2, 4, 8, 14];
  const daysToAdd = boxNum === 1 ? 0 : intervals[boxNum - 1] || 1;
  await uepUpdateDocument(
    cardId,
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
}

async function handleMoveSingleCard(cardId: string, targetBoxNumber: number): Promise<void> {
  try {
    await moveSingleCardBoxInElp(cardId, targetBoxNumber);

    toast.add({
      title: "انتقال موفق",
      description: `کارت با موفقیت به ${BOX_ORDINAL_MAP[targetBoxNumber]} منتقل شد.`,
      color: "green",
    });

    await refreshCards();
    await refreshDeck();
  } catch (error: any) {
    toast.add({
      title: "خطا در انتقال",
      description: error.data?.statusMessage || "خطا در انتقال کارت به جعبه مورد نظر.",
      color: "red",
    });
  }
}

async function handleBulkMoveCards(): Promise<void> {
  if (selectedCardsSet.value.size === 0) return;

  isMovingBulkCards.value = true;
  try {
    const cardIds = Array.from(selectedCardsSet.value);
    for (const id of cardIds) {
      await moveSingleCardBoxInElp(id, selectedBulkTargetBox.value);
    }

    toast.add({
      title: "انتقال دسته‌جمعی انجام شد",
      description: `${toPersianDigits(cardIds.length)} کارت با موفقیت به ${BOX_ORDINAL_MAP[selectedBulkTargetBox.value]} منتقل شدند.`,
      color: "green",
    });

    clearAllSelectedCards();
    await refreshCards();
    await refreshDeck();
  } catch (error: any) {
    toast.add({
      title: "خطا در انتقال",
      description: error.data?.statusMessage || "خطا در انتقال دسته‌جمعی کارت‌ها.",
      color: "red",
    });
  } finally {
    isMovingBulkCards.value = false;
  }
}

const newCardForm = ref({
  frontText: "",
  backText: "",
  notes: "",
  tags: "",
});

const editingCardId = ref<string | null>(null);
const editCardForm = ref({
  frontText: "",
  backText: "",
  notes: "",
  tags: "",
});

interface EditableDerivativeInDeck {
  arabic: string;
  english: string;
  persian: string;
  count: number;
}

const editCardIsQuranWord = ref(false);
const editCardMainMeaning = ref("");
const editCardDerivativesList = ref<EditableDerivativeInDeck[]>([]);

async function handleCreateCard(): Promise<void> {
  if (
    !newCardForm.value.frontText.trim() ||
    !newCardForm.value.backText.trim()
  ) {
    toast.add({
      title: "خطا",
      description: "لطفاً روی کارت (سؤال) و پشت کارت (پاسخ) را پر کنید.",
      color: "red",
    });
    return;
  }

  isSubmitting.value = true;
  try {
    const newId = crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : String(Date.now());
    const nowIso = new Date().toISOString();
    const fields = buildElpCardPatch({
      frontText: newCardForm.value.frontText,
      backText: newCardForm.value.backText,
      notes: newCardForm.value.notes,
      tags: newCardForm.value.tags,
    });
    await uepAddDocument(
      {
        id: newId,
        deck_id: currentDeckId.value,
        deck_title: deckData.value?.deck?.title || "",
        ...fields,
        current_box: 1,
        next_review_date: nowIso,
        last_reviewed_at: null,
        consecutive_correct_count: 0,
        total_correct_count: 0,
        total_incorrect_count: 0,
        is_learned: false,
        is_new_card: true,
        sort_order: fields.frequency || 0,
        created_at: nowIso,
        updated_at: nowIso,
      },
      "qucard",
      false,
    );

    toast.add({
      title: "ثبت شد",
      description: "کارت با موفقیت وارد جعبه اول شد.",
      color: "green",
    });

    await refreshCards();
    await refreshDeck();

    // Reset fields for rapid entry
    newCardForm.value = {
      frontText: "",
      backText: "",
      notes: "",
      tags: "",
    };

    if (!shouldKeepFormOpenForContinuousCreation.value) {
      isCreateCardModalOpen.value = false;
    }
  } catch (error: any) {
    toast.add({
      title: "خطا",
      description: error.data?.statusMessage || "خطا در ثبت کارت.",
      color: "red",
    });
  } finally {
    isSubmitting.value = false;
  }
}

function openEditCardModal(card: any): void {
  editingCardId.value = card.id;
  editCardForm.value = {
    frontText: card.frontText,
    backText: card.backText,
    notes: card.notes || "",
    tags: card.tags || "",
  };

  editCardIsQuranWord.value = false;
  editCardDerivativesList.value = [];
  editCardMainMeaning.value = (card.backText || "").split("\n")[0].trim();

  if (card.notes) {
    try {
      const parsedNotes = JSON.parse(card.notes);
      if (parsedNotes && typeof parsedNotes === "object" && (parsedNotes.verb || parsedNotes.searchUrl)) {
        editCardIsQuranWord.value = true;
        if (parsedNotes.persianMeaning) {
          editCardMainMeaning.value = parsedNotes.persianMeaning.trim();
        }
        if (Array.isArray(parsedNotes.derivatives)) {
          editCardDerivativesList.value = parsedNotes.derivatives.map((singleItem: any) => ({
            arabic: singleItem.arabic || "",
            english: singleItem.english || "",
            persian: singleItem.persian || "",
            count: Number(singleItem.count) || 0,
          }));
        }
      }
    } catch {
      // not JSON
    }
  }

  isEditCardModalOpen.value = true;
}

async function updateElpCardDocument(cardId: string, payload: any): Promise<void> {
  const existingRes = await uepGetDocument(cardId, "qucard");
  const existingSource = existingRes?.source || existingRes?._source || {};
  await uepUpdateDocument(cardId, buildElpCardPatch(payload, existingSource), "qucard", false);
}

async function handleUpdateCard(): Promise<void> {
  if (!editingCardId.value || !editCardForm.value.frontText.trim()) {
    return;
  }

  let finalBackText = editCardForm.value.backText.trim();
  let finalNotesString = editCardForm.value.notes.trim() || null;

  if (editCardIsQuranWord.value && editCardForm.value.notes) {
    try {
      const parsedNotes = JSON.parse(editCardForm.value.notes);
      parsedNotes.persianMeaning = editCardMainMeaning.value.trim();
      if (Array.isArray(parsedNotes.derivatives)) {
        parsedNotes.derivatives = editCardDerivativesList.value.map((singleDerivative) => ({
          ...singleDerivative,
          arabic: singleDerivative.arabic.trim(),
          persian: singleDerivative.persian.trim(),
        }));
      }
      finalNotesString = JSON.stringify(parsedNotes);

      finalBackText = editCardMainMeaning.value.trim();
      const englishMatch = (editCardForm.value.backText || "").match(/\(معادل انگلیسی:.*?\)/);
      if (englishMatch) {
        finalBackText += `\n${englishMatch[0]}`;
      }
    } catch {
      // if json parse fails, keep existing
    }
  }

  isSubmitting.value = true;
  try {
    await updateElpCardDocument(editingCardId.value, {
      frontText: editCardForm.value.frontText.trim(),
      backText: finalBackText,
      notes: finalNotesString,
      tags: editCardForm.value.tags.trim() || null,
    });

    toast.add({
      title: "موفقیت‌آمیز",
      description: "ترجمه و اطلاعات کارت در دیتابیس بروزرسانی شد.",
      color: "green",
    });
    isEditCardModalOpen.value = false;
    await refreshCards();
  } catch (error: any) {
    toast.add({
      title: "خطا",
      description: error.data?.statusMessage || "خطا در ویرایش کارت.",
      color: "red",
    });
  } finally {
    isSubmitting.value = false;
  }
}

async function handleDeleteCard(cardId: string): Promise<void> {
  if (!confirm("آیا از حذف این کارت اطمینان دارید؟")) {
    return;
  }

  try {
    await uepDeleteDocument(cardId, "qucard", false);
    toast.add({
      title: "حذف شد",
      description: "کارت با موفقیت حذف شد.",
      color: "green",
    });
    await refreshCards();
    await refreshDeck();
  } catch (error: any) {
    toast.add({
      title: "خطا",
      description: error.data?.statusMessage || "خطا در حذف کارت.",
      color: "red",
    });
  }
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

function formatJalaliDate(dateString?: string | null): string {
  if (!dateString) return "بدون موعد";
  const targetDate = new Date(dateString);
  if (Number.isNaN(targetDate.getTime())) return "بدون موعد";
  return new Intl.DateTimeFormat("fa-IR", {
    calendar: "persian",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(targetDate);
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
  if (activeVerseCard.value?.id) {
    queryParams.set("cardId", activeVerseCard.value.id);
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
  } catch {
    // ignore
  }

  activeVerseCard.value = card;
  activeVerseVerbTitle.value = verbTitle;
  activeVerseSearchUrl.value = searchUrl;
  activeVersePersianMeaning.value = persianMeaning;
  activeVerseVerbRoot.value = verbRoot;
  activeVerseFilterDerivative.value = (derivativeArabic || "").trim();

  if (derivativeArabic) {
    const derivatives = getCardDerivatives(card.notes);
    const matched = derivatives.find(
      (d: any) => (d.arabic || "").trim() === derivativeArabic.trim(),
    );
    activeVerseDerivativePersian.value = matched?.persian || "";
  } else {
    activeVerseDerivativePersian.value = "";
  }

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

async function queryVersesFromElp(pageNumber: number) {
  const isDerivativeFilter = Boolean(activeVerseFilterDerivative.value);
  const rawTarget = (activeVerseFilterDerivative.value || activeVerseVerbTitle.value || activeVerseVerbRoot.value || "").trim();
  const fetchLimit = isDerivativeFilter ? 500 : 10;
  const offset = isDerivativeFilter ? 0 : Math.max(0, (pageNumber - 1) * 10);

  // Build normalized set for highlighting and multi-derivative query when showing all verses of a card
  const allDerivatives = !isDerivativeFilter && activeVerseCard.value
    ? getCardDerivatives(activeVerseCard.value.notes).map((d: any) => d.arabic || "").filter(Boolean)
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
    const response: any = await queryVersesFromElp(1);
    versesList.value = response?.verses || [];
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
    const response: any = await queryVersesFromElp(nextPage);
    const newVerses = response?.verses || [];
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
    // If next page fails, keep existing verses and allow user to retry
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

// ==========================================
// FAST INLINE EDITING (MAIN VERB, MEANING, VERSES)
// ==========================================
const editingVerbCardId = ref<string | null>(null);
const quickEditVerbInput = ref("");

const editingMeaningCardId = ref<string | null>(null);
const quickEditMeaningInput = ref("");

const activeVerseCard = ref<any | null>(null);
const activeVerseDerivativePersian = ref("");
const isQuickEditingVerseMeaning = ref(false);
const quickEditVerseMeaningInput = ref("");
const isSavingQuickEdit = ref(false);

watch(isVersesModalOpen, (isOpen) => {
  if (!isOpen) {
    isQuickEditingVerseMeaning.value = false;
    editingVerseIndex.value = null;
  }
});

function startQuickEditingVerb(card: any): void {
  const verbMeta = getQuranVerbMetadata(card.notes);
  quickEditVerbInput.value =
    verbMeta?.verb || (card.frontText || "").split("\n")[0].trim();
  editingVerbCardId.value = card.id;
}

function cancelQuickEditVerb(): void {
  editingVerbCardId.value = null;
}

async function saveQuickEditVerb(card: any): Promise<void> {
  if (!quickEditVerbInput.value.trim()) return;

  isSavingQuickEdit.value = true;
  try {
    const cardId = card.id;
    const newVerb = quickEditVerbInput.value.trim();

    // 1. Update frontText: replace first line
    const frontLines = (card.frontText || "").split("\n");
    frontLines[0] = newVerb;
    const updatedFrontText = frontLines.join("\n");

    // 2. Update notes
    let updatedNotesJsonString = card.notes;
    if (card.notes) {
      try {
        const parsed = JSON.parse(card.notes);
        parsed.verb = newVerb;
        updatedNotesJsonString = JSON.stringify(parsed);
      } catch {}
    }

    await updateElpCardDocument(cardId, {
      frontText: updatedFrontText,
      backText: card.backText,
      notes: updatedNotesJsonString,
      tags: card.tags,
    });

    card.frontText = updatedFrontText;
    card.notes = updatedNotesJsonString;

    toast.add({
      title: "بروزرسانی شد",
      description: `کلمه اصلی به «${newVerb}» تغییر یافت.`,
      color: "green",
    });

    editingVerbCardId.value = null;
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

function startQuickEditingMeaning(card: any): void {
  const verbMeta = getQuranVerbMetadata(card.notes);
  quickEditMeaningInput.value =
    verbMeta?.persianMeaning || (card.backText || "").split("\n")[0].trim();
  editingMeaningCardId.value = card.id;
}

function cancelQuickEditMeaning(): void {
  editingMeaningCardId.value = null;
}

async function saveQuickEditMeaning(card: any): Promise<void> {
  if (!quickEditMeaningInput.value.trim()) return;

  isSavingQuickEdit.value = true;
  try {
    const cardId = card.id;
    const newMeaning = quickEditMeaningInput.value.trim();

    // 1. Update backText
    let updatedBackText = newMeaning;
    const englishMatch = (card.backText || "").match(/\(معادل انگلیسی:.*?\)/);
    if (englishMatch) {
      updatedBackText += `\n${englishMatch[0]}`;
    }

    // 2. Update notes
    let updatedNotesJsonString = card.notes;
    if (card.notes) {
      try {
        const parsed = JSON.parse(card.notes);
        parsed.persianMeaning = newMeaning;
        updatedNotesJsonString = JSON.stringify(parsed);
      } catch {}
    }

    await updateElpCardDocument(cardId, {
      frontText: card.frontText,
      backText: updatedBackText,
      notes: updatedNotesJsonString,
      tags: card.tags,
    });

    card.backText = updatedBackText;
    card.notes = updatedNotesJsonString;

    toast.add({
      title: "بروزرسانی شد",
      description: "معنای محوری در دیتابیس با موفقیت ثبت شد.",
      color: "green",
    });

    editingMeaningCardId.value = null;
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
  if (!activeVerseCard.value || !quickEditVerseMeaningInput.value.trim()) return;

  isSavingQuickEdit.value = true;
  try {
    const cardId = activeVerseCard.value.id;
    const newMeaning = quickEditVerseMeaningInput.value.trim();
    let updatedNotesJsonString = activeVerseCard.value.notes;
    let updatedBackText = activeVerseCard.value.backText;

    if (activeVerseCard.value.notes) {
      try {
        const parsed = JSON.parse(activeVerseCard.value.notes);

        if (activeVerseFilterDerivative.value) {
          // Editing derivative's translation
          if (Array.isArray(parsed.derivatives)) {
            const matched = parsed.derivatives.find(
              (d: any) =>
                (d.arabic || "").trim() ===
                activeVerseFilterDerivative.value.trim(),
            );
            if (matched) {
              matched.persian = newMeaning;
            }
          }
        } else {
          // Editing main verb's Persian meaning
          parsed.persianMeaning = newMeaning;
          updatedBackText = newMeaning;
          const englishMatch = (activeVerseCard.value.backText || "").match(
            /\(معادل انگلیسی:.*?\)/,
          );
          if (englishMatch) {
            updatedBackText += `\n${englishMatch[0]}`;
          }
        }

        updatedNotesJsonString = JSON.stringify(parsed);
      } catch {}
    }

    await updateElpCardDocument(cardId, {
      frontText: activeVerseCard.value.frontText,
      backText: updatedBackText,
      notes: updatedNotesJsonString,
      tags: activeVerseCard.value.tags,
    });

    activeVerseCard.value.backText = updatedBackText;
    activeVerseCard.value.notes = updatedNotesJsonString;

    if (cardsResponse.value?.cards) {
      const foundCard = cardsResponse.value.cards.find(
        (c: any) => c.id === cardId,
      );
      if (foundCard) {
        foundCard.backText = updatedBackText;
        foundCard.notes = updatedNotesJsonString;
      }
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

async function saveEditingVerseItemMeaning(
  index: number,
  verseItem: any,
): Promise<void> {
  if (!activeVerseCard.value || !editingVerseItemInput.value.trim()) return;

  const newMeaning = editingVerseItemInput.value.trim();
  isSavingQuickEdit.value = true;
  try {
    const cardId = activeVerseCard.value.id;
    let updatedNotesJsonString = activeVerseCard.value.notes;
    let updatedBackText = activeVerseCard.value.backText;

    if (activeVerseCard.value.notes) {
      try {
        const parsed = JSON.parse(activeVerseCard.value.notes);

        if (activeVerseFilterDerivative.value) {
          // Editing derivative's translation
          if (Array.isArray(parsed.derivatives)) {
            const matched = parsed.derivatives.find(
              (d: any) =>
                (d.arabic || "").trim() ===
                activeVerseFilterDerivative.value.trim(),
            );
            if (matched) {
              matched.persian = newMeaning;
            }
          }
        } else {
          // Editing main verb's Persian meaning
          parsed.persianMeaning = newMeaning;
          updatedBackText = newMeaning;
          const englishMatch = (activeVerseCard.value.backText || "").match(
            /\(معادل انگلیسی:.*?\)/,
          );
          if (englishMatch) {
            updatedBackText += `\n${englishMatch[0]}`;
          }
        }

        updatedNotesJsonString = JSON.stringify(parsed);
      } catch {}
    }

    await updateElpCardDocument(cardId, {
      frontText: activeVerseCard.value.frontText,
      backText: updatedBackText,
      notes: updatedNotesJsonString,
      tags: activeVerseCard.value.tags,
    });

    activeVerseCard.value.backText = updatedBackText;
    activeVerseCard.value.notes = updatedNotesJsonString;

    if (cardsResponse.value?.cards) {
      const foundCard = cardsResponse.value.cards.find(
        (c: any) => c.id === cardId,
      );
      if (foundCard) {
        foundCard.backText = updatedBackText;
        foundCard.notes = updatedNotesJsonString;
      }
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
</script>

<template>
  <div class="flex-1 flex flex-col min-h-0 max-w-6xl w-full mx-auto">
    <!-- Fixed Top Header Section -->
    <div
      class="shrink-0 space-y-3 pb-3 border-b border-slate-200/80 dark:border-slate-800/80"
    >
      <!-- Top Bar & Breadcrumb -->
      <div
        class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <UButton
            to="/decks"
            icon="i-heroicons-arrow-right"
            color="gray"
            variant="ghost"
            size="xs"
          />
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span
                class="w-3 h-3 rounded-full shrink-0"
                :style="{ backgroundColor: deckData?.deck?.color }"
              />
              <h2 class="text-base sm:text-xl font-bold truncate">
                {{ deckData?.deck?.title || "در حال بارگذاری..." }}
              </h2>
            </div>
            <p class="text-[11px] text-slate-500 truncate">
              {{ deckData?.deck?.description || "مدیریت و مرور کارت‌ها" }}
            </p>
          </div>
        </div>

        <div
          class="flex items-center gap-1.5 w-full sm:w-auto justify-end overflow-x-auto pb-0.5 sm:pb-0 shrink-0"
        >
          <UButton
            :to="`/import?deckId=${currentDeckId}`"
            color="indigo"
            variant="outline"
            icon="i-heroicons-arrow-up-tray"
            size="xs"
            label="ورود فایل"
          />
          <UButton
            color="indigo"
            icon="i-heroicons-plus"
            size="xs"
            label="افزودن کارت"
            @click="isCreateCardModalOpen = true"
          />
          <UButton
            :to="`/study/${currentDeckId}`"
            color="emerald"
            icon="i-heroicons-play"
            size="xs"
            label="مطالعه دسته"
            :disabled="paginationInfo.totalCardsCount === 0"
          />
        </div>
      </div>

      <!-- Filters & Search & Summary -->
      <div
        class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2 sm:p-2.5 flex flex-col sm:flex-row gap-2 items-center justify-between shadow-2xs"
      >
        <div class="w-full sm:w-72">
          <UInput
            v-model="searchQuery"
            icon="i-heroicons-magnifying-glass"
            placeholder="جستجو دقیق در رویه یا پشت کارت..."
            size="xs"
            class="w-full"
            :ui="{ icon: { trailing: { pointer: '' } } }"
          >
            <template #trailing>
              <UButton
                v-show="searchQuery !== ''"
                color="gray"
                variant="link"
                icon="i-heroicons-x-mark"
                :padded="false"
                @click="searchQuery = ''"
              />
            </template>
          </UInput>
        </div>

        <div
          class="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end text-xs"
        >
          <div class="flex items-center gap-1">
            <span class="text-[11px] text-slate-500 shrink-0">جعبه:</span>
            <USelect
              v-model="selectedBoxFilter"
              :options="boxFilterOptions"
              option-attribute="label"
              value-attribute="value"
              size="2xs"
              class="w-36 sm:w-44"
            />
          </div>

          <div class="flex items-center gap-1">
            <span class="text-[11px] text-slate-500 shrink-0">نمایش:</span>
            <USelect
              v-model="currentPageSize"
              :options="pageSizeOptions"
              option-attribute="label"
              value-attribute="value"
              size="2xs"
              class="w-24 sm:w-28"
            />
          </div>

          <div class="flex items-center">
            <UButton
              size="2xs"
              :color="isAllCurrentPageCardsSelected ? 'indigo' : 'gray'"
              :variant="isAllCurrentPageCardsSelected ? 'solid' : 'soft'"
              :icon="isAllCurrentPageCardsSelected ? 'i-heroicons-check-circle' : 'i-heroicons-squares-plus'"
              :label="isAllCurrentPageCardsSelected ? 'لغو انتخاب' : 'انتخاب همه'"
              class="font-medium whitespace-nowrap"
              @click="toggleSelectAllCurrentPage"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- Cards List (Middle Scrollable Area) -->
    <div
      v-if="cardsList.length > 0"
      id="cards-scroll-container"
      class="flex-1 min-h-0 overflow-y-auto py-3 space-y-4 pr-1 pl-1"
    >
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <div
          v-for="card in cardsList"
          :key="card.id"
          class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs hover:border-indigo-300 transition-all flex flex-col justify-between"
        >
          <div class="space-y-3">
            <!-- Box Indicator & Actions -->
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2 flex-wrap">
                <UCheckbox
                  :model-value="selectedCardsSet.has(card.id)"
                  @update:model-value="toggleCardSelection(card.id)"
                />

                <span
                  class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                  :class="[
                    card.currentBox === 1
                      ? 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                      : card.currentBox === 2
                        ? 'bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300'
                        : card.currentBox === 3
                          ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                          : card.currentBox === 4
                            ? 'bg-pink-100 text-pink-700 dark:bg-pink-950 dark:text-pink-300'
                            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
                  ]"
                >
                  {{ BOX_ORDINAL_MAP[card.currentBox] || ('جعبه ' + card.currentBox) }}
                  {{ card.isLearned ? " (یادگرفته‌شده)" : "" }}
                </span>

                <span
                  v-if="searchQuery && card.isFrontMatch"
                  class="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-200 dark:border-amber-900/40"
                >
                  یافت در رویه
                </span>

                <span
                  v-if="searchQuery && card.isBackMatch"
                  class="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900/40"
                >
                  یافت در پاسخ
                </span>
              </div>

              <div class="flex items-center gap-1">
                <!-- Move Card to Another Box -->
                <UDropdown
                  :items="[
                    [
                      { label: 'انتقال به جعبه اول', icon: 'i-heroicons-arrow-right-circle', disabled: card.currentBox === 1, click: () => handleMoveSingleCard(card.id, 1) },
                      { label: 'انتقال به جعبه دوم', icon: 'i-heroicons-arrow-right-circle', disabled: card.currentBox === 2, click: () => handleMoveSingleCard(card.id, 2) },
                      { label: 'انتقال به جعبه سوم', icon: 'i-heroicons-arrow-right-circle', disabled: card.currentBox === 3, click: () => handleMoveSingleCard(card.id, 3) },
                      { label: 'انتقال به جعبه چهارم', icon: 'i-heroicons-arrow-right-circle', disabled: card.currentBox === 4, click: () => handleMoveSingleCard(card.id, 4) },
                      { label: 'انتقال به جعبه پنجم', icon: 'i-heroicons-arrow-right-circle', disabled: card.currentBox === 5, click: () => handleMoveSingleCard(card.id, 5) },
                    ]
                  ]"
                  :popper="{ placement: 'bottom-end' }"
                >
                  <UButton
                    icon="i-heroicons-arrow-path-rounded-square"
                    color="gray"
                    variant="ghost"
                    size="2xs"
                    title="انتقال به جعبه دیگر"
                  />
                </UDropdown>

                <UButton
                  icon="i-heroicons-pencil-square"
                  color="gray"
                  variant="ghost"
                  size="2xs"
                  title="ویرایش کارت"
                  @click="openEditCardModal(card)"
                />
                <UButton
                  icon="i-heroicons-trash"
                  color="red"
                  variant="ghost"
                  size="2xs"
                  title="حذف کارت"
                  @click="handleDeleteCard(card.id)"
                />
              </div>
            </div>

            <!-- Quran Verb Card Structured Display -->
            <template v-if="getQuranVerbMetadata(card.notes)">
              <div
                class="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl space-y-2 border border-slate-200/70 dark:border-slate-700/60"
              >
                <div class="flex items-center justify-between gap-2">
                  <template v-if="editingVerbCardId !== card.id">
                    <div class="flex items-center gap-1.5">
                      <span
                        class="font-arabic text-2xl font-extrabold text-slate-900 dark:text-white leading-none"
                      >
                        {{ getQuranVerbMetadata(card.notes)!.verb }}
                      </span>
                      <button
                        type="button"
                        class="text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="ویرایش سریع کلمه اصلی"
                        @click.stop="startQuickEditingVerb(card)"
                      >
                        <UIcon name="i-heroicons-pencil-square" class="w-4 h-4" />
                      </button>
                    </div>
                  </template>
                  <div v-else class="flex items-center gap-1.5" @click.stop @keydown.stop>
                    <UInput
                      v-model="quickEditVerbInput"
                      size="xs"
                      class="w-36 font-arabic text-base font-bold"
                      placeholder="کلمه عربی..."
                      @keyup.enter="saveQuickEditVerb(card)"
                      @keyup.esc="cancelQuickEditVerb"
                    />
                    <UButton
                      size="2xs"
                      color="green"
                      icon="i-heroicons-check"
                      :loading="isSavingQuickEdit"
                      title="ذخیره کلمه"
                      @click.stop="saveQuickEditVerb(card)"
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

                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span
                      class="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold border border-indigo-200/70 dark:border-indigo-800/50"
                    >
                      ریشه:
                      <strong class="font-arabic text-xs">{{
                        getQuranVerbMetadata(card.notes)!.root
                      }}</strong>
                    </span>
                    <span
                      class="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold border border-emerald-200/70 dark:border-emerald-800/50"
                    >
                      تکرار:
                      {{
                        toPersianDigits(
                          getQuranVerbMetadata(card.notes)!.frequency,
                        )
                      }}
                      بار
                    </span>
                  </div>
                </div>

                <!-- Paradigms Row (if available) -->
                <div
                  v-if="getQuranVerbMetadata(card.notes)!.verbParadigms && getQuranVerbMetadata(card.notes)!.verbParadigms.length > 0"
                  class="pt-1.5 border-t border-slate-200/60 dark:border-slate-700/60 flex flex-col gap-1.5"
                >
                  <div
                    v-for="(p, pIdx) in getQuranVerbMetadata(card.notes)!.verbParadigms"
                    :key="pIdx"
                    class="bg-white/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/60 rounded-lg px-2.5 py-1.5 flex items-center justify-between text-xs"
                  >
                    <div class="flex items-center gap-1.5">
                      <span class="text-[10px] text-slate-400 font-bold">ماضی:</span>
                      <strong class="font-arabic font-bold text-sm text-rose-600 dark:text-rose-400">{{ p.mazi || '—' }}</strong>
                    </div>
                    <div class="flex items-center gap-1.5">
                      <span class="text-[10px] text-slate-400 font-bold">مضارع:</span>
                      <strong class="font-arabic font-bold text-sm text-sky-600 dark:text-sky-400">{{ p.mozare || '—' }}</strong>
                    </div>
                    <div class="flex items-center gap-1.5">
                      <span class="text-[10px] text-slate-400 font-bold">مصدر:</span>
                      <strong class="font-arabic font-bold text-sm text-amber-600 dark:text-amber-400">{{ p.masdar || '—' }}</strong>
                    </div>
                  </div>
                </div>

                <div
                  class="pt-2 border-t border-slate-200/70 dark:border-slate-700/60 flex flex-col gap-1.5"
                >
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="text-xs font-semibold text-slate-500 dark:text-slate-400">معنای محوری:</span>
                    <template v-if="editingMeaningCardId !== card.id">
                      <span
                        class="text-sm font-bold text-indigo-700 dark:text-indigo-300"
                      >
                        {{
                          getQuranVerbMetadata(card.notes)!.persianMeaning ||
                          (card.backText || "").split("\n")[0]
                        }}
                      </span>
                      <button
                        type="button"
                        class="text-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors mr-1 p-0.5 rounded hover:bg-indigo-50 dark:hover:bg-indigo-950/60"
                        title="ویرایش سریع معنای محوری"
                        @click.stop="startQuickEditingMeaning(card)"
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
                        @keyup.enter="saveQuickEditMeaning(card)"
                        @keyup.esc="cancelQuickEditMeaning"
                      />
                      <UButton
                        size="2xs"
                        color="green"
                        icon="i-heroicons-check"
                        :loading="isSavingQuickEdit"
                        title="ذخیره معنای محوری"
                        @click.stop="saveQuickEditMeaning(card)"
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
                    v-if="getQuranVerbMetadata(card.notes)!.english"
                    class="text-[11px] text-slate-500 dark:text-slate-400 font-sans dir-ltr text-right"
                  >
                    معادل انگلیسی:
                    <span
                      class="font-semibold text-slate-700 dark:text-slate-300"
                      >{{ getQuranVerbMetadata(card.notes)!.english }}</span
                    >
                  </div>
                </div>
              </div>

              <div>
                <UButton
                  color="amber"
                  variant="soft"
                  size="xs"
                  icon="i-heroicons-book-open"
                  label="آیات مرتبط"
                  block
                  class="font-semibold shadow-sm justify-center"
                  @click="openVersesModal(card)"
                />
              </div>

              <!-- Aligned Clickable Derivatives Table -->
              <div
                v-if="getCardDerivatives(card.notes).length > 0"
                class="bg-white dark:bg-slate-900 border border-amber-200/70 dark:border-amber-800/40 rounded-xl overflow-hidden flex flex-col"
              >
                <div
                  class="px-2.5 py-1.5 bg-amber-50/80 dark:bg-amber-950/30 border-b border-amber-200/60 dark:border-amber-800/40 flex items-center justify-between text-[11px] font-bold text-amber-900 dark:text-amber-300"
                >
                  <span class="flex items-center gap-1">
                    <UIcon
                      name="i-heroicons-table-cells"
                      class="w-3.5 h-3.5 text-amber-600"
                    />
                    مشتقات این ریشه (کلیک = آیات همان مشتق)
                  </span>
                  <div class="flex items-center gap-2">
                    <UButton
                      size="2xs"
                      color="amber"
                      variant="soft"
                      icon="i-heroicons-pencil-square"
                      label="ویرایش مشتقات"
                      class="text-[10px] font-bold"
                      @click.stop="openEditCardModal(card)"
                    />
                    <span
                      >{{
                        toPersianDigits(getCardDerivatives(card.notes).length)
                      }}
                      مورد</span
                    >
                  </div>
                </div>
                <div class="max-h-56 overflow-auto">
                  <table class="w-full min-w-[460px] text-right border-collapse table-fixed">
                    <thead
                      class="sticky top-0 z-10 bg-amber-100/95 dark:bg-slate-800 border-b border-amber-200 dark:border-slate-700 text-[10px] font-bold text-amber-950 dark:text-amber-200"
                    >
                      <tr class="divide-x divide-x-reverse divide-amber-200/70 dark:divide-slate-700">
                        <th class="py-2 px-2.5 text-right w-12 whitespace-nowrap">
                          شماره
                        </th>
                        <th class="py-2 px-2.5 text-right w-[22%] whitespace-nowrap">
                          مشتق شده
                        </th>
                        <th class="py-2 px-2.5 text-right w-[30%]">
                          ترجمه
                        </th>
                        <th class="py-2 px-2.5 text-right w-[18%] whitespace-nowrap">
                          تکرار در قرآن
                        </th>
                        <th class="py-2 px-2.5 text-right w-[22%]">
                          معادل انگلیسی
                        </th>
                      </tr>
                    </thead>
                    <tbody
                      class="divide-y divide-amber-100/80 dark:divide-slate-800"
                    >
                      <tr
                        v-for="(derivative, index) in getCardDerivatives(
                          card.notes,
                        )"
                        :key="index"
                        class="cursor-pointer odd:bg-white even:bg-amber-50/25 dark:odd:bg-slate-900 dark:even:bg-slate-800/30 hover:bg-amber-50/90 dark:hover:bg-amber-950/30 transition-colors divide-x divide-x-reverse divide-amber-100/60 dark:divide-slate-800/70"
                        title="برای مشاهده آیات مربوط به این مشتق کلیک کنید"
                        @click="openVersesModal(card, derivative.arabic)"
                      >
                        <td
                          class="py-2 px-2.5 text-right align-middle whitespace-nowrap"
                        >
                          <span
                            class="inline-flex w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 font-bold text-[10px] items-center justify-center"
                          >
                            {{ toPersianDigits(index + 1) }}
                          </span>
                        </td>
                        <td
                          class="py-2 px-2.5 text-right align-middle whitespace-nowrap"
                        >
                          <span
                            class="font-arabic font-bold text-base text-red-600 dark:text-rose-400 leading-none py-0.5"
                          >
                            {{ derivative.arabic }}
                          </span>
                        </td>
                        <td
                          class="py-2 px-2.5 text-right align-middle text-[11px] font-medium text-slate-800 dark:text-slate-100"
                        >
                          {{ derivative.persian }}
                        </td>
                        <td
                          class="py-2 px-2.5 text-right align-middle whitespace-nowrap"
                        >
                          <span
                            class="inline-flex items-center px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-bold text-[10px] border border-emerald-200/70 dark:border-emerald-800/50"
                          >
                            {{
                              derivative.count
                                ? `${toPersianDigits(derivative.count)} بار`
                                : "-"
                            }}
                          </span>
                        </td>
                        <td
                          class="py-2 px-2.5 text-right align-middle text-[10px] text-slate-500 dark:text-slate-400 font-sans"
                        >
                          <span class="inline-block dir-ltr break-words">{{
                            derivative.english || "-"
                          }}</span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </template>

            <!-- Standard Non-Quran Card Display -->
            <template v-else>
              <!-- Front Text -->
              <div class="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl">
                <span class="text-[10px] text-slate-400 block mb-1"
                  >رویه کارت (سؤال):</span
                >
                <div
                  class="text-sm font-semibold text-slate-900 dark:text-white leading-relaxed whitespace-pre-wrap arabic-text"
                >
                  {{ card.frontText }}
                </div>
              </div>

              <!-- Back Text -->
              <div
                class="p-3 bg-indigo-50/50 dark:bg-indigo-950/20 rounded-xl border border-indigo-100/50 dark:border-indigo-900/30"
              >
                <span class="text-[10px] text-indigo-400 block mb-1"
                  >پشت کارت (پاسخ):</span
                >
                <div
                  class="text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap"
                >
                  {{ card.backText }}
                </div>
              </div>

              <!-- Extra Notes if any non-empty -->
              <div
                v-if="formatCardNotes(card.notes)"
                class="text-xs text-slate-500 bg-slate-100/60 dark:bg-slate-800/20 p-2 rounded-lg"
              >
                <span class="font-medium">توضیحات:</span>
                {{ formatCardNotes(card.notes) }}
              </div>
            </template>
          </div>

          <!-- History footer -->
          <div
            class="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400 gap-2 flex-wrap"
          >
            <div class="flex items-center gap-3">
              <span class="text-emerald-600 font-medium"
                >درست: {{ toPersianDigits(card.totalCorrectCount) }}</span
              >
              <span class="text-rose-500 font-medium"
                >اشتباه: {{ toPersianDigits(card.totalIncorrectCount) }}</span
              >
            </div>
            <div class="flex items-center gap-2">
              <span
                v-if="!card.isNewCard && card.nextReviewDate"
                class="text-indigo-600 dark:text-indigo-400 font-medium"
              >
                موعد بعدی: {{ formatJalaliDate(card.nextReviewDate) }}
              </span>
              <span>{{ card.isNewCard ? "کارت جدید" : "در چرخه مرور" }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Empty State -->
    <div
      v-else
      class="flex-1 flex flex-col items-center justify-center py-12 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl my-auto"
    >
      <UIcon
        :name="
          searchQuery
            ? 'i-heroicons-magnifying-glass'
            : 'i-heroicons-document-text'
        "
        class="w-12 h-12 text-slate-300 dark:text-slate-600 mb-3"
      />
      <h3 class="font-bold text-base text-slate-800 dark:text-slate-200">
        {{
          searchQuery
            ? `کارتی با عبارت «${searchQuery}» یافت نشد`
            : "کارتی در این بخش وجود ندارد"
        }}
      </h3>
      <p class="text-xs text-slate-400 mt-1 mb-4 max-w-md">
        {{
          searchQuery
            ? "جستجو به صورت دقیق و بدون نیاز به اعراب در هر دو رویه و پشت کارت‌ها، ریشه‌ها و معانی بررسی شد."
            : "می‌توانید به راحتی کارت اضافه کنید یا فایل اکسل بارگذاری نمایید."
        }}
      </p>
      <div class="flex items-center justify-center gap-2">
        <UButton
          v-if="searchQuery"
          color="gray"
          size="xs"
          variant="soft"
          icon="i-heroicons-x-mark"
          label="پاک کردن جستجو"
          @click="searchQuery = ''"
        />
        <template v-else>
          <UButton
            color="indigo"
            size="xs"
            icon="i-heroicons-plus"
            label="ساخت کارت دستی"
            @click="isCreateCardModalOpen = true"
          />
          <UButton
            :to="`/import?deckId=${currentDeckId}`"
            size="xs"
            color="gray"
            variant="soft"
            icon="i-heroicons-arrow-up-tray"
            label="ورود فایل به این دسته"
          />
        </template>
      </div>
    </div>

    <!-- Fixed Bottom Pagination Bar -->
    <div
      v-if="paginationInfo.totalPagesCount > 1"
      class="shrink-0 pt-2.5 pb-0.5 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-2"
    >
      <div
        class="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium"
      >
        نمایش
        <strong>{{ (currentPageNumber - 1) * currentPageSize + 1 }}</strong> تا
        <strong>{{
          Math.min(
            currentPageNumber * currentPageSize,
            paginationInfo.totalCardsCount,
          )
        }}</strong>
        از <strong>{{ paginationInfo.totalCardsCount }}</strong> فلش‌کارت
        <span class="text-slate-400 mx-1">|</span>
        <span
          >صفحه {{ currentPageNumber }} از
          {{ paginationInfo.totalPagesCount }}</span
        >
      </div>

      <UPagination
        v-model="currentPageNumber"
        :page-count="currentPageSize"
        :total="paginationInfo.totalCardsCount"
        :max="5"
        size="sm"
      />
    </div>

    <!-- Create Card Modal -->
    <UModal v-model="isCreateCardModalOpen">
      <div class="p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="font-bold text-base text-slate-900 dark:text-white">
            ایجاد فلش‌کارت جدید
          </h3>
          <span class="text-xs text-slate-400">ورود مستقیم به جعبه اول</span>
        </div>

        <div class="space-y-1">
          <label
            class="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >متن روی کارت (سؤال / لغت) *</label
          >
          <UTextarea
            v-model="newCardForm.frontText"
            placeholder="مثال: عَلِمَ یا Meaning of Spaced Repetition"
            class="w-full"
            :rows="2"
          />
        </div>

        <div class="space-y-1">
          <label
            class="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >متن پشت کارت (پاسخ / ترجمه) *</label
          >
          <UTextarea
            v-model="newCardForm.backText"
            placeholder="پاسخ، معانی، مشتقات و جزئیات..."
            class="w-full"
            :rows="3"
          />
        </div>

        <div class="space-y-1">
          <label
            class="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >توضیحات تکمیلی یا مثال (اختیاری)</label
          >
          <UInput
            v-model="newCardForm.notes"
            placeholder="نکات یا مثال کاربردی..."
            class="w-full"
          />
        </div>

        <div class="flex items-center justify-between pt-2">
          <UCheckbox
            v-model="shouldKeepFormOpenForContinuousCreation"
            label="فرم برای ساخت سریع کارت‌های بعدی باز بماند"
          />
        </div>

        <div class="flex items-center justify-end gap-2 pt-4">
          <UButton
            color="gray"
            variant="ghost"
            label="بستن"
            @click="isCreateCardModalOpen = false"
          />
          <UButton
            color="indigo"
            label="ذخیره و ورود به جعبه اول"
            :loading="isSubmitting"
            @click="handleCreateCard"
          />
        </div>
      </div>
    </UModal>

    <!-- Edit Card Modal -->
    <UModal v-model="isEditCardModalOpen" :ui="{ width: 'sm:max-w-2xl' }">
      <div class="p-6 space-y-4 max-h-[85vh] flex flex-col">
        <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 shrink-0">
          <div>
            <h3 class="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <UIcon name="i-heroicons-pencil-square" class="w-5 h-5 text-indigo-600" />
              <span>ویرایش فلش‌کارت و ترجمه‌ها در دیتابیس</span>
            </h3>
            <p class="text-xs text-slate-400 mt-0.5">
              ترجمه کلمه و مشتقات مستقیماً در دیتابیس ذخیره خواهد شد.
            </p>
          </div>
          <UButton
            color="gray"
            variant="ghost"
            icon="i-heroicons-x-mark"
            size="xs"
            @click="isEditCardModalOpen = false"
          />
        </div>

        <div class="space-y-4 overflow-y-auto pr-1 flex-1 min-h-0">
          <div class="space-y-1">
            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">
              متن روی کارت (کلمه عربی) *
            </label>
            <UTextarea
              v-model="editCardForm.frontText"
              class="w-full font-arabic text-lg"
              :rows="2"
            />
          </div>

          <!-- Quran Word Fields (Main Meaning + Derivatives) -->
          <template v-if="editCardIsQuranWord">
            <div class="space-y-1.5">
              <label class="block text-xs font-bold text-slate-700 dark:text-slate-200">
                معنای اصلی کلمه (معنای محوری پشت کارت) *
              </label>
              <UInput
                v-model="editCardMainMeaning"
                size="md"
                class="w-full"
                placeholder="معنای اصلی کلمه را وارد کنید..."
              />
            </div>

            <!-- Derivatives List -->
            <div v-if="editCardDerivativesList.length > 0" class="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div class="flex items-center justify-between">
                <label class="block text-xs font-bold text-amber-800 dark:text-amber-300">
                  ترجمه مشتقات این کلمه در قرآن ({{ toPersianDigits(editCardDerivativesList.length) }} مشتق):
                </label>
                <span class="text-[11px] text-slate-400">
                  ترجمه هر مشتق را مستقلاً اصلاح کنید
                </span>
              </div>

              <div class="space-y-2.5 max-h-64 overflow-y-auto pl-1">
                <div
                  v-for="(derivativeItem, dIndex) in editCardDerivativesList"
                  :key="`deck_deriv_${dIndex}`"
                  class="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3 space-y-2"
                >
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2">
                      <span class="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center justify-center">
                        {{ toPersianDigits(dIndex + 1) }}
                      </span>
                      <span v-if="derivativeItem.count" class="text-[11px] text-slate-400">
                        ({{ toPersianDigits(derivativeItem.count) }} بار تکرار)
                      </span>
                    </div>

                    <span v-if="derivativeItem.english" class="text-[11px] text-slate-400 font-sans dir-ltr">
                      {{ derivativeItem.english }}
                    </span>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div class="flex items-center gap-2">
                      <span class="text-xs text-slate-500 shrink-0">کلمه مشتق:</span>
                      <UInput
                        v-model="derivativeItem.arabic"
                        size="sm"
                        class="flex-1 font-arabic font-bold text-base text-rose-600 dark:text-rose-400"
                        placeholder="متن عربی مشتق..."
                      />
                    </div>
                    <div class="flex items-center gap-2">
                      <span class="text-xs text-slate-500 shrink-0">ترجمه فارسی:</span>
                      <UInput
                        v-model="derivativeItem.persian"
                        size="sm"
                        class="flex-1"
                        placeholder="ترجمه این مشتق..."
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </template>

          <!-- Generic Card Fields -->
          <template v-else>
            <div class="space-y-1">
              <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">
                متن پشت کارت *
              </label>
              <UTextarea v-model="editCardForm.backText" class="w-full" :rows="3" />
            </div>

            <div class="space-y-1">
              <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">
                توضیحات
              </label>
              <UInput v-model="editCardForm.notes" class="w-full" />
            </div>
          </template>

          <div class="space-y-1 pt-1">
            <label class="block text-xs font-medium text-slate-700 dark:text-slate-300">
              برچسب‌ها (با کاما جدا کنید)
            </label>
            <UInput v-model="editCardForm.tags" class="w-full" placeholder="مثال: افعال سه حرفی, مهم" />
          </div>
        </div>

        <div class="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 shrink-0">
          <UButton
            color="gray"
            variant="ghost"
            label="انصراف"
            @click="isEditCardModalOpen = false"
          />
          <UButton
            color="indigo"
            icon="i-heroicons-check"
            label="بروزرسانی در دیتابیس"
            :loading="isSubmitting"
            class="font-bold px-5 shadow-sm"
            @click="handleUpdateCard"
          />
        </div>
      </div>
    </UModal>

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
                    v-if="verseItem.englishMeaning"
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

    <!-- Floating Bulk Action Bar -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="transform translate-y-8 opacity-0"
      enter-to-class="transform translate-y-0 opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="transform translate-y-0 opacity-100"
      leave-to-class="transform translate-y-8 opacity-0"
    >
      <div
        v-if="selectedCardsSet.size > 0"
        class="fixed bottom-6 left-4 right-4 sm:left-auto sm:right-1/2 sm:translate-x-1/2 z-40 bg-slate-900/95 text-white dark:bg-slate-800/95 dark:text-slate-100 rounded-2xl shadow-2xl border border-slate-700/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3 max-w-xl w-full backdrop-blur-md"
      >
        <div class="flex items-center gap-2">
          <span
            class="inline-flex items-center justify-center w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-bold"
          >
            {{ toPersianDigits(selectedCardsSet.size) }}
          </span>
          <span class="text-xs font-semibold">کارت انتخاب‌شده</span>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-xs text-slate-300">انتقال دسته‌جمعی به:</span>
          <USelectMenu
            v-model="selectedBulkTargetBox"
            :options="bulkTargetBoxOptions"
            value-attribute="value"
            option-attribute="label"
            size="xs"
            class="w-32"
          />
          <UButton
            size="xs"
            color="indigo"
            icon="i-heroicons-arrow-path-rounded-square"
            :loading="isMovingBulkCards"
            label="انتقال"
            @click="handleBulkMoveCards"
          />
          <UButton
            size="xs"
            color="gray"
            variant="ghost"
            icon="i-heroicons-x-mark"
            label="انصراف"
            @click="clearAllSelectedCards"
          />
        </div>
      </div>
    </Transition>
  </div>
</template>
