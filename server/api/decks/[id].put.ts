import { z } from 'zod'
import { prisma } from '../../utils/prisma'
import { requireAuthenticatedUser } from '../../utils/auth'

const updateDeckSchema = z.object({
  title: z.string().min(1, 'نام دسته را وارد کنید'),
  description: z.string().optional(),
  color: z.string().optional(),
  icon: z.string().optional()
})

export default defineEventHandler(async (event) => {
  const currentUser = await requireAuthenticatedUser(event)
  const targetDeckId = getRouterParam(event, 'id')

  if (!targetDeckId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'شناسه دسته نامعتبر است.'
    })
  }

  const requestBody = await readBody(event)
  const validationResult = updateDeckSchema.safeParse(requestBody)

  if (!validationResult.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validationResult.error.errors[0]?.message || 'اطلاعات وارد شده نامعتبر است.'
    })
  }

  const existingDeck = await prisma.deck.findFirst({
    where: {
      id: targetDeckId,
      userId: currentUser.id
    }
  })

  if (!existingDeck) {
    throw createError({
      statusCode: 404,
      statusMessage: 'دسته مورد نظر یافت نشد.'
    })
  }

  const updatedDeck = await prisma.deck.update({
    where: { id: targetDeckId },
    data: {
      title: validationResult.data.title.trim(),
      description: validationResult.data.description?.trim() || null,
      color: validationResult.data.color || existingDeck.color,
      icon: validationResult.data.icon || existingDeck.icon
    }
  })

  return {
    success: true,
    deck: updatedDeck
  }
})
