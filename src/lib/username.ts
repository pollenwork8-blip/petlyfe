/** Pet Friends handles: start with a letter, then letters, digits or underscores. */
export const USERNAME_PATTERN = /^[a-z][a-z0-9_]{2,19}$/

export const USERNAME_HINT = 'Start with a letter. 3–20 letters, numbers or underscores.'

export const normalizeUsername = (value: string): string =>
  value.trim().replace(/^@+/, '').toLowerCase()
