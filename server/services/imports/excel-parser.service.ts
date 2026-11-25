import * as XLSX from 'xlsx'

export interface ParsedSheetSummary {
  sheetName: string
  totalRowsCount: number
  headersList: string[]
  previewRowsList: Record<string, string>[]
}

export interface ParseFileResult {
  sheetNamesList: string[]
  selectedSheet: ParsedSheetSummary
}

export interface PreparedCardItem {
  frontText: string
  backText: string
  notes?: string
  tags?: string
  rowNumber: number
  isValid: boolean
  validationErrorMessage?: string
}

function isBinaryExcelWorkbook(fileBuffer: Buffer): boolean {
  if (fileBuffer.length < 4) return false
  // PK zip header (XLSX)
  if (fileBuffer[0] === 0x50 && fileBuffer[1] === 0x4B) {
    return true
  }
  // OLE2 header (XLS)
  if (fileBuffer[0] === 0xD0 && fileBuffer[1] === 0xCF && fileBuffer[2] === 0x11 && fileBuffer[3] === 0xE0) {
    return true
  }
  return false
}

function decodeTextBuffer(rawBuffer: Buffer): string {
  // Check for UTF-8 Byte Order Mark (BOM)
  if (rawBuffer.length >= 3 && rawBuffer[0] === 0xEF && rawBuffer[1] === 0xBB && rawBuffer[2] === 0xBF) {
    return new TextDecoder('utf-8').decode(rawBuffer.subarray(3))
  }

  // Check for UTF-16 LE BOM
  if (rawBuffer.length >= 2 && rawBuffer[0] === 0xFF && rawBuffer[1] === 0xFE) {
    return new TextDecoder('utf-16le').decode(rawBuffer.subarray(2))
  }

  // Check for UTF-16 BE BOM
  if (rawBuffer.length >= 2 && rawBuffer[0] === 0xFE && rawBuffer[1] === 0xFF) {
    return new TextDecoder('utf-16be').decode(rawBuffer.subarray(2))
  }

  // Attempt strict UTF-8 decoding
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(rawBuffer)
  } catch {
    // If strict UTF-8 fails, this file is typically Windows-1256 (Persian/Arabic Windows Excel export)
    try {
      return new TextDecoder('windows-1256').decode(rawBuffer)
    } catch {
      return new TextDecoder('utf-8', { fatal: false }).decode(rawBuffer)
    }
  }
}

function detectTextDelimiter(decodedContent: string): string {
  const firstLine = decodedContent.split(/\r?\n/)[0] || ''

  const tabCount = (firstLine.match(/\t/g) || []).length
  const semicolonCount = (firstLine.match(/;/g) || []).length
  const commaCount = (firstLine.match(/,/g) || []).length
  const pipeCount = (firstLine.match(/\|/g) || []).length

  if (tabCount > semicolonCount && tabCount > commaCount && tabCount > pipeCount) {
    return '\t'
  }
  if (semicolonCount > commaCount && semicolonCount > tabCount && semicolonCount > pipeCount) {
    return ';'
  }
  if (pipeCount > commaCount && pipeCount > tabCount && pipeCount > semicolonCount) {
    return '|'
  }

  return ','
}

function cleanRowKeys(rawRow: Record<string, unknown>): Record<string, unknown> {
  const normalizedRow: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(rawRow)) {
    const trimmedKey = key.trim()
    normalizedRow[trimmedKey] = value
  }
  return normalizedRow
}

function loadWorkbookFromBuffer(fileBuffer: Buffer): XLSX.WorkBook {
  if (isBinaryExcelWorkbook(fileBuffer)) {
    return XLSX.read(fileBuffer, {
      type: 'buffer',
      cellFormula: false,
      cellHTML: false,
      cellText: true,
      raw: false
    })
  }

  // Plain text formats: CSV, TSV, TXT with smart encoding & delimiter detection
  const decodedContent = decodeTextBuffer(fileBuffer)
  const detectedDelimiter = detectTextDelimiter(decodedContent)

  return XLSX.read(decodedContent, {
    type: 'string',
    FS: detectedDelimiter,
    cellFormula: false,
    cellHTML: false,
    cellText: true,
    raw: false
  })
}

