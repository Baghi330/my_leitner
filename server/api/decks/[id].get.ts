import { prisma } from '../../utils/prisma'
import { requireAuthenticatedUser } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const currentUser = await requireAuthenticatedUser(event)
  const targetDeckId = getRouterParam(event, 'id')

  if (!targetDeckId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'شناسه دسته نامعتبر است.'
    })
  }

  const foundDeck = await prisma.deck.findFirst({
    where: {
      id: targetDeckId,
      userId: currentUser.id
    },
    include: {
      _count: {
        select: {
          flashcards: true
        }
      }
    }
  })

  if (!foundDeck) {
    throw createError({
      statusCode: 404,
      statusMessage: 'دسته مورد نظر پیدا نشد.'
    })
  }

  return {
    deck: foundDeck
  }
})
