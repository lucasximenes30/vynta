import { NextResponse } from 'next/server'
import type { JWTPayload } from './authToken'
import { isPrivilegedUser, userHasAccess } from './access'

export type Feature = 'finance' | 'habits' | 'workout' | 'goals' | 'notes' | 'agenda'

const FEATURE_FLAG: Record<Feature, keyof JWTPayload> = {
  finance: 'canUseFinance',
  habits: 'canUseHabits',
  workout: 'canUseWorkout',
  goals: 'canUseGoals',
  notes: 'canUseNotes',
  agenda: 'canUseAgenda',
}

/**
 * Server-side paywall for data APIs. The middleware only sees JWT claims (up to 90 days old) and
 * never runs these checks for /api, so every data route must call this with the session returned
 * by getSession(), which is rebuilt from the database on each request.
 * Mirrors middleware.ts: privileged users (ADMIN/COURTESY) skip the per-module flags.
 * Returns a 403 response when access is denied, or null when the request may proceed.
 */
export function featureAccessDenied(session: JWTPayload, feature: Feature | null): NextResponse | null {
  if (!userHasAccess(session)) {
    return NextResponse.json(
      { error: 'Sua assinatura não está ativa. Renove para continuar usando o Vynta.', code: 'SUBSCRIPTION_REQUIRED' },
      { status: 403 },
    )
  }
  if (feature && !isPrivilegedUser(session) && !session[FEATURE_FLAG[feature]]) {
    return NextResponse.json(
      { error: 'Este módulo não está disponível na sua conta.', code: 'FEATURE_LOCKED', feature },
      { status: 403 },
    )
  }
  return null
}
