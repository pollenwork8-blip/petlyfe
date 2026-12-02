/**
 * Hand a text file to the browser's downloader. Nothing leaves the device:
 * the URL points at an in-memory blob that is dropped once the save has started.
 */
export function downloadText(filename: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** A filename-safe version of something a person typed. */
export function fileSlug(value: string, fallback = 'petlyfe'): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || fallback
}
