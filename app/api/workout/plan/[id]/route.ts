import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { featureAccessDenied } from '@/lib/featureAccess'
import { deleteWorkoutPlan } from '@/services/workoutPlan.service'

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const denied = featureAccessDenied(session, 'workout')
  if (denied) return denied

  const { id } = await params

  try {
    await deleteWorkoutPlan(id, session.userId)
    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Plano não encontrado'
    return NextResponse.json({ error: message }, { status: 404 })
  }
}
