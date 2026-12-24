// Single source of truth for pricing, trial and plan copy (client + server safe).

export const TRIAL_DAYS = 7

export type BillingTier = 'pro' | 'pro_yearly'
export type BillingCycle = 'MONTHLY' | 'ANNUALLY'

export interface PlanOption {
  tier: BillingTier
  dbPlan: 'PRO' | 'PRO_YEARLY'
  name: string
  cycle: BillingCycle
  priceCents: number
  periodLabel: string
  accessDays: number
}

export const PLAN_NAME = 'Vynta Completo'

export const PLANS: Record<BillingTier, PlanOption> = {
  pro: {
    tier: 'pro',
    dbPlan: 'PRO',
    name: 'Mensal',
    cycle: 'MONTHLY',
    priceCents: 2490,
    periodLabel: 'mês',
    accessDays: 30,
  },
  pro_yearly: {
    tier: 'pro_yearly',
    dbPlan: 'PRO_YEARLY',
    name: 'Anual',
    cycle: 'ANNUALLY',
    priceCents: 17990,
    periodLabel: 'ano',
    accessDays: 365,
  },
}

/**
 * First-month offer: a one-time charge (Pix/cartão) that unlocks 30 days of the full plan.
 * Offered once per account, during the free trial and up to `windowDaysAfterTrial` after it ends.
 */
export const PROMO_FIRST_MONTH = {
  priceCents: 1490,
  accessDays: 30,
  windowDaysAfterTrial: 7,
} as const

/**
 * Year-end special: replaces the first-month offer until `endsAt`. Same one-time charge, longer access.
 * `priceCents` is the TOTAL charged for both months; every screen, e-mail, push and checkout
 * derives its copy from here.
 */
export const HOLIDAY_OFFER = {
  priceCents: 1490,
  months: 2,
  accessDays: 60,
  startsAt: '2026-12-24T00:00:00-03:00',
  endsAt: '2026-12-31T23:59:59-03:00',
  endsLabel: '31/12',
} as const

export function isHolidaySeason(now: number = Date.now()): boolean {
  return now >= Date.parse(HOLIDAY_OFFER.startsAt) && now <= Date.parse(HOLIDAY_OFFER.endsAt)
}

export interface PromoOffer {
  id: 'first_month' | 'holiday'
  priceCents: number
  regularCents: number
  /** Regular price in the same unit as priceLabel, to be struck through beside it. */
  regularLabel: string
  accessDays: number
  /** Headline price ("R$ 14,90/mês" or a single total). */
  priceLabel: string
  /** "1º mês" or "2 primeiros meses", used with the price: "<periodLabel> por <priceLabel>". */
  periodLabel: string
  /** What is charged now, always the real total. */
  chargeLabel: string
}

/** The one-time offer on sale right now. */
export function currentPromo(now: number = Date.now()): PromoOffer {
  if (isHolidaySeason(now)) {
    const { priceCents, months, accessDays } = HOLIDAY_OFFER
    const total = formatBRL(priceCents)
    // Above the first-month price the headline is shown per month, with the total in chargeLabel.
    const perMonth = (priceCents as number) > PROMO_FIRST_MONTH.priceCents
    return {
      id: 'holiday',
      priceCents,
      regularCents: PLANS.pro.priceCents * months,
      accessDays,
      regularLabel: perMonth ? `${formatBRL(PLANS.pro.priceCents)}/mês` : formatBRL(PLANS.pro.priceCents * months),
      priceLabel: perMonth ? `${formatBRL(Math.round(priceCents / months))}/mês` : total,
      periodLabel: `${months} primeiros meses`,
      chargeLabel: `Pagamento único de ${total}`,
    }
  }
  return {
    id: 'first_month',
    priceCents: PROMO_FIRST_MONTH.priceCents,
    regularCents: PLANS.pro.priceCents,
    accessDays: PROMO_FIRST_MONTH.accessDays,
    regularLabel: formatBRL(PLANS.pro.priceCents),
    priceLabel: formatBRL(PROMO_FIRST_MONTH.priceCents),
    periodLabel: '1º mês',
    chargeLabel: 'Pagamento único',
  }
}

/** True while a trial account (that never paid) can still buy the first-month offer. */
export function isPromoEligible(
  user: { plan?: string | null; role?: string | null; subscriptionExpiresAt?: Date | string | null },
  hasPaidBefore: boolean,
  now: number = Date.now(),
): boolean {
  if (hasPaidBefore || user.plan !== 'FREE_TRIAL' || user.role === 'ADMIN' || user.role === 'COURTESY') return false
  if (!user.subscriptionExpiresAt) return false
  const windowEnd = new Date(user.subscriptionExpiresAt).getTime() + PROMO_FIRST_MONTH.windowDaysAfterTrial * 24 * 60 * 60 * 1000
  return now < windowEnd
}

export const YEARLY_MONTHLY_EQUIVALENT_CENTS = Math.round(PLANS.pro_yearly.priceCents / 12)
export const YEARLY_SAVINGS_CENTS = PLANS.pro.priceCents * 12 - PLANS.pro_yearly.priceCents
export const YEARLY_DISCOUNT_PERCENT = Math.round((YEARLY_SAVINGS_CENTS / (PLANS.pro.priceCents * 12)) * 100)

export const PLAN_FEATURES = [
  'Finanças completas: contas, cartões, parcelas e assinaturas',
  'Notificações no celular: contas, fatura, agenda e hábitos',
  'Relatórios mensais com insights de IA',
  'Metas financeiras com acompanhamento',
  'Hábitos com sequência e pontuação',
  'Agenda e notas integradas',
  'Planos de treino com histórico de evolução',
  'Exportação em PDF, Excel e CSV',
  'App instalável, com lançamento de gastos até sem internet',
]

export function formatBRL(cents: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100)
}

export function isBillingTier(value: unknown): value is BillingTier {
  return value === 'pro' || value === 'pro_yearly'
}

export function tierFromCycle(cycle: string | null | undefined): BillingTier | null {
  if (cycle === 'MONTHLY') return 'pro'
  if (cycle === 'ANNUALLY' || cycle === 'YEARLY') return 'pro_yearly'
  return null
}

/** Best-effort tier from a charged amount (cents), used when the cycle is missing. */
export function tierFromAmount(amountCents: number): BillingTier {
  return amountCents >= PLANS.pro_yearly.priceCents * 0.8 ? 'pro_yearly' : 'pro'
}

/** Maps any requested tier (including legacy 'vip'/'promo') to a sellable tier. */
export function normalizeTier(value: unknown): BillingTier {
  if (isBillingTier(value)) return value
  if (value === 'yearly' || value === 'annual') return 'pro_yearly'
  return 'pro'
}
