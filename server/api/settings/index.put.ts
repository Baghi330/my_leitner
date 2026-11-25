import { z } from 'zod'
import { prisma } from '../../utils/prisma'
import { requireAuthenticatedUser } from '../../utils/auth'

const updateSettingsSchema = z.object({
  dailyNewCardsLimit: z.number().min(0).max(500),
  totalBoxCount: z.number().min(3).max(7),
  boxIntervalsDays: z.string().min(1),
  soundEnabled: z.boolean().default(true),
  animationEnabled: z.boolean().default(true),
  theme: z.string().default('system')
})

export default defineEventHandler(async (event) => {
  const currentUser = await requireAuthenticatedUser(event)
  const requestBody = await readBody(event)
  const validationResult = updateSettingsSchema.safeParse(requestBody)

  if (!validationResult.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validationResult.error.errors[0]?.message || 'تنظیمات نامعتبر است.'
    })
  }

  const updatedSettings = await prisma.userSettings.upsert({
    where: { userId: currentUser.id },
    update: validationResult.data,
    create: {
      userId: currentUser.id,
      ...validationResult.data
    }
  })

  return {
    success: true,
    settings: updatedSettings
  }
})
