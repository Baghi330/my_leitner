import { z } from 'zod'
import { prisma } from '../../utils/prisma'
import { hashUserPassword, setUserSessionCookie } from '../../utils/auth'

const registerSchema = z.object({
  name: z.string().min(2, 'نام باید حداقل ۲ حرف باشد'),
  email: z.string().email('فرمت ایمیل نامعتبر است'),
  password: z.string().min(6, 'رمز عبور باید حداقل ۶ کاراکتر باشد')
})

export default defineEventHandler(async (event) => {
  const requestBody = await readBody(event)
  const validationResult = registerSchema.safeParse(requestBody)

  if (!validationResult.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validationResult.error.errors[0]?.message || 'اطلاعات وارد شده نامعتبر است.'
    })
  }

  const { name, email, password } = validationResult.data
  const normalizedEmail = email.trim().toLowerCase()

  const existingUser = await prisma.user.findUnique({
    where: { email: normalizedEmail }
  })

  if (existingUser) {
    throw createError({
      statusCode: 409,
      statusMessage: 'این ایمیل قبلاً در سامانه ثبت شده است.'
    })
  }

  const passwordHash = await hashUserPassword(password)

  const newUser = await prisma.user.create({
    data: {
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      settings: {
        create: {
          dailyNewCardsLimit: 10,
          totalBoxCount: 5,
          boxIntervalsDays: '1,2,4,7,14'
        }
      },
      decks: {
        create: {
          title: 'دسته پیش‌فرض',
          description: 'دسته‌ای برای شروع یادگیری و مرور فلش‌کارت‌ها',
          color: '#4f46e5',
          icon: 'layers'
        }
      }
    },
    select: {
      id: true,
      name: true,
      email: true
    }
  })

  setUserSessionCookie(event, newUser.id)

  return {
    success: true,
    user: newUser
  }
})
