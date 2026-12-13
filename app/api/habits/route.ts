import { offlineRecordId } from '@/lib/offlineMutation'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getSession } from '@/lib/auth'
import { featureAccessDenied } from '@/lib/featureAccess'
import { getHabitsByUser, createHabit } from '@/services/habit.service'

const createHabitSchema = z.object({
  title: z.string().min(1, 'Title is required').max(60),
  description: z.string().max(200).optional(),
  icon: z.string().min(1),
  color: z.string().min(1),
})

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const denied = featureAccessDenied(session, 'habits')
  if (denied) return denied

  const habits = await getHabitsByUser(session.userId)
  return NextResponse.json({ habits })
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const denied = featureAccessDenied(session, 'habits')
  if (denied) return denied

  try {
    const body = await request.json()
    const data = createHabitSchema.parse(body)
    const habit = await createHabit(session.userId, data, offlineRecordId(request, session.userId))
    return NextResponse.json({ habit }, { status: 201 })
  } catch (error: any) {
    const message =
      error instanceof z.ZodError
        ? error.issues[0]?.message ?? 'Invalid input'
        : error.message ?? 'Something went wrong'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
