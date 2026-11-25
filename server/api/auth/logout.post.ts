import { clearUserSessionCookie } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  clearUserSessionCookie(event)

  return {
    success: true,
    message: 'با موفقیت خارج شدید.'
  }
})
