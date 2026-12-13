'use client'

import { detachPushFromAccount } from '@/lib/push'

/** Never report a successful logout until the server has revoked the session. */
export async function logoutAndRedirect(destination = '/login') {
  try {
    // Only an explicit sign-out unlinks the device; an expired session keeps receiving pushes.
    await detachPushFromAccount().catch(() => {})
    const response = await fetch('/api/auth/logout', { method: 'POST', cache: 'no-store' })
    if (!response.ok) throw new Error('Logout failed')
    window.location.replace(destination)
  } catch {
    window.alert('Não foi possível sair com segurança. Verifique sua conexão e tente novamente.')
  }
}
