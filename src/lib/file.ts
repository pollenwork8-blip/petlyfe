import type { FileData } from '../types'

export async function readFile(file: File | null | undefined): Promise<FileData> {
  if (!file || !file.size) return null
  if (file.size > 1_500_000) {
    alert('Please choose a file under 1.5 MB.')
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

export async function readImage(file: File | null | undefined, max = 512): Promise<FileData> {
  if (!file || !file.size) return null
  if (!file.type.startsWith('image/')) {
    alert('Please choose an image file.')
    return null
  }
  if (file.size > 8_000_000) {
    alert('Please choose an image under 8 MB.')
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
    const scale = Math.min(1, max / Math.max(image.width, image.height))
    const width = Math.max(1, Math.round(image.width * scale))
    const height = Math.max(1, Math.round(image.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return { name: file.name, type: file.type, data: dataUrl }
    context.drawImage(image, 0, 0, width, height)
    return { name: file.name, type: 'image/jpeg', data: canvas.toDataURL('image/jpeg', 0.86) }
  } catch {
    return { name: file.name, type: file.type, data: dataUrl }
  }
}
