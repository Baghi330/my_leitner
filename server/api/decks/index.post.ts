import { z } from 'zod'
import { prisma } from '../../utils/prisma'
import { requireAuthenticatedUser } from '../../utils/auth'

const createDeckSchema = z.object({
  title: z.string().min(1, 'نام دسته را وارد کنید'),
  description: z.string().optional(),
  color: z.string().default('#4f46e5'),
  icon: z.string().default('layers')
})

export default defineEventHandler(async (event) => {
  const currentUser = await requireAuthenticatedUser(event)
  const requestBody = await readBody(event)
  const validationResult = createDeckSchema.safeParse(requestBody)

  if (!validationResult.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validationResult.error.errors[0]?.message || 'اطلاعات وارد شده نامعتبر است.'
    })
  }

  const { title, description, color, icon } = validationResult.data

  const newlyCreatedDeck = await prisma.deck.create({
    data: {
      userId: currentUser.id,
      title: title.trim(),
      description: description?.trim() || null,
      color,
      icon
    }
  })

  return {
    success: true,
    deck: newlyCreatedDeck
  }
})
