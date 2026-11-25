import { z } from 'zod'
import { prisma } from '../../utils/prisma'
import { requireAuthenticatedUser } from '../../utils/auth'
import {
  evaluateCardReview,
  parseIntervalsConfiguration
} from '../../services/leitner/leitner.service'

const submitReviewSchema = z.object({
  cardId: z.string().min(1, 'شناسه کارت الزامی است'),
  isCorrect: z.boolean(),
  responseTimeSeconds: z.number().optional()
})

export default defineEventHandler(async (event) => {
  const currentUser = await requireAuthenticatedUser(event)
  const requestBody = await readBody(event)
  const validationResult = submitReviewSchema.safeParse(requestBody)

  if (!validationResult.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validationResult.error.errors[0]?.message || 'اطلاعات وارد شده نامعتبر است.'
    })
  }

  const { cardId, isCorrect, responseTimeSeconds } = validationResult.data

  const targetProgress = await prisma.cardProgress.findUnique({
    where: {
      cardId_userId: {
        cardId,
        userId: currentUser.id
      }
    }
  })

  if (!targetProgress) {
    throw createError({
      statusCode: 404,
      statusMessage: 'اطلاعات پیشرفت این کارت یافت نشد.'
    })
  }

  const userSettings = currentUser.settings
  const totalBoxCount = userSettings?.totalBoxCount ?? 5
  const intervalsInDaysList = parseIntervalsConfiguration(userSettings?.boxIntervalsDays)

  const reviewEvaluation = evaluateCardReview({
    currentBoxNumber: targetProgress.currentBox,
    isAnswerCorrect: isCorrect,
    totalBoxCount,
    intervalsInDaysList,
    consecutiveCorrectCount: targetProgress.consecutiveCorrectCount,
    totalCorrectCount: targetProgress.totalCorrectCount,
    totalIncorrectCount: targetProgress.totalIncorrectCount,
    currentDate: new Date()
  })

  // Execute database transaction to record history and update card progress
  const [updatedProgress] = await prisma.$transaction([
    prisma.cardProgress.update({
      where: {
        id: targetProgress.id
      },
      data: {
        currentBox: reviewEvaluation.nextBoxNumber,
        nextReviewDate: reviewEvaluation.nextReviewDate,
        lastReviewedAt: new Date(),
        isLearned: reviewEvaluation.isLearned,
        isNewCard: reviewEvaluation.isNewCard,
        consecutiveCorrectCount: reviewEvaluation.newConsecutiveCorrectCount,
        totalCorrectCount: reviewEvaluation.newTotalCorrectCount,
        totalIncorrectCount: reviewEvaluation.newTotalIncorrectCount
      }
    }),
    prisma.reviewHistory.create({
      data: {
        cardId,
        userId: currentUser.id,
        sourceBox: targetProgress.currentBox,
        targetBox: reviewEvaluation.nextBoxNumber,
        isCorrect,
        responseTimeSeconds: responseTimeSeconds ?? null
      }
    })
  ])

  return {
    success: true,
    previousBox: targetProgress.currentBox,
    targetBox: reviewEvaluation.nextBoxNumber,
    isLearned: reviewEvaluation.isLearned,
    nextReviewDate: reviewEvaluation.nextReviewDate,
    updatedProgress
  }
})
