import type { Metadata } from 'next'
import AuthPage from '@/app/login/AuthPage'

import { Suspense } from 'react'
import { isHolidaySeason } from '@/lib/plans'

// Lets the year-end special leave this static page on its own.
export const revalidate = 600

export const metadata: Metadata = {
  title: 'Criar conta',
}

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <AuthPage mode="register" holiday={isHolidaySeason()} />
    </Suspense>
  )
}
