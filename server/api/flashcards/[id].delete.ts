import { prisma } from '../../utils/prisma'
import { requireAuthenticatedUser } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const currentUser = await requireAuthenticatedUser(event)
  const targetCardId = getRouterParam(event, 'id')

  if (!targetCardId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'شناسه کارت الزامی است.'
    })
  }

  const existingCard = await prisma.flashcard.findFirst({
    where: {
      id: targetCardId,
      deck: {
        userId: currentUser.id
      }
    }
  })

  if (!existingCard) {
    throw createError({
      statusCode: 404,
      statusMessage: 'کارت مورد نظر یافت نشد یا دسترسی مجاز ندارید.'
    })
  }

  await prisma.flashcard.delete({
    where: { id: targetCardId }
  })

  return {
    success: true,
    message: 'کارت با موفقیت حذف شد.'
  }
})
