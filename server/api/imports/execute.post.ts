import { z } from 'zod'
import { prisma } from '../../utils/prisma'
import { requireAuthenticatedUser } from '../../utils/auth'
import { extractCardsFromSheet } from '../../services/imports/excel-parser.service'

const executeJsonSchema = z.object({
  deckId: z.string().min(1, 'شناسه دسته الزامی است'),
  fileName: z.string().default('excel_import'),
  cards: z.array(
    z.object({
      frontText: z.string(),
      backText: z.string(),
      notes: z.string().optional(),
      tags: z.string().optional()
    })
  ).min(1, 'حداقل یک کارت برای واردسازی الزامی است'),
  skipDuplicates: z.boolean().default(true)
})

export default defineEventHandler(async (event) => {
  const currentUser = await requireAuthenticatedUser(event)
  const contentType = getHeader(event, 'content-type') || ''

  let deckId = ''
  let fileName = 'excel_import'
  let skipDuplicates = true
  let cardsToProcess: Array<{ frontText: string; backText: string; notes?: string; tags?: string }> = []

  // Case 1: Direct File upload via Multipart FormData (Robust, Server-side parsing)
  if (contentType.includes('multipart/form-data')) {
    const multipartFormData = await readMultipartFormData(event)
    if (!multipartFormData || multipartFormData.length === 0) {
      throw createError({ statusCode: 400, statusMessage: 'اطلاعات ارسالی خالی است.' })
    }

    const fileField = multipartFormData.find(item => item.name === 'file' && item.filename)
    if (!fileField || !fileField.data) {
      throw createError({ statusCode: 400, statusMessage: 'فایل اکسل ارسالی یافت نشد.' })
    }

    fileName = fileField.filename || 'uploaded_excel'
    deckId = multipartFormData.find(item => item.name === 'deckId')?.data?.toString('utf-8')?.trim() || ''
    const sheetName = multipartFormData.find(item => item.name === 'sheetName')?.data?.toString('utf-8')?.trim() || ''
    const frontColumn = multipartFormData.find(item => item.name === 'frontColumn')?.data?.toString('utf-8')?.trim() || ''
    const backColumn = multipartFormData.find(item => item.name === 'backColumn')?.data?.toString('utf-8')?.trim() || ''
    const notesColumn = multipartFormData.find(item => item.name === 'notesColumn')?.data?.toString('utf-8')?.trim() || ''
    const skipDupStr = multipartFormData.find(item => item.name === 'skipDuplicates')?.data?.toString('utf-8')?.trim()
    skipDuplicates = skipDupStr !== 'false'

    if (!deckId) {
      throw createError({ statusCode: 400, statusMessage: 'انتخاب دسته مقصد الزامی است.' })
    }
    if (!frontColumn || !backColumn) {
      throw createError({ statusCode: 400, statusMessage: 'ستون‌های رویه و پشت کارت باید انتخاب شوند.' })
    }

    const extractedItems = extractCardsFromSheet(
      fileField.data,
      sheetName,
      frontColumn,
      backColumn,
      notesColumn !== 'none' ? notesColumn : undefined
    )

    cardsToProcess = extractedItems
      .filter(item => item.isValid)
      .map(item => ({
        frontText: item.frontText,
        backText: item.backText,
        notes: item.notes,
        tags: item.tags
      }))
  } else {
    // Case 2: JSON payload
    const requestBody = await readBody(event)
    const validationResult = executeJsonSchema.safeParse(requestBody)

    if (!validationResult.success) {
      throw createError({
        statusCode: 400,
        statusMessage: validationResult.error.errors[0]?.message || 'اطلاعات وارد شده نامعتبر است.'
      })
    }

    deckId = validationResult.data.deckId
    fileName = validationResult.data.fileName
    skipDuplicates = validationResult.data.skipDuplicates
    cardsToProcess = validationResult.data.cards
  }

  // Verify target deck exists and belongs to current user
  const targetDeck = await prisma.deck.findFirst({
    where: {
      id: deckId,
      userId: currentUser.id
    }
  })

  if (!targetDeck) {
    throw createError({
      statusCode: 404,
      statusMessage: 'دسته مورد نظر پیدا نشد یا متعلق به شما نیست.'
    })
  }

  if (cardsToProcess.length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'هیچ ردیف معتبری برای واردسازی در این فایل پیدا نشد.'
    })
  }

  // Duplicate check
  const existingCards = await prisma.flashcard.findMany({
    where: { deckId },
    select: { frontText: true }
  })

  const existingFrontsSet = new Set(
    existingCards.map(c => c.frontText.trim().toLowerCase())
  )

  let importedCardsCount = 0
  let skippedCardsCount = 0
  const validBatchToCreate = []

  for (const cardCandidate of cardsToProcess) {
    const trimmedFront = cardCandidate.frontText.trim()
    const trimmedBack = cardCandidate.backText.trim()

    if (!trimmedFront || !trimmedBack) {
      skippedCardsCount += 1
      continue
    }

    if (skipDuplicates && existingFrontsSet.has(trimmedFront.toLowerCase())) {
      skippedCardsCount += 1
      continue
    }

    validBatchToCreate.push({
      frontText: trimmedFront,
      backText: trimmedBack,
      notes: cardCandidate.notes?.trim() || null,
      tags: cardCandidate.tags?.trim() || null
    })

    existingFrontsSet.add(trimmedFront.toLowerCase())
  }

  // Chunked batch insertion
  if (validBatchToCreate.length > 0) {
    const chunkSize = 100
    for (let i = 0; i < validBatchToCreate.length; i += chunkSize) {
      const chunk = validBatchToCreate.slice(i, i + chunkSize)

      await prisma.$transaction(
        chunk.map(item =>
          prisma.flashcard.create({
            data: {
              deckId,
              frontText: item.frontText,
              backText: item.backText,
              notes: item.notes,
              tags: item.tags,
              progresses: {
                create: {
                  userId: currentUser.id,
                  currentBox: 1,
                  isNewCard: true,
                  nextReviewDate: new Date()
                }
              }
            }
          })
        )
      )
    }

    importedCardsCount = validBatchToCreate.length
  }

  // Log ImportJob
  await prisma.importJob.create({
    data: {
      userId: currentUser.id,
      deckId,
      fileName,
      totalRows: cardsToProcess.length,
      importedCount: importedCardsCount,
      skippedCount: skippedCardsCount,
      status: 'completed'
    }
  })

  return {
    success: true,
    totalRows: cardsToProcess.length,
    importedCount: importedCardsCount,
    skippedCount: skippedCardsCount,
    errors: []
  }
})
