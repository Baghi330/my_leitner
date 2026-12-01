import { z } from 'zod'
import { prisma } from '../../utils/prisma'
import { requireAuthenticatedUser } from '../../utils/auth'
import {
  calculateNextReviewDate,
  parseIntervalsConfiguration
} from '../../services/leitner/leitner.service'

const moveBoxSchema = z.object({
  cardIds: z.array(z.string().min(1)).min(1, 'حداقل یک کارت برای انتقال باید انتخاب شود'),
  targetBox: z.number().int().min(1).max(5, 'جعبه مقصد باید بین ۱ تا ۵ باشد')
})

export default defineEventHandler(async (event) => {
  const currentUser = await requireAuthenticatedUser(event)
  const requestBody = await readBody(event)
  const validationResult = moveBoxSchema.safeParse(requestBody)

  if (!validationResult.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validationResult.error.errors[0]?.message || 'اطلاعات وارد شده نامعتبر است.'
    })
  }

  const { cardIds, targetBox } = validationResult.data

  const userAccessibleCards = await prisma.flashcard.findMany({
    where: {
      id: { in: cardIds },
      deck: {
        userId: currentUser.id
      }
    },
    select: {
      id: true
    }
  })

  if (userAccessibleCards.length === 0) {
    throw createError({
      statusCode: 404,
      statusMessage: 'هیچ کارت معتبری یافت نشد یا شما به این کارت‌ها دسترسی ندارید.'
    })
  }

  const validCardIds = userAccessibleCards.map((cardItem) => cardItem.id)
  const userSettings = currentUser.settings
  const intervalsInDaysList = parseIntervalsConfiguration(userSettings?.boxIntervalsDays)
  const calculatedNextReviewDate = targetBox === 1
    ? new Date()
    : calculateNextReviewDate(targetBox, intervalsInDaysList)

  const isLearnedCard = targetBox === 5
  const isNewCard = targetBox === 1

  const progressUpdateOperations = validCardIds.map((singleCardId) =>
    prisma.cardProgress.upsert({
      where: {
        cardId_userId: {
          cardId: singleCardId,
          userId: currentUser.id
        }
      },
      update: {
        currentBox: targetBox,
        nextReviewDate: calculatedNextReviewDate,
        isLearned: isLearnedCard,
        isNewCard,
        lastReviewedAt: new Date(),
        consecutiveCorrectCount: targetBox === 1 ? 0 : targetBox - 1
      },
      create: {
        cardId: singleCardId,
        userId: currentUser.id,
        currentBox: targetBox,
        nextReviewDate: calculatedNextReviewDate,
        isLearned: isLearnedCard,
        isNewCard,
        lastReviewedAt: new Date(),
        consecutiveCorrectCount: targetBox === 1 ? 0 : targetBox - 1
      }
    })
  )

  await prisma.$transaction(progressUpdateOperations)

  return {
    success: true,
    movedCardsCount: validCardIds.length,
    targetBox
  }
})
