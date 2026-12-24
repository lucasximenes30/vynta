import { UserSubscriptionStatus, UserPlan } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { HOLIDAY_OFFER, PLANS, PROMO_FIRST_MONTH, isPromoEligible, type BillingTier } from '@/lib/plans'

/** rawStatus of the pending PaymentTransaction created for a first-month offer checkout. */
export const PROMO_CHECKOUT_STATUS = 'promo_checkout_created'
/** Same, for the year-end special. Honoured on payment even if the offer ended after the checkout was opened. */
export const HOLIDAY_CHECKOUT_STATUS = 'holiday_checkout_created'
import { notifyAdminsApprovedSale } from '@/services/push.service'

interface ActivateVipInput {
  userId: string
  transactionId?: string
  planTier?: 'VIP' | 'PRO' | 'PRO_YEARLY'
  usedUpgradeOffer?: boolean
}

/**
 * Shared helper to activate a user's subscription.
 * Sets the user to ACTIVE, assigns the plan, and sets the subscription window to 30 days from now.
 */
export async function activateVipAccess({ userId, transactionId, planTier = 'PRO', usedUpgradeOffer }: ActivateVipInput) {
  const now = new Date()
  const daysToAdd = planTier === 'PRO_YEARLY' ? 365 : 30
  const endDate = new Date(now.getTime() + daysToAdd * 24 * 60 * 60 * 1000)

  const isProTier = planTier === 'PRO' || planTier === 'PRO_YEARLY'

  const updateData: any = {
    subscriptionStatus: UserSubscriptionStatus.ACTIVE,
    plan: planTier,
    billingProvider: 'abacatepay',
    billingApprovedAt: now,
    subscriptionStartDate: now,
    subscriptionEndDate: endDate,
    canUseFinance: true,
    canUseHabits: true,
    canUseWorkout: true,
    canUseNotes: true,
    canUseAgenda: true,
    canUseGoals: true,
  }

  if (usedUpgradeOffer !== undefined) {
    updateData.usedUpgradeOffer = usedUpgradeOffer;
  }

  if (transactionId) {
    updateData.caktoOrderId = transactionId
  }

  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data: updateData,
  })

  console.log(`[Subscription Service] User ${updatedUser.email} ACTIVATED: subscriptionStatus=ACTIVE, plan=${planTier}. Ends at ${endDate.toISOString()}`)
  return updatedUser
}

// Extra days of access after each billing date, covering AbacatePay's automatic retries (3 × every 2 days).
const RENEWAL_GRACE_DAYS = 7

interface ActivateRecurringInput {
  userId: string
  tier: BillingTier
  subscriptionId: string
  customerId?: string | null
  /** Unique id of this charge (payment id); used for idempotency. */
  chargeId: string
  /** Subscription checkout (bill_...) that created the subscription, when known. */
  checkoutId?: string | null
  amountCents: number
}

/**
 * Activates or renews a recurring subscription. Safe to call multiple times for the same charge.
 * Returns `null` when the charge was already processed.
 */
