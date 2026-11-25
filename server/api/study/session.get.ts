import dayjs from 'dayjs'
import { prisma } from '../../utils/prisma'
import { requireAuthenticatedUser } from '../../utils/auth'
import { shuffleItemsList } from '../../services/leitner/leitner.service'

export default defineEventHandler(async (event) => {
  const currentUser = await requireAuthenticatedUser(event)
  const queryParameters = getQuery(event)
  const targetDeckId = queryParameters.deckId as string | undefined
  const targetBox = queryParameters.box ? Number.parseInt(queryParameters.box as string, 10) : undefined
  const requestedLimit = queryParameters.limit as string | undefined
  const requestedStudyOrder = (queryParameters.order as string || 'in_order').toLowerCase()

  const userSettings = currentUser.settings
  const configuredLimit = userSettings?.dailyNewCardsLimit ?? 10
  const endOfToday = dayjs().endOf('day').toDate()

  // Determine whether to limit new cards or allow unlimited study
  let shouldLimitNewCards = false
  let newCardsLimitCount = configuredLimit

  if (requestedLimit === 'all' || requestedLimit === 'unlimited') {
    shouldLimitNewCards = false
  } else if (requestedLimit && !Number.isNaN(Number(requestedLimit))) {
    shouldLimitNewCards = true
    newCardsLimitCount = Number.parseInt(requestedLimit, 10)
  } else if (configuredLimit > 0 && queryParameters.applyDailyLimit === 'true') {
    shouldLimitNewCards = true
    newCardsLimitCount = configuredLimit
  }

  const deckFilterClause: Record<string, unknown> = {
    userId: currentUser.id
  }

  if (targetDeckId && targetDeckId !== 'all') {
    deckFilterClause.id = targetDeckId
  }

  // 1. Fetch due cards (already in learning cycle and ready for review today or overdue)
  const dueProgressWhere: Record<string, unknown> = {
    userId: currentUser.id,
    isNewCard: false,
    nextReviewDate: {
      lte: endOfToday
    },
    card: {
      deck: deckFilterClause
    }
  }

  if (targetBox !== undefined && !Number.isNaN(targetBox)) {
    dueProgressWhere.currentBox = targetBox
  }

  const dueProgressesList = await prisma.cardProgress.findMany({
    where: dueProgressWhere,
    orderBy: {
      nextReviewDate: 'asc'
    },
    include: {
      card: {
        include: {
          deck: {
            select: {
              id: true,
              title: true,
              color: true
            }
          }
        }
      }
    }
  })

  // 2. Fetch new cards (isNewCard: true)
  let newProgressesList: typeof dueProgressesList = []

  if (targetBox === undefined || targetBox === 1) {
    const newCardsQueryOptions: Record<string, unknown> = {
      where: {
        userId: currentUser.id,
        isNewCard: true,
        currentBox: 1,
        card: {
          deck: deckFilterClause
        }
      },
      orderBy: {
        createdAt: requestedStudyOrder === 'reverse' ? 'desc' : 'asc'
      },
      include: {
        card: {
          include: {
            deck: {
              select: {
                id: true,
                title: true,
                color: true
              }
            }
          }
        }
      }
    }

    if (shouldLimitNewCards && newCardsLimitCount > 0) {
      newCardsQueryOptions.take = newCardsLimitCount
    }

    newProgressesList = await prisma.cardProgress.findMany(newCardsQueryOptions as any)
  }

  // Combine due cards and new cards
  let combinedProgressesList = [...dueProgressesList, ...newProgressesList]

  // Apply requested order: in_order (default), reverse, or random
  if (requestedStudyOrder === 'reverse') {
    combinedProgressesList = combinedProgressesList.reverse()
  } else if (requestedStudyOrder === 'random') {
    combinedProgressesList = shuffleItemsList(combinedProgressesList)
  }

  const allSessionCardsList = combinedProgressesList.map((progressItem) => ({
    cardId: progressItem.cardId,
    deckId: progressItem.card.deckId,
    deckTitle: progressItem.card.deck.title,
    deckColor: progressItem.card.deck.color,
    frontText: progressItem.card.frontText,
    backText: progressItem.card.backText,
    notes: progressItem.card.notes,
    tags: progressItem.card.tags,
    currentBox: progressItem.currentBox,
    isNewCard: progressItem.isNewCard,
    isLearned: progressItem.isLearned,
    nextReviewDate: progressItem.nextReviewDate,
    consecutiveCorrectCount: progressItem.consecutiveCorrectCount,
    totalCorrectCount: progressItem.totalCorrectCount,
    totalIncorrectCount: progressItem.totalIncorrectCount
  }))

  return {
    totalSessionCardsCount: allSessionCardsList.length,
    dueCardsCount: dueProgressesList.length,
    newCardsCount: newProgressesList.length,
    isUnlimited: !shouldLimitNewCards,
    order: requestedStudyOrder,
    cards: allSessionCardsList
  }
})
