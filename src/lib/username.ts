/**
 * Pet Friends handles: start with a letter, then letters, digits or underscores.
 * The database enforces the same rule in `handles_username_format`, so a handle
 * taken here is reserved there too.
 */
export const USERNAME_PATTERN = /^[a-z][a-z0-9_]{2,19}$/

export const USERNAME_HINT = 'Start with a letter. 3–20 letters, numbers or underscores.'

export const normalizeUsername = (value: string): string =>
  value.trim().replace(/^@+/, '').toLowerCase()
