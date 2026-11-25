import dayjs from 'dayjs'
import { prisma } from '../../utils/prisma'
import { requireAuthenticatedUser } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const currentUser = await requireAuthenticatedUser(event)
  const endOfToday = dayjs().endOf('day').toDate()

  const userDecksList = await prisma.deck.findMany({
    where: {
      userId: currentUser.id,
      isArchived: false
    },
    orderBy: {
      createdAt: 'desc'
    },
    include: {
      _count: {
        select: {
          flashcards: true
        }
      },
      flashcards: {
        include: {
          progresses: {
            where: {
              userId: currentUser.id
            }
          }
        }
      }
    }
  })

  const enrichedDecksList = userDecksList.map((deckItem) => {
    let dueCardsCount = 0
    let learnedCardsCount = 0

    for (const cardItem of deckItem.flashcards) {
      const cardProgress = cardItem.progresses[0]
      if (cardProgress) {
        if (cardProgress.isLearned) {
          learnedCardsCount += 1
        }
        if (cardProgress.nextReviewDate <= endOfToday || cardProgress.isNewCard) {
          dueCardsCount += 1
        }
      }
    }

    return {
      id: deckItem.id,
      title: deckItem.title,
      description: deckItem.description,
      color: deckItem.color,
      icon: deckItem.icon,
      createdAt: deckItem.createdAt,
      totalCardsCount: deckItem._count.flashcards,
      dueCardsCount,
      learnedCardsCount
    }
  })

  return {
    decks: enrichedDecksList
  }
})
