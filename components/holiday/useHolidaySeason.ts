'use client'

import { useEffect, useState } from 'react'
import { isHolidaySeason } from '@/lib/plans'

/**
 * Season flag for client components. Starts from the server's answer (same HTML on hydration) and
 * is re-checked on the device, so a cached page stops showing the special once it ends.
 */
export function useHolidaySeason(initial: boolean): boolean {
  const [active, setActive] = useState(initial)
  useEffect(() => { setActive(isHolidaySeason()) }, [])
  return active
}
