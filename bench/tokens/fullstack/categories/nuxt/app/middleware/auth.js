// definePageMeta({ middleware: 'auth' }): a signed-out visitor goes to /login
export default defineNuxtRouteMiddleware(() => {
  const { loggedIn } = useUserSession()
  if (!loggedIn.value) return navigateTo('/login')
})
