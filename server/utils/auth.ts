import type { H3Event } from 'h3'
import bcrypt from 'bcryptjs'
import { prisma } from './prisma'

const USER_SESSION_COOKIE_NAME = 'leitner_user_session'

export interface AuthenticatedUserPayload {
  userId: string
  email: string
  name: string
}

export async function hashUserPassword(rawPasswordString: string): Promise<string> {
  const saltRoundsCount = 10
  return await bcrypt.hash(rawPasswordString, saltRoundsCount)
}

export async function verifyUserPassword(rawPasswordString: string, hashedPasswordString: string): Promise<boolean> {
  return await bcrypt.compare(rawPasswordString, hashedPasswordString)
}

export function setUserSessionCookie(event: H3Event, userId: string): void {
  setCookie(event, USER_SESSION_COOKIE_NAME, userId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 30, // 30 days
    path: '/'
  })
}

export function clearUserSessionCookie(event: H3Event): void {
  deleteCookie(event, USER_SESSION_COOKIE_NAME, {
    path: '/'
  })
}

export async function getAuthenticatedUser(event: H3Event) {
  let currentUserIdFromCookie = getCookie(event, USER_SESSION_COOKIE_NAME)

  if (!currentUserIdFromCookie) {
    // If no session cookie exists yet, auto-assign to the first available user for instant seamless experience
    const initialUser = await prisma.user.findFirst({
      include: { settings: true }
    })
    if (initialUser) {
      setUserSessionCookie(event, initialUser.id)
      return initialUser
    }
    return null
  }

  const foundUser = await prisma.user.findUnique({
    where: { id: currentUserIdFromCookie },
    include: {
      settings: true
    }
  })

  return foundUser
}

export async function requireAuthenticatedUser(event: H3Event) {
  const authenticatedUser = await getAuthenticatedUser(event)

  if (!authenticatedUser) {
    throw createError({
      statusCode: 401,
      statusMessage: 'احراز هویت انجام نشده است. لطفاً وارد حساب خود شوید.'
    })
  }

  return authenticatedUser
}
