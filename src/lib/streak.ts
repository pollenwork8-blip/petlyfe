import type { LogEntry } from '../types'
import { ymd } from './format'

/** Each week gets two rest days, so a missed day does not end a streak by surprise. */
export const REST_DAYS_PER_WEEK = 2

export type CareStreak = {
  /** Care days in the current gentle streak. */
  careDays: number
  /** Rest days still open this week for the current streak. */
  restDaysLeft: number
  todayLogged: boolean
  active: boolean
}

const startOfDay = (date: Date): Date => {
  const day = new Date(date)
  day.setHours(0, 0, 0, 0)
  return day
}

const shiftDay = (date: Date, days: number): Date => {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

const dayKey = (date: Date): string => ymd(date)

const mondayOf = (date: Date): Date => shiftDay(startOfDay(date), -((date.getDay() + 6) % 7))

const weekKey = (date: Date): string => dayKey(mondayOf(date))

/**
 * A gentle daily care streak. It counts care days in a row, starting from today
 * when care is logged today, or from yesterday while today is still open.
 * Missed days use that week's two rest days; a third missed day in one week
 * ends the run without any penalty, and a fresh start is one care log away.
 */
export function careStreak(log: LogEntry[], now = new Date()): CareStreak {
  const care = new Set<string>()
  for (const entry of log) {
    const when = new Date(entry.t)
    if (!Number.isNaN(when.getTime())) care.add(dayKey(when))
  }

  const today = startOfDay(now)
  const todayLogged = care.has(dayKey(today))

  const missedByWeek = new Map<string, number>()
  let careDays = 0
  let earliestCare: Date | null = null
  let day = todayLogged ? today : shiftDay(today, -1)

  for (let steps = 0; steps < 1000; steps++) {
    const key = dayKey(day)
    if (care.has(key)) {
      careDays += 1
      earliestCare = day
    } else {
      const week = weekKey(day)
      const missed = (missedByWeek.get(week) ?? 0) + 1
      if (missed > REST_DAYS_PER_WEEK) break
      missedByWeek.set(week, missed)
    }
    day = shiftDay(day, -1)
  }

  // Rest days left this week: only missed days inside the current streak count,
  // so a fresh start is never greeted with used-up rest days.
  let restDaysLeft = REST_DAYS_PER_WEEK
  if (careDays > 0 && earliestCare) {
    const monday = mondayOf(today)
    const from = earliestCare > monday ? earliestCare : monday
    let missed = 0
    for (let cursor = from; cursor < today; cursor = shiftDay(cursor, 1)) {
      if (!care.has(dayKey(cursor))) missed += 1
    }
    restDaysLeft = Math.max(0, REST_DAYS_PER_WEEK - missed)
  }

  return {
    careDays,
    restDaysLeft,
    todayLogged,
    active: careDays > 0,
  }
}
