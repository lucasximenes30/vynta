import assert from 'node:assert/strict'
import { HOLIDAY_OFFER, PLANS, PROMO_FIRST_MONTH, currentPromo, isHolidaySeason } from '../lib/plans'

const DAY = 24 * 60 * 60 * 1000

type Isolated = (entry: string, mocks: Record<string, string>) => Promise<any>

/** Offer window and access granted per checkout type. Uses the real activation code with an in-memory account. */
export async function checkPromo(isolated: Isolated) {
  const end = Date.parse(HOLIDAY_OFFER.endsAt)
  assert(isHolidaySeason(end), 'special is on until the last second of 31/12 in Brasília')
  assert(!isHolidaySeason(end + 1000), 'special ends at midnight')
  assert(!isHolidaySeason(Date.parse(HOLIDAY_OFFER.startsAt) - 1))
  assert.equal(currentPromo(end).priceCents, HOLIDAY_OFFER.priceCents)
  assert.equal(currentPromo(end + 1000).priceCents, PROMO_FIRST_MONTH.priceCents, 'first-month offer returns afterwards')
  assert(HOLIDAY_OFFER.priceCents < PLANS.pro.priceCents * HOLIDAY_OFFER.months, 'special is cheaper than the regular plan')

  const g = globalThis as any
  const service = await isolated('services/subscription.service.ts', {
    '@/services/push.service': 'export const notifyAdminsApprovedSale = async () => {}',
    '@/lib/prisma': `export const prisma = {
      paymentTransaction: {
        findFirst: async () => null,
        findUnique: async () => ({ id: 'tx', status: 'PENDING', rawStatus: globalThis.__promo.rawStatus }),
        update: async () => ({}),
      },
      user: {
        findUnique: async () => globalThis.__promo.user,
        update: async ({ data }) => { Object.assign(globalThis.__promo.saved, data); return { email: 'a@vynta.test', name: 'A', subscriptionStartDate: new Date(), ...data } },
      },
      $transaction: async (ops) => Promise.all(ops),
    }`,
  })
  const activate = async (rawStatus: string, user: Record<string, unknown>) => {
    g.__promo = { rawStatus, user, saved: {} }
    const now = Date.now()
    await service.activateRecurringSubscription({ userId: 'u', tier: 'pro', subscriptionId: 'sub_1', chargeId: 'bill_1', checkoutId: 'bill_1', amountCents: 1 })
    return { days: Math.round((g.__promo.saved.subscriptionEndDate.getTime() - now) / DAY), id: g.__promo.saved.subscriptionId }
  }
  const trial = { plan: 'FREE_TRIAL', subscriptionExpiresAt: new Date(Date.now() + 5 * DAY), subscriptionId: null, subscriptionEndDate: null }
  const expired = { ...trial, subscriptionExpiresAt: new Date(Date.now() - 2 * DAY) }

  assert.deepEqual(await activate(service.HOLIDAY_CHECKOUT_STATUS, trial), { days: HOLIDAY_OFFER.accessDays + 5, id: 'promo_bill_1' }, 'special keeps the trial days left')
  assert.equal((await activate(service.HOLIDAY_CHECKOUT_STATUS, expired)).days, HOLIDAY_OFFER.accessDays)
  assert.equal((await activate(service.PROMO_CHECKOUT_STATUS, trial)).days, PROMO_FIRST_MONTH.accessDays, 'first-month offer is unchanged')
  assert.deepEqual(await activate('subscription_checkout_created', trial), { days: PLANS.pro.accessDays + 7, id: 'sub_1' }, 'regular plan is unchanged')
}
