import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getSession } from '@/lib/auth'
import { featureAccessDenied } from '@/lib/featureAccess'
import { getUserCategories, createCategory, seedDefaultCategories } from '@/services/category.service'

const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(40),
  icon: z.string().trim().min(1).max(40),
  color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/),
})

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const denied = featureAccessDenied(session, 'finance')
  if (denied) return denied

  await seedDefaultCategories()

  const { defaults, custom } = await getUserCategories(session.userId)

  return NextResponse.json({ categories: [...defaults, ...custom] })
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const denied = featureAccessDenied(session, 'finance')
  if (denied) return denied

  const parsed = createCategorySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Missing fields' }, { status: 400 })
  }
  const { name, icon, color } = parsed.data

  try {
    const category = await createCategory({
      name,
      icon,
      color,
      userId: session.userId,
    })

    return NextResponse.json({ success: true, category })
  } catch {
    return NextResponse.json({ error: 'Failed to create category' }, { status: 500 })
  }
}
