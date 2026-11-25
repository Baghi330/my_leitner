import { prisma } from '../../utils/prisma'
import { requireAuthenticatedUser } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const currentUser = await requireAuthenticatedUser(event)

  let userSettings = await prisma.userSettings.findUnique({
    where: { userId: currentUser.id }
  })

  if (!userSettings) {
    userSettings = await prisma.userSettings.create({
      data: {
        userId: currentUser.id,
        dailyNewCardsLimit: 10,
        totalBoxCount: 5,
        boxIntervalsDays: '1,2,4,7,14'
      }
    })
  }

  return {
    settings: userSettings
  }
})
