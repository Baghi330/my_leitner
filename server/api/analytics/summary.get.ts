import dayjs from 'dayjs'
import { prisma } from '../../utils/prisma'
import { requireAuthenticatedUser } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const currentUser = await requireAuthenticatedUser(event)

  const endOfToday = dayjs().endOf('day').toDate()
  const startOfToday = dayjs().startOf('day').toDate()

  // 1. Fetch user's card progresses
  const allProgresses = await prisma.cardProgress.findMany({
    where: {
      userId: currentUser.id
    }
  })

  const totalCardsCount = allProgresses.length
  let readyForReviewTodayCount = 0
  let newCardsCount = 0
  let learnedCardsCount = 0
  let learningCardsCount = 0
  let overdueCardsCount = 0

  const boxDistribution: Record<number, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0
  }

  for (const progressItem of allProgresses) {
    const boxNum = progressItem.currentBox
    boxDistribution[boxNum] = (boxDistribution[boxNum] || 0) + 1

    if (progressItem.isLearned) {
      learnedCardsCount += 1
    } else if (!progressItem.isNewCard) {
      learningCardsCount += 1
    }

    if (progressItem.isNewCard) {
      newCardsCount += 1
      readyForReviewTodayCount += 1
    } else if (progressItem.nextReviewDate <= endOfToday) {
      readyForReviewTodayCount += 1
      if (progressItem.nextReviewDate < startOfToday) {
        overdueCardsCount += 1
      }
    }
  }

  const overallProgressPercentage = totalCardsCount > 0
    ? Math.round((learnedCardsCount / totalCardsCount) * 100)
    : 0

  // 2. Fetch Review Histories for past 7 days to calculate daily activity
  const sevenDaysAgo = dayjs().subtract(6, 'day').startOf('day').toDate()

  const recentHistories = await prisma.reviewHistory.findMany({
    where: {
      userId: currentUser.id,
      reviewedAt: {
        gte: sevenDaysAgo
      }
    },
    orderBy: {
      reviewedAt: 'asc'
    }
  })

  const dailyActivityMap = new Map<string, { correct: number; incorrect: number }>()

  for (let i = 6; i >= 0; i -= 1) {
    const dateKey = dayjs().subtract(i, 'day').format('YYYY-MM-DD')
    dailyActivityMap.set(dateKey, { correct: 0, incorrect: 0 })
  }

  let totalCorrectAnswers = 0
  let totalReviewsCount = 0

  for (const historyItem of recentHistories) {
    const historyDateKey = dayjs(historyItem.reviewedAt).format('YYYY-MM-DD')
    const dayEntry = dailyActivityMap.get(historyDateKey)
    if (dayEntry) {
      if (historyItem.isCorrect) {
        dayEntry.correct += 1
        totalCorrectAnswers += 1
      } else {
        dayEntry.incorrect += 1
      }
      totalReviewsCount += 1
    }
  }

  const successRatePercentage = totalReviewsCount > 0
    ? Math.round((totalCorrectAnswers / totalReviewsCount) * 100)
    : 100

  const dailyActivityChartData = Array.from(dailyActivityMap.entries()).map(([dateStr, counts]) => {
    let jalaliDateLabel = dateStr
    try {
      jalaliDateLabel = new Intl.DateTimeFormat('fa-IR', {
        calendar: 'persian',
        month: 'short',
        day: 'numeric'
      }).format(new Date(dateStr))
    } catch {
      jalaliDateLabel = dayjs(dateStr).format('M/D')
    }

    return {
      date: dateStr,
      label: jalaliDateLabel,
      totalReviews: counts.correct + counts.incorrect,
      correctCount: counts.correct,
      incorrectCount: counts.incorrect
    }
  })

  // 3. Calculate streak (consecutive study days)
  const allHistoriesDates = await prisma.reviewHistory.findMany({
    where: { userId: currentUser.id },
    select: { reviewedAt: true },
    orderBy: { reviewedAt: 'desc' }
  })

  const distinctDatesSet = new Set(
    allHistoriesDates.map(item => dayjs(item.reviewedAt).format('YYYY-MM-DD'))
  )

  let streakDaysCount = 0
  let checkDay = dayjs()

  // If user reviewed today, streak starts from today, otherwise check if they reviewed yesterday
  if (!distinctDatesSet.has(checkDay.format('YYYY-MM-DD'))) {
    checkDay = checkDay.subtract(1, 'day')
  }

  while (distinctDatesSet.has(checkDay.format('YYYY-MM-DD'))) {
    streakDaysCount += 1
    checkDay = checkDay.subtract(1, 'day')
  }

  return {
    totalCardsCount,
    readyForReviewTodayCount,
    newCardsCount,
    learnedCardsCount,
    learningCardsCount,
    overdueCardsCount,
    overallProgressPercentage,
    successRatePercentage,
    streakDaysCount,
    boxDistribution,
    dailyActivity: dailyActivityChartData
  }
})
