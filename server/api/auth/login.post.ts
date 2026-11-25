import { z } from 'zod'
import { prisma } from '../../utils/prisma'
import { verifyUserPassword, setUserSessionCookie } from '../../utils/auth'

const loginSchema = z.object({
  email: z.string().email('فرمت ایمیل نامعتبر است'),
  password: z.string().min(1, 'رمز عبور را وارد کنید')
})

export default defineEventHandler(async (event) => {
  const requestBody = await readBody(event)
  const validationResult = loginSchema.safeParse(requestBody)

  if (!validationResult.success) {
    throw createError({
      statusCode: 400,
      statusMessage: validationResult.error.errors[0]?.message || 'اطلاعات وارد شده نامعتبر است.'
    })
  }

  const { email, password } = validationResult.data
  const normalizedEmail = email.trim().toLowerCase()

  const foundUser = await prisma.user.findUnique({
    where: { email: normalizedEmail }
  })

  if (!foundUser) {
    throw createError({
      statusCode: 401,
      statusMessage: 'ایمیل یا رمز عبور اشتباه است.'
    })
  }

  const isPasswordValid = await verifyUserPassword(password, foundUser.passwordHash)

  if (!isPasswordValid) {
    throw createError({
      statusCode: 401,
      statusMessage: 'ایمیل یا رمز عبور اشتباه است.'
    })
  }

  setUserSessionCookie(event, foundUser.id)

  return {
    success: true,
    user: {
      id: foundUser.id,
      name: foundUser.name,
      email: foundUser.email
    }
  }
})
