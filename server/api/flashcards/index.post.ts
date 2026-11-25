import { z } from 'zod'
import { prisma } from '../../utils/prisma'
import { requireAuthenticatedUser } from '../../utils/auth'

const createFlashcardSchema = z.object({
  deckId: z.string().min(1, 'شناسه دسته الزامی است'),
  frontText: z.string().min(1, 'متن روی کارت (سؤال) الزامی است'),
  backText: z.string().min(1, 'متن پشت کارت (پاسخ) الزامی است'),
  notes: z.string().optional(),
  tags: z.string().optional()
})

export default defineEventHandler(async (event) => {
  const currentUser = await requireAuthenticatedUser(event)
  const requestBody = await readBody(event)
  const validationResult = createFlashcardSchema.safeParse(requestBody)

  if (!validationResult.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validationResult.error.errors[0]?.message || 'اطلاعات وارد شده نامعتبر است.'
    })
  }

  const { deckId, frontText, backText, notes, tags } = validationResult.data

  const targetDeck = await prisma.deck.findFirst({
    where: {
      id: deckId,
      userId: currentUser.id
    }
  })

  if (!targetDeck) {
    throw createError({
      statusCode: 404,
      statusMessage: 'دسته مورد نظر یافت نشد یا متعلق به شما نیست.'
    })
  }

  const newlyCreatedCard = await prisma.flashcard.create({
    data: {
      deckId,
      frontText: frontText.trim(),
      backText: backText.trim(),
      notes: notes?.trim() || null,
      tags: tags?.trim() || null,
      progresses: {
        create: {
          userId: currentUser.id,
          currentBox: 1,
          isNewCard: true,
          nextReviewDate: new Date()
        }
      }
    },
    include: {
      progresses: {
        where: {
          userId: currentUser.id
        }
      }
    }
  })

  return {
    success: true,
    card: newlyCreatedCard
  }
})
