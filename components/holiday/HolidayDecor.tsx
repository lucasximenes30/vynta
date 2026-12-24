'use client'

import { useHolidaySeason } from './useHolidaySeason'

// Fixed values (no Math.random) keep server and client HTML identical.
const FLAKES = Array.from({ length: 26 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  size: 3 + ((i * 7) % 5),
  duration: 11 + ((i * 5) % 10),
  delay: -((i * 13) % 20),
  drift: ((i * 17) % 60) - 30,
  opacity: 0.35 + ((i * 3) % 5) / 10,
}))

const BULBS = ['#c8e88b', '#f0705a', '#ada6ce', '#f7f8f2']

/** Year-end snow and string lights. Purely decorative: ignores the pointer and stops with reduced motion. */
export default function HolidayDecor({ initial, snow = true, lights = true, className = '' }: {
  initial: boolean
  snow?: boolean
  lights?: boolean
  className?: string
}) {
  if (!useHolidaySeason(initial)) return null

  return (
    <div aria-hidden className={`pointer-events-none overflow-hidden ${className}`}>
      {lights && (
        <div className="holiday-lights">
          {Array.from({ length: 28 }, (_, i) => (
            <span key={i} style={{ color: BULBS[i % BULBS.length], animationDelay: `${(i % 4) * 0.45}s`, marginTop: `${[4, 10, 13, 10][i % 4]}px` }} />
          ))}
        </div>
      )}
      {snow && FLAKES.map((f, i) => (
        <span
          key={i}
          className="holiday-flake"
          style={{
            left: `${f.left}%`, width: f.size, height: f.size, opacity: f.opacity,
            animationDuration: `${f.duration}s`, animationDelay: `${f.delay}s`,
            ['--drift' as string]: `${f.drift}px`,
          }}
        />
      ))}
    </div>
  )
}
