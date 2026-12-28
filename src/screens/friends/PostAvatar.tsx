import { useEffect, useState } from 'react'

type PostAvatarProps = {
  /** The Friends handle, used for the initial when there is no photo. */
  name: string
  /** The member's profile picture, else the pet's photo carried by the post. */
  photo?: string | null
  /** Smaller size for comments and comment forms. */
  sm?: boolean
}

/** A circular author avatar: the profile picture, else a pet photo, else the initial. */
export function PostAvatar({ name, photo, sm = false }: PostAvatarProps) {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [photo])

  const initial = name.trim().charAt(0).toUpperCase() || '?'
  return (
    <span className={sm ? 'fb-av sm' : 'fb-av'} aria-hidden="true">
      {photo && !failed ? (
        <img src={photo} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
      ) : (
        initial
      )}
    </span>
  )
}
