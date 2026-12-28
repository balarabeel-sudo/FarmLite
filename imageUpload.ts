import { supabase } from './supabaseClient'

export type MediaFolder = 'avatars' | 'covers' | 'logos' | 'gallery' | 'listings' | 'posts' | 'equipment' | 'companies' | 'communities' | 'company-logos' | 'company-covers' | 'company-gallery' | 'ads' | 'disputes' | 'notifications'

const MAX_SIDE: Record<MediaFolder, number> = {
  avatars: 600,
  covers: 1800,
  logos: 600,
  gallery: 1600,
  listings: 1600,
  posts: 1600,
  equipment: 1600,
  companies: 1600,
  communities: 1600,
  'company-logos': 600,
  'company-covers': 1800,
  'company-gallery': 1600,
  ads: 1600,
  disputes: 1600,
  notifications: 1200,
}

// Shrinks a photo on the phone before upload (saves data and storage).
export async function compressImage(file: File, maxSide: number, quality = 0.82, type = 'image/webp'): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * scale)
  const h = Math.round(bitmap.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not process this image.')
  // JPEG has no transparency, so paint a white background first
  if (type === 'image/jpeg') {
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, w, h)
  }
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close?.()
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not process this image.'))),
      type,
      quality,
    )
  })
}

// Uploads one image to the public "media" bucket under {user_id}/{folder}/...
// and returns its public URL. The first path segment must be the user's id
// (the storage policies check that).
export async function uploadMedia(file: File, folder: MediaFolder): Promise<string> {
  const { data: auth } = await supabase.auth.getUser()
  const user = auth.user
  if (!user) throw new Error('Please log in first.')
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.')

  // Email photos are saved as JPEG because some email apps cannot show WebP
  const blob = await compressImage(file, MAX_SIDE[folder] ?? 1600, 0.82, folder === 'notifications' ? 'image/jpeg' : 'image/webp')
  const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/jpeg' ? 'jpg' : 'webp'
  const path = `${user.id}/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`

  const { error } = await supabase.storage.from('media').upload(path, blob, {
    contentType: blob.type,
    cacheControl: '31536000',
    upsert: false,
  })
  if (error) throw new Error('Photo upload failed. Check your connection and try again.')

  return supabase.storage.from('media').getPublicUrl(path).data.publicUrl
}

// Uploads a document (registration certificate: an image photo or a PDF) as-is, no compression.
export async function uploadDocument(file: File, folder: 'documents'): Promise<string> {
  const { data: auth } = await supabase.auth.getUser()
  const user = auth.user
  if (!user) throw new Error('Please log in first.')
  const okType = file.type.startsWith('image/') || file.type === 'application/pdf'
  if (!okType) throw new Error('Please choose an image or a PDF file.')
  if (file.size > 8 * 1024 * 1024) throw new Error('File is too large. Please keep it under 8MB.')

  const ext = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${user.id}/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`

  const { error } = await supabase.storage.from('media').upload(path, file, {
    contentType: file.type,
    cacheControl: '31536000',
    upsert: false,
  })
  if (error) throw new Error('Document upload failed. Check your connection and try again.')

  return supabase.storage.from('media').getPublicUrl(path).data.publicUrl
}
