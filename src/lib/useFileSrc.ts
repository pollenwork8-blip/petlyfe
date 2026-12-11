import { useEffect, useState } from 'react'
import { fileUrl } from './fileStore'
import type { FileData } from '../types'

/**
 * The address to show for a saved file. A stored document needs a fresh signed
 * link, so it arrives one render later; an image or an old saved copy already
 * holds its address.
 */
export function useFileSrc(file: FileData): string | null {
  const [src, setSrc] = useState<string | null>(file && !file.path ? file.data : null)

  useEffect(() => {
    let live = true
    if (!file) {
      setSrc(null)
      return
    }
    if (!file.path) {
      setSrc(file.data || null)
      return
    }
    void fileUrl(file).then((url) => {
      if (live) setSrc(url)
    })
    return () => {
      live = false
    }
  }, [file])

  return src
}
