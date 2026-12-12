/**
 * The admin side of the download count. The list comes from a server function
 * that holds the service key, so a browser never writes to the table.
 */
export type DownloadRow = { created_at: string; platform: string }

/** Every finished install, newest first. Null means the key or the connection failed. */
export async function loadDownloads(adminKey: string): Promise<DownloadRow[] | null> {
  try {
    const response = await fetch('/api/downloads', {
      headers: { 'x-admin-key': adminKey },
      cache: 'no-store',
    })
    if (!response.ok) return null
    return (await response.json()) as DownloadRow[]
  } catch {
    return null
  }
}
