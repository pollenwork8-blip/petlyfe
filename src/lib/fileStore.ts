import { supabase } from './supabase'
import type { FileData } from '../types'

/**
 * Photos and documents live in Supabase Storage, not inside the account JSON.
 * Images go to a public bucket (a feed photo is public anyway) so every screen
 * can show one with a plain URL. Documents go to a private bucket: the app asks
 * for a short-lived signed link when it needs to show one.
 *
 * An upload needs a signed-in account. Offline, or before sign-in, the caller
 * keeps the base64 copy instead, so the app still works without a network.
 */
const MEDIA_BUCKET = 'pet-media'
const DOC_BUCKET = 'pet-docs'

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
}

const extensionOf = (name: string, type: string): string =>
  EXT[type] ?? (name.split('.').pop() ?? 'bin').toLowerCase().slice(0, 5)

async function userId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession()
  return data.session?.user.id ?? null
}

function objectName(id: string, name: string, type: string): string {
  const unique = Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
  return id + '/' + unique + '.' + extensionOf(name, type)
}

/** Upload a compressed image and return it with the public URL in `data`. */
export async function uploadImage(dataUrl: string, name: string): Promise<FileData> {
  try {
    const id = await userId()
    if (!id) return null
    const blob = await (await fetch(dataUrl)).blob()
    const type = blob.type || 'image/jpeg'
    const path = objectName(id, name, type)
    const { error } = await supabase.storage
      .from(MEDIA_BUCKET)
      .upload(path, blob, { contentType: type, upsert: false })
    if (error) return null
    const { data } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(path)
    return { name, type, data: data.publicUrl }
  } catch {
    return null
  }
}

/** Upload a PDF or other document to the private bucket; `data` stays empty. */
export async function uploadDocument(file: File): Promise<FileData> {
  try {
    const id = await userId()
    if (!id) return null
    const path = objectName(id, file.name, file.type)
    const { error } = await supabase.storage
      .from(DOC_BUCKET)
      .upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false })
    if (error) return null
    return { name: file.name, type: file.type || 'application/octet-stream', data: '', path }
  } catch {
    return null
  }
}

const cache = new Map<string, { url: string; until: number }>()

/** A URL the browser can open for this file, or null while it is being made. */
export async function fileUrl(file: FileData): Promise<string | null> {
  if (!file) return null
  if (!file.path) return file.data || null
  const hit = cache.get(file.path)
  if (hit && hit.until > Date.now()) return hit.url
  try {
    const { data, error } = await supabase.storage
      .from(DOC_BUCKET)
      .createSignedUrl(file.path, 3600)
    if (error || !data?.signedUrl) return null
    cache.set(file.path, { url: data.signedUrl, until: Date.now() + 3000 * 1000 })
    return data.signedUrl
  } catch {
    return null
  }
}

/** True when the file sits in the file store rather than in the saved record. */
export const isStored = (file: FileData): boolean => Boolean(file?.path)
