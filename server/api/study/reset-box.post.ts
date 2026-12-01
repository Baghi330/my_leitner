import { z } from 'zod'
import { prisma } from '../../utils/prisma'
import { requireAuthenticatedUser } from '../../utils/auth'

const resetBoxSchema = z.object({
  sourceBox: z.number().int().min(2, 'تنها جعبه‌های ۲ تا ۵ قابل ریست به جعبه اول هستند').max(5, 'جعبه مبدأ نامعتبر است'),
  deckId: z.string().optional()
})

export default defineEventHandler(async (event) => {
  const currentUser = await requireAuthenticatedUser(event)
  const requestBody = await readBody(event)
  const validationResult = resetBoxSchema.safeParse(requestBody)

  if (!validationResult.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validationResult.error.errors[0]?.message || 'اطلاعات وارد شده نامعتبر است.'
    })
  }

  const { sourceBox, deckId } = validationResult.data

  const whereClause: Record<string, unknown> = {
    userId: currentUser.id,
    currentBox: sourceBox
  }

  if (deckId) {
    whereClause.card = {
      deckId,
      deck: {
        userId: currentUser.id
      }
    }
  }

  const targetProgresses = await prisma.cardProgress.findMany({
    where: whereClause,
    select: {
      id: true
    }
  })

  if (targetProgresses.length === 0) {
    return {
      success: true,
      resetCardsCount: 0,
      sourceBox,
      message: 'هیچ کارتی در این جعبه برای ریست وجود نداشت.'
    }
  }

  const progressIdsToReset = targetProgresses.map((progressItem) => progressItem.id)

  const updateResult = await prisma.cardProgress.updateMany({
    where: {
      id: { in: progressIdsToReset }
    },
    data: {
      currentBox: 1,
      isNewCard: true,
      isLearned: false,
      consecutiveCorrectCount: 0,
      nextReviewDate: new Date(),
      lastReviewedAt: new Date()
    }
  })

  return {
    success: true,
    resetCardsCount: updateResult.count,
    sourceBox
  }
})
