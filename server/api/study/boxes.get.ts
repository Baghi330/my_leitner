import dayjs from 'dayjs'
import { prisma } from '../../utils/prisma'
import { requireAuthenticatedUser } from '../../utils/auth'
import { parseIntervalsConfiguration, getBoxOrdinalTitle } from '../../services/leitner/leitner.service'

export default defineEventHandler(async (event) => {
  const currentUser = await requireAuthenticatedUser(event)
  const userSettings = currentUser.settings
  const totalBoxCount = userSettings?.totalBoxCount ?? 5
  const intervalsInDaysList = parseIntervalsConfiguration(userSettings?.boxIntervalsDays)

  const endOfToday = dayjs().endOf('day').toDate()
  const startOfToday = dayjs().startOf('day').toDate()

  // Fetch all progresses belonging to this user
  const [userProgressesList, userDecksList] = await Promise.all([
    prisma.cardProgress.findMany({
      where: {
        userId: currentUser.id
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
    }),
    prisma.deck.findMany({
      where: {
        userId: currentUser.id
      },
      orderBy: {
        createdAt: 'asc'
      },
      select: {
        id: true,
        title: true,
        color: true,
        description: true
      }
    })
  ])

  const boxColorsList = [
    '#3b82f6', // Box 1: Blue
    '#06b6d4', // Box 2: Cyan
    '#8b5cf6', // Box 3: Purple
    '#ec4899', // Box 4: Pink
    '#10b981'  // Box 5: Emerald
  ]

  function buildBoxesForProgressSubset(progressSubset: typeof userProgressesList) {
    const boxesList = []

    for (let boxIndex = 1; boxIndex <= totalBoxCount; boxIndex += 1) {
      const cardsInThisBox = progressSubset.filter(progressItem => progressItem.currentBox === boxIndex)
      const intervalDays = intervalsInDaysList[boxIndex - 1] ?? (boxIndex * 2)

      let dueCardsCount = 0
      let overdueCardsCount = 0
      let earliestNextReviewDate: Date | null = null

      for (const cardItem of cardsInThisBox) {
        if (cardItem.isNewCard) {
          dueCardsCount += 1
        } else if (cardItem.nextReviewDate <= endOfToday) {
          dueCardsCount += 1
          if (cardItem.nextReviewDate < startOfToday) {
            overdueCardsCount += 1
          }
        }

        if (cardItem.nextReviewDate && (!earliestNextReviewDate || cardItem.nextReviewDate < earliestNextReviewDate)) {
          earliestNextReviewDate = cardItem.nextReviewDate
        }
      }

      boxesList.push({
        boxNumber: boxIndex,
        title: getBoxOrdinalTitle(boxIndex),
        intervalDays,
        color: boxColorsList[boxIndex - 1] ?? '#6366f1',
        totalCardsCount: cardsInThisBox.length,
        dueCardsCount,
        overdueCardsCount,
        earliestNextReviewDate,
        cardsSample: cardsInThisBox.slice(0, 5).map(progressItem => ({
          id: progressItem.card.id,
          frontText: progressItem.card.frontText,
          backText: progressItem.card.backText,
          deckTitle: progressItem.card.deck.title,
          deckColor: progressItem.card.deck.color
        }))
      })
    }

    return boxesList
  }

  const globalBoxesSummaryList = buildBoxesForProgressSubset(userProgressesList)

  const decksBoxesSummaryList = userDecksList.map((singleDeck) => {
    const deckProgresses = userProgressesList.filter(
      (progressItem) => progressItem.card.deck.id === singleDeck.id
    )
    const deckBoxes = buildBoxesForProgressSubset(deckProgresses)
    const totalDueInDeck = deckBoxes.reduce((accumulator, singleBox) => accumulator + singleBox.dueCardsCount, 0)

    return {
      deckId: singleDeck.id,
      title: singleDeck.title,
      color: singleDeck.color,
      description: singleDeck.description,
      totalCardsCount: deckProgresses.length,
      dueCardsCount: totalDueInDeck,
      boxes: deckBoxes
    }
  })

  return {
    boxes: globalBoxesSummaryList,
    globalBoxes: globalBoxesSummaryList,
    decks: decksBoxesSummaryList
  }
})
