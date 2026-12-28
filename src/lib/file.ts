import type { FileData } from '../types'
import { uploadDocument, uploadImage } from './fileStore'
import { careActive } from './plus'

/** The largest file we still keep in the browser when the upload fails. */
const LOCAL_FILE = 700_000

export async function readFile(file: File | null | undefined): Promise<FileData> {
  if (!file || !file.size) return null
  if (file.size > 10_000_000) {
    alert('Please choose a file under 10 MB.')
    return null
  }
  // Cloud files are part of PetLyfe Care. Without it, the file stays on this phone.
  const care = await careActive()
  if (care) {
    const stored = await uploadDocument(file)
    if (stored) return stored
  }
  if (file.size > LOCAL_FILE) {
    alert(
      care
        ? 'The upload did not go through. Choose a file under 700 KB to keep it on this device.'
        : 'Choose a file under 700 KB to keep it on this phone, or use PetLyfe Care to save files up to 10 MB in the cloud.',
    )
    return null
  }
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve({ name: file.name, type: file.type, data: String(reader.result) })
    reader.readAsDataURL(file)
  })
}

export const formText = (data: FormData, key: string): string => String(data.get(key) ?? '').trim()

export const formFile = (data: FormData, key: string): File | null => {
  const value = data.get(key)
  return value instanceof File && value.size > 0 ? value : null
}

/**
 * Read, crop and shrink one profile picture to a small square JPEG data
 * address (160 × 160). Profile pictures are free, so this never waits for
 * Care and never uploads to the Care file store.
 */
export async function readAvatar(file: File | null | undefined): Promise<string | null> {
  if (!file || !file.size) return null
  if (!file.type.startsWith('image/')) {
    alert('Please choose an image file.')
    return null
  }
  if (file.size > 12_000_000) {
    alert('Please choose an image under 12 MB.')
    return null
  }
  const dataUrl = await new Promise<string | null>((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => resolve(null)
    reader.readAsDataURL(file)
  })
  if (!dataUrl) return null
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('unreadable image'))
      img.src = dataUrl
    })
    const side = Math.min(image.width, image.height)
    if (!side) return null
    const size = 160
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const context = canvas.getContext('2d')
    if (!context) return null
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, size, size)
    context.drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      size,
      size,
    )
    const out = canvas.toDataURL('image/jpeg', 0.82)
    return out.startsWith('data:image/jpeg;base64,') && out.length <= 120000 ? out : null
  } catch {
    return null
  }
}

/**
 * Read and shrink one image. With PetLyfe Care it goes to cloud storage.
 * Without Care, or when the upload fails, the copy stays on this device.
 */
export async function readImage(file: File | null | undefined, max = 512): Promise<FileData> {
  if (!file || !file.size) return null
  if (!file.type.startsWith('image/')) {
    alert('Please choose an image file.')
    return null
  }
  if (file.size > 12_000_000) {
    alert('Please choose an image under 12 MB.')
    return null
  }

  const dataUrl = await new Promise<string | null>((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => resolve(null)
    reader.readAsDataURL(file)
  })
  if (!dataUrl) return null

  let small: { type: string; data: string } = { type: file.type, data: dataUrl }
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('unreadable image'))
      img.src = dataUrl
    })
    const scale = Math.min(1, max / Math.max(image.width, image.height))
    const width = Math.max(1, Math.round(image.width * scale))
    const height = Math.max(1, Math.round(image.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (context) {
      context.drawImage(image, 0, 0, width, height)
      small = { type: 'image/jpeg', data: canvas.toDataURL('image/jpeg', 0.86) }
    }
  } catch {
    /* keep the original image */
  }

  if (await careActive()) {
    const stored = await uploadImage(small.data, file.name)
    if (stored) return stored
  }
  // Without Care, or the upload failed: the copy stays on this phone.
  return { name: file.name, type: small.type, data: small.data }
}