export async function activateRecurringSubscription({
  userId, tier, subscriptionId: requestedSubscriptionId, customerId, chargeId, checkoutId, amountCents,
}: ActivateRecurringInput) {
  let subscriptionId = requestedSubscriptionId
  const alreadyProcessed = await prisma.paymentTransaction.findFirst({
    where: { status: 'ACTIVE', OR: [{ providerTransactionId: chargeId }, { rawStatus: `charge:${chargeId}` }] },
    select: { id: true },
  })
  if (alreadyProcessed) return null

  const plan = PLANS[tier]
  const now = new Date()

  const [pendingCheckout, current] = await Promise.all([
    checkoutId
      ? prisma.paymentTransaction.findUnique({ where: { providerTransactionId: checkoutId }, select: { id: true, status: true, rawStatus: true } })
      : null,
    prisma.user.findUnique({ where: { id: userId }, select: { subscriptionId: true, subscriptionEndDate: true, plan: true, subscriptionExpiresAt: true } }),
  ])

  // The account may have been deleted after checkout; never fail the webhook on a missing row.
  if (!current) {
    console.error(`[Subscription Service] Charge ${chargeId} references missing user ${userId}; not activated.`)
    return null
  }

  // One-time offers (first month / year-end special): fixed days of access, no renewal.
  const isHoliday = pendingCheckout?.rawStatus === HOLIDAY_CHECKOUT_STATUS
  const isPromo = isHoliday || pendingCheckout?.rawStatus === PROMO_CHECKOUT_STATUS
  // The special is sold at signup too, so paying early must not eat the free days still left.
  const trialLeftMs = isHoliday && current.plan === 'FREE_TRIAL' && current.subscriptionExpiresAt
    ? Math.max(0, current.subscriptionExpiresAt.getTime() - now.getTime())
    : 0
  // Subscribing while the promo month still runs keeps the days already paid for.
  const promoLeftMs = !isPromo && current?.subscriptionId?.startsWith('promo_') && current.subscriptionEndDate
    ? Math.max(0, current.subscriptionEndDate.getTime() - now.getTime())
    : 0
  const endDate = new Date(now.getTime() + promoLeftMs + trialLeftMs + (isPromo
    ? (isHoliday ? HOLIDAY_OFFER : PROMO_FIRST_MONTH).accessDays
    : plan.accessDays + RENEWAL_GRACE_DAYS) * 24 * 60 * 60 * 1000)
  if (isPromo) subscriptionId = `promo_${checkoutId}`

  // First charge already activated by /api/subscription/status: only attach the real ids.
  if (pendingCheckout?.status === 'ACTIVE') {
    await prisma.user.update({
      where: { id: userId },
      data: { subscriptionId, ...(customerId ? { billingCustomerId: customerId } : {}) },
    })
    return null
  }

  const [updatedUser] = await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: {
        subscriptionStatus: UserSubscriptionStatus.ACTIVE,
        plan: plan.dbPlan as UserPlan,
        billingProvider: 'abacatepay',
        billingApprovedAt: now,
        subscriptionId,
        ...(customerId ? { billingCustomerId: customerId } : {}),
        subscriptionEndDate: endDate,
        subscriptionExpiresAt: null,
        canUseFinance: true,
        canUseHabits: true,
        canUseWorkout: true,
        canUseNotes: true,
        canUseAgenda: true,
        canUseGoals: true,
      },
    }),
    // First charge: promote the pending checkout record; renewals: store a new charge record.
    pendingCheckout
      ? prisma.paymentTransaction.update({
          where: { id: pendingCheckout.id },
          data: { status: 'ACTIVE', rawStatus: `charge:${chargeId}`, paidAt: now, amount: amountCents / 100 },
        })
      : prisma.paymentTransaction.upsert({
          where: { providerTransactionId: chargeId },
          update: { status: 'ACTIVE', paidAt: now },
          create: {
            userId,
            provider: 'abacatepay',
            providerTransactionId: chargeId,
            amount: amountCents / 100,
            status: 'ACTIVE',
            rawStatus: 'subscription_charge',
            paidAt: now,
          },
        }),
  ])

  if (!updatedUser.subscriptionStartDate) {
    await prisma.user.update({ where: { id: userId }, data: { subscriptionStartDate: now } })
  }

  console.log(`[Subscription Service] ${updatedUser.email} ${plan.dbPlan} active until ${endDate.toISOString()} (subscription ${subscriptionId})`)

  await notifyAdminsApprovedSale({
    chargeId,
    name: updatedUser.name,
    email: updatedUser.email,
    tier,
    amountCents: amountCents > 0 ? amountCents : plan.priceCents,
  }).catch((err) => console.error('[Subscription Service] Admin push error:', err))
  return updatedUser
}

/**
 * Handles a cancelled subscription. A requested cancellation keeps access until the paid period
 * ends (minus the renewal grace); a cancellation for unpaid charges ends access immediately.
 */
export async function cancelRecurringSubscription(subscriptionId: string, unpaid: boolean) {
  const users = await prisma.user.findMany({
    where: { subscriptionId },
    select: { id: true, subscriptionEndDate: true },
  })
  const now = Date.now()

  await Promise.all(users.map((user) => {
    const paidUntil = (user.subscriptionEndDate?.getTime() ?? now) - RENEWAL_GRACE_DAYS * 24 * 60 * 60 * 1000
    const keepsAccess = !unpaid && paidUntil > now
    return prisma.user.update({
      where: { id: user.id },
      data: keepsAccess
        ? { subscriptionEndDate: new Date(paidUntil) }
        : { subscriptionStatus: UserSubscriptionStatus.CANCELED, subscriptionEndDate: new Date(now) },
    })
  }))
}

/** Whether the user can still buy the first-month offer (trial account that never paid). */
export async function getPromoEligibility(userId: string, now = Date.now()) {
  const [user, paid] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { plan: true, role: true, subscriptionExpiresAt: true } }),
    prisma.paymentTransaction.count({ where: { userId, status: 'ACTIVE' } }),
  ])
  return !!user && isPromoEligible(user, paid > 0, now)
}

/** The checkout that started the user's current subscription (needed by the customer portal). */
export async function getSubscriptionCheckoutId(userId: string): Promise<string | null> {
  const tx = await prisma.paymentTransaction.findFirst({
    where: { userId, provider: 'abacatepay', status: 'ACTIVE', providerTransactionId: { startsWith: 'bill_' } },
    orderBy: { createdAt: 'desc' },
    select: { providerTransactionId: true },
  })
  return tx?.providerTransactionId ?? null
}

