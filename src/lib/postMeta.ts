/** The most text one post or comment can hold. */
export const MAX_POST = 500
export const MAX_REPLY = 280
/** The most text a place label can hold. */
export const MAX_PLACE = 60

/** Feelings a person can add to a post. The label is what gets stored. */
export const FEELINGS = [
  { label: 'Happy', emoji: '😊' },
  { label: 'Loved', emoji: '🥰' },
  { label: 'Playful', emoji: '🐾' },
  { label: 'Excited', emoji: '🤩' },
  { label: 'Celebrating', emoji: '🎉' },
  { label: 'Grateful', emoji: '💚' },
  { label: 'Relaxed', emoji: '😌' },
  { label: 'Sleepy', emoji: '😴' },
  { label: 'Unwell', emoji: '🤒' },
  { label: 'Missing you', emoji: '💛' },
] as const

/** The emoji that goes with a stored feeling, or nothing for an older value. */
export const feelingEmoji = (feeling: string): string =>
  FEELINGS.find((item) => item.label === feeling)?.emoji ?? ''
