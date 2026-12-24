import type { Metadata } from 'next'
import AuthPage from './AuthPage'

import { Suspense } from 'react'
import { isHolidaySeason } from '@/lib/plans'

// Lets the year-end special leave this static page on its own.
export const revalidate = 600

export const metadata: Metadata = {
  title: 'Entrar',
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <AuthPage mode="login" holiday={isHolidaySeason()} />
    </Suspense>
  )
}
