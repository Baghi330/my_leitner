import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  const existingUser = await prisma.user.findFirst()
  if (existingUser) {
    return
  }

  const saltRoundsCount = 10
  const passwordHash = await bcrypt.hash('123456', saltRoundsCount)

  const defaultUser = await prisma.user.create({
    data: {
      name: 'کاربر نمونه',
      email: 'demo@leitner.local',
      passwordHash,
      settings: {
        create: {
          dailyNewCardsLimit: 10,
          totalBoxCount: 5,
          boxIntervalsDays: '1,2,4,7,14'
        }
      },
      decks: {
        create: [
          {
            title: 'ریشه‌های قرآنی و لغات عربی',
            description: 'فلش‌کارت‌های ریشه‌های پرکاربرد قرآن کریم همراه با مشتقات و اعراب کامل',
            color: '#4f46e5',
            flashcards: {
              create: [
                {
                  frontText: 'عَلِمَ (ع ل م)',
                  backText: 'دانستن، آگاهی یافتن\nمشتقات: يَعْلَمُونَ، عِلْم، عَلِيم',
                  notes: 'در قرآن کریم بسیار تکرار شده است.',
                  progresses: {
                    create: {
                      userId: '', // will be set below
                      currentBox: 1,
                      isNewCard: false,
                      nextReviewDate: new Date()
                    }
                  }
                },
                {
                  frontText: 'قَالَ (ق و ل)',
                  backText: 'گفتن، سخن گفتن\nمشتقات: يَقُولُ، قَوْل، قِيلَ',
                  notes: 'فعل اجوف واوی',
                  progresses: {
                    create: {
                      userId: '',
                      currentBox: 2,
                      isNewCard: false,
                      nextReviewDate: new Date()
                    }
                  }
                },
                {
                  frontText: 'هَدَى (ه د ی)',
                  backText: 'هدایت کرد، راهنمایی نمود\nمشتقات: يَهْدِي، هُدًى، مُهْتَدِي',
                  notes: 'فعل ناقص یایی',
                  progresses: {
                    create: {
                      userId: '',
                      currentBox: 3,
                      isNewCard: false,
                      nextReviewDate: new Date()
                    }
                  }
                }
              ]
            }
          }
        ]
      }
    }
  })

  // Update card progresses with actual userId
  await prisma.cardProgress.updateMany({
    where: { userId: '' },
    data: { userId: defaultUser.id }
  })
}

main()
  .catch(() => {})
  .finally(async () => {
    await prisma.$disconnect()
  })
