import { z } from 'zod'
import { prisma } from '../../utils/prisma'
import { requireAuthenticatedUser } from '../../utils/auth'

const updateFlashcardSchema = z.object({
  frontText: z.string().min(1, 'متن روی کارت الزامی است'),
  backText: z.string().min(1, 'متن پشت کارت الزامی است'),
  notes: z.string().optional(),
  tags: z.string().optional()
})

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

  const requestBody = await readBody(event)
  const validationResult = updateFlashcardSchema.safeParse(requestBody)

  if (!validationResult.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validationResult.error.errors[0]?.message || 'اطلاعات وارد شده نامعتبر است.'
    })
  }

  const updatedCard = await prisma.flashcard.update({
    where: { id: targetCardId },
    data: {
      frontText: validationResult.data.frontText.trim(),
      backText: validationResult.data.backText.trim(),
      notes: validationResult.data.notes?.trim() || null,
      tags: validationResult.data.tags?.trim() || null
    }
  })

  return {
    success: true,
    card: updatedCard
  }
})
