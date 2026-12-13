import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getSession } from '@/lib/auth'
import { featureAccessDenied } from '@/lib/featureAccess'
import { prisma } from '@/lib/prisma'
import { enforceRateLimits } from '@/lib/rateLimit'

const updateCategorySchema = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  icon: z.string().trim().min(1).max(40).optional(),
  color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional(),
})

// Default categories (userId null) are shared by every account: they are read-only here.
// Only the owner of a personal category may rename or remove it.
async function ownedCategory(id: string, userId: string) {
  const existing = await prisma.category.findUnique({ where: { id }, select: { id: true, userId: true } })
  if (!existing) return { response: NextResponse.json({ error: 'Categoria não encontrada' }, { status: 404 }) }
  if (existing.userId === null) {
    return { response: NextResponse.json({ error: 'Categorias padrão não podem ser alteradas. Crie uma categoria pessoal.' }, { status: 403 }) }
  }
  if (existing.userId !== userId) return { response: NextResponse.json({ error: 'Categoria não encontrada' }, { status: 404 }) }
  return { category: existing }
}

// PATCH - Update one of the user's own categories
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const denied = featureAccessDenied(session, 'finance')
  if (denied) return denied

  const limited = await enforceRateLimits([{ key: `categories:${session.userId}`, limit: 60, windowSec: 900 }])
  if (limited) return limited

  const { id } = await params
  const owned = await ownedCategory(id, session.userId)
  if (owned.response) return owned.response

  const parsed = updateCategorySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })

  const updated = await prisma.category.update({
    where: { id, userId: session.userId },
    data: parsed.data,
  })

  return NextResponse.json({ success: true, category: updated })
}

// DELETE - Delete one of the user's own categories
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const denied = featureAccessDenied(session, 'finance')
  if (denied) return denied

  const limited = await enforceRateLimits([{ key: `categories:${session.userId}`, limit: 60, windowSec: 900 }])
  if (limited) return limited

  const { id } = await params
  const owned = await ownedCategory(id, session.userId)
  if (owned.response) return owned.response

  await prisma.category.delete({ where: { id, userId: session.userId } })

  return NextResponse.json({ success: true })
}