export function parseSpreadsheetBuffer(fileBuffer: Buffer, targetSheetName?: string): ParseFileResult {
  const workbook = loadWorkbookFromBuffer(fileBuffer)
  const sheetNamesList = workbook.SheetNames

  if (!sheetNamesList || sheetNamesList.length === 0) {
    throw new Error('فایل بارگذاری‌شده هیچ صفحه‌ای (Sheet) ندارد.')
  }

  const selectedSheetName = (targetSheetName && sheetNamesList.includes(targetSheetName))
    ? targetSheetName
    : sheetNamesList[0]

  const worksheet = workbook.Sheets[selectedSheetName]
  const rawRowsList = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
    defval: '',
    raw: false,
    blankrows: false
  })

  const headersSet = new Set<string>()

  const normalizedRowsList = rawRowsList.map((row) => {
    const clean = cleanRowKeys(row)
    Object.keys(clean).forEach((k) => {
      if (k) headersSet.add(k)
    })
    return clean
  })

  const headersList: string[] = Array.from(headersSet)

  const previewRowsList: Record<string, string>[] = normalizedRowsList.slice(0, 10).map((rowRecord) => {
    const cleanRecord: Record<string, string> = {}
    for (const [columnKey, rawCellValue] of Object.entries(rowRecord)) {
      cleanRecord[columnKey] = String(rawCellValue ?? '').trim()
    }
    return cleanRecord
  })

  return {
    sheetNamesList,
    selectedSheet: {
      sheetName: selectedSheetName,
      totalRowsCount: normalizedRowsList.length,
      headersList,
      previewRowsList
    }
  }
}

export function extractCardsFromSheet(
  fileBuffer: Buffer,
  sheetName?: string,
  frontColumnName?: string,
  backColumnName?: string,
  notesColumnName?: string,
  tagsColumnName?: string
): PreparedCardItem[] {
  const workbook = loadWorkbookFromBuffer(fileBuffer)
  const sheetNamesList = workbook.SheetNames

  if (!sheetNamesList || sheetNamesList.length === 0) {
    throw new Error('فایل هیچ صفحه‌ای ندارد.')
  }

  const targetSheetName = (sheetName && workbook.Sheets[sheetName])
    ? sheetName
    : sheetNamesList[0]

  const worksheet = workbook.Sheets[targetSheetName]
  if (!worksheet) {
    throw new Error(`صفحه "${targetSheetName}" در فایل پیدا نشد.`)
  }

  const rawRowsList = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
    defval: '',
    raw: false,
    blankrows: false
  })

  const preparedCardsList: PreparedCardItem[] = []

  const targetFrontCol = (frontColumnName || '').trim()
  const targetBackCol = (backColumnName || '').trim()
  const targetNotesCol = (notesColumnName || '').trim()
  const targetTagsCol = (tagsColumnName || '').trim()

  rawRowsList.forEach((rawRow, index) => {
    const rowNumber = index + 2
    const cleanRow = cleanRowKeys(rawRow)

    const rawFront = targetFrontCol ? String(cleanRow[targetFrontCol] ?? '').trim() : ''
    const rawBack = targetBackCol ? String(cleanRow[targetBackCol] ?? '').trim() : ''
    const rawNotes = (targetNotesCol && targetNotesCol !== 'none') ? String(cleanRow[targetNotesCol] ?? '').trim() : undefined
    const rawTags = (targetTagsCol && targetTagsCol !== 'none') ? String(cleanRow[targetTagsCol] ?? '').trim() : undefined

    let isValid = true
    let validationErrorMessage: string | undefined

    if (!rawFront && !rawBack) {
      isValid = false
      validationErrorMessage = 'ردیف کاملاً خالی است.'
    } else if (!rawFront) {
      isValid = false
      validationErrorMessage = 'متن روی کارت (سؤال) خالی است.'
    } else if (!rawBack) {
      isValid = false
      validationErrorMessage = 'متن پشت کارت (پاسخ) خالی است.'
    }

    preparedCardsList.push({
      frontText: rawFront,
      backText: rawBack,
      notes: rawNotes || undefined,
      tags: rawTags || undefined,
      rowNumber,
      isValid,
      validationErrorMessage
    })
  })

  return preparedCardsList
}
