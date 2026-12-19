import { useCallback } from 'react'
import { useToast } from '../components/ui/Toast'
import { usePet } from '../store/PetStore'
import type { LogEntry, WeekTask } from '../types'
import { careReaction } from './careLog'
import { petName } from './pet'

/** The log holds enough days to look back through, not only this morning. */
export const LOG_LIMIT = 200

/** Monday first, the weekday the weekly plan uses: 0 is Monday, 6 is Sunday. */
export const dayIndex = (date: Date): number => (date.getDay() + 6) % 7

/** A tick belongs to the day it was earned: yesterday's tap is not today's. */
export const sameDay = (iso: string, now = new Date()): boolean =>
  new Date(iso).toDateString() === now.toDateString()

/** The tasks on today's plan, in the owner's own words. */
export const tasksForDay = (tasks: WeekTask[], now = new Date()): WeekTask[] =>
  tasks.filter((task) => task.day === dayIndex(now))

/** True once any entry for this task is logged today. */
export const loggedTaskToday = (entries: LogEntry[], id: number, now = new Date()): boolean =>
  entries.some((entry) => entry.task === id && sameDay(entry.t, now))

/** The newest entry for one task today, so a row can show when it was logged. */
export const latestTaskToday = (
  entries: LogEntry[],
  id: number,
  now = new Date(),
): LogEntry | null =>
  entries.reduce<LogEntry | null>(
    (newest, entry) =>
      entry.task === id && sameDay(entry.t, now) && (!newest || entry.t > newest.t) ? entry : newest,
    null,
  )

/** One care tick, ready to go into the log. */
export const newCareTick = (task: WeekTask, who: string): LogEntry => ({
  t: new Date().toISOString(),
  who,
  what: task.what,
  task: task.id,
})

/** Put a tick at the top of the log, keeping the log at its limit. */
export function addCareTick(draft: { log: LogEntry[] }, entry: LogEntry): void {
  draft.log.unshift(entry)
  draft.log = draft.log.slice(0, LOG_LIMIT)
}

/** Take back one tick, by the entry the tick made. */
export function removeCareTick(draft: { log: LogEntry[] }, entry: LogEntry): void {
  const index = draft.log.findIndex(
    (item) => item.t === entry.t && item.what === entry.what && item.task === entry.task,
  )
  if (index >= 0) draft.log.splice(index, 1)
}

/**
 * The one way to tick a care task: put it in the log, say a warm line about
 * the pet, and offer Undo. The Today card, Today's log and the weekly plan all
 * call this, so a tick works the same in every place.
 */
export function useCareTick(): (task: WeekTask) => LogEntry {
  const { state, update } = usePet()
  const { notify } = useToast()
  const who = state.acct.owner.trim() || 'You'
  return useCallback(
    (task: WeekTask): LogEntry => {
      const entry = newCareTick(task, who)
      update((draft) => addCareTick(draft, entry))
      notify(task.what + ' logged. ' + careReaction(petName(state.pet), task.what, state.log.length), {
        label: 'Undo',
        run: () => update((draft) => removeCareTick(draft, entry)),
      })
      return entry
    },
    [notify, state.log.length, state.pet, update, who],
  )
}
