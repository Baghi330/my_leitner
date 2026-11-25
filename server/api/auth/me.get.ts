import { getAuthenticatedUser } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const currentUser = await getAuthenticatedUser(event)

  if (!currentUser) {
    return {
      authenticated: false,
      user: null
    }
  }

  return {
    authenticated: true,
    user: {
      id: currentUser.id,
      name: currentUser.name,
      email: currentUser.email,
      timezone: currentUser.timezone,
      settings: currentUser.settings
    }
  }
})
