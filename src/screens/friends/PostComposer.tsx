import { useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { useToast } from '../../components/ui/Toast'
import { addForumPost, getCommunity } from '../../lib/community'
import { readImage } from '../../lib/file'
import { Icon } from '../../lib/icons'
import { FEELINGS, MAX_PLACE, MAX_POST, feelingEmoji } from '../../lib/postMeta'
import { usePet } from '../../store/PetStore'
import type { FileData } from '../../types'
import { PostAvatar } from './PostAvatar'

type Picker = 'feeling' | 'place' | null

type PostComposerProps = {
  /** Anchor id, so empty states and buttons can scroll here. */
  id: string
  forumId: string
  /** Shown in the confirmation toast, e.g. Friends or the group name. */
  forumName: string
  username: string
  /** The writer's profile picture, or the pet photo when none is set. */
  petPhoto?: string | null
  /** Text on the closed composer button. */
  prompt: string
  placeholder: string
  /** Who can see the post. */
  audience: string
  ariaLabel: string
  /** Saved places the owner can pick with one tap. */
  places: string[]
  composing: boolean
  onComposingChange: (open: boolean) => void
  /** Text the box starts with, such as the first-run hello. */
  initialText?: string
  /** Runs after the post is saved. */
  onPosted?: () => void
}

/**
 * The post box shared by the Friends timeline and estate groups. It takes text,
 * a photo, a feeling and a place, and shows the writer's profile picture.
 */
export function PostComposer({
  id,
  forumId,
  forumName,
  username,
  petPhoto,
  prompt,
  placeholder,
  audience,
  ariaLabel,
  places,
  composing,
  onComposingChange,
  initialText = '',
  onPosted,
}: PostComposerProps) {
  const { session } = usePet()
  const { notify } = useToast()
  const [text, setText] = useState(initialText)
  const [photo, setPhoto] = useState<FileData>(null)
  const [feeling, setFeeling] = useState('')
  const [place, setPlace] = useState('')
  const [placeDraft, setPlaceDraft] = useState('')
  const [picker, setPicker] = useState<Picker>(null)

  const ideas = Array.from(new Set(places.map((item) => item.trim()).filter(Boolean))).slice(0, 5)

  const choosePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    event.target.value = ''
    const image = await readImage(file, 1024)
    if (!image) return
    setPhoto(image)
  }

  const reset = () => {
    setText('')
    setPhoto(null)
    setFeeling('')
    setPlace('')
    setPlaceDraft('')
    setPicker(null)
  }

  const cancel = () => {
    reset()
    onComposingChange(false)
  }

  const openPlace = () => {
    setPlaceDraft(place)
    setPicker(picker === 'place' ? null : 'place')
  }

  const applyPlace = () => {
    setPlace(placeDraft.trim().replace(/\s+/g, ' ').slice(0, MAX_PLACE))
    setPicker(null)
  }

  const placeKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      applyPlace()
    }
    if (event.key === 'Escape') setPicker(null)
  }

  const post = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const body = text.trim()
    if (!body && !photo) return
    if (!getCommunity().userId) {
      notify('Connect to the internet to post.')
      return
    }
    addForumPost(forumId, {
      author: username,
      email: session ?? '',
      text: body.slice(0, MAX_POST),
      photo,
      feeling: feeling || undefined,
      place: place || undefined,
      petPhoto: petPhoto ?? null,
    })
    reset()
    onComposingChange(false)
    notify('Posted to ' + forumName)
    onPosted?.()
  }

  const nearLimit = text.length > MAX_POST - 50

  return (
    <Card className="fb-composer" id={id}>
      <div className="fb-composer-top">
        <PostAvatar name={username} photo={petPhoto} />
        {!composing ? (
          <button type="button" className="fb-write" onClick={() => onComposingChange(true)}>
            {prompt}
          </button>
        ) : (
          <div className="fb-compose-who">
            Posting as <b>@{username}</b>
          </div>
        )}
      </div>

      {composing && (
        <form onSubmit={post} className="fb-compose">
          <textarea
            autoFocus
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={MAX_POST}
            rows={3}
            placeholder={placeholder}
            aria-label={ariaLabel}
          />

          {photo && (
            <div className="fb-attach">
              <img src={photo.data} alt="Photo attached to your post" decoding="async" />
              <button
                type="button"
                className="fb-attach-x"
                aria-label="Remove photo"
                onClick={() => setPhoto(null)}
              >
                ×
              </button>
            </div>
          )}

          {(feeling || place) && (
            <div className="fb-chosen">
              {feeling && (
                <span className="fb-chip">
                  {feelingEmoji(feeling) && <span aria-hidden="true">{feelingEmoji(feeling)}</span>}
                  {feeling}
                  <button
                    type="button"
                    aria-label={'Remove feeling ' + feeling}
                    onClick={() => setFeeling('')}
                  >
                    ×
                  </button>
                </span>
              )}
              {place && (
                <span className="fb-chip">
                  <Icon name="pin" size={12} />
                  {place}
                  <button
                    type="button"
                    aria-label={'Remove place ' + place}
                    onClick={() => setPlace('')}
                  >
                    ×
                  </button>
                </span>
              )}
            </div>
          )}

          {picker === 'feeling' && (
            <div className="fb-picker" role="group" aria-label="Choose a feeling">
              <div className="fb-picker-head">
                <b>How are you feeling?</b>
                <button type="button" className="fb-picker-x" onClick={() => setPicker(null)}>
                  Close
                </button>
              </div>
              <div className="fb-feelings">
                {FEELINGS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    className="fb-feeling"
                    aria-pressed={feeling === item.label}
                    onClick={() => {
                      setFeeling(feeling === item.label ? '' : item.label)
                      setPicker(null)
                    }}
                  >
                    <span aria-hidden="true">{item.emoji}</span> {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {picker === 'place' && (
            <div className="fb-picker" role="group" aria-label="Add a place">
              <div className="fb-picker-head">
                <b>Where are you?</b>
                <button type="button" className="fb-picker-x" onClick={() => setPicker(null)}>
                  Close
                </button>
              </div>
              <div className="fb-place-row">
                <input
                  autoFocus
                  value={placeDraft}
                  onChange={(event) => setPlaceDraft(event.target.value)}
                  onKeyDown={placeKey}
                  maxLength={MAX_PLACE}
                  placeholder="e.g. Delta Park, Johannesburg"
                  aria-label="Place for your post"
                />
                <Button type="button" onClick={applyPlace}>
                  Add
                </Button>
              </div>
              {ideas.length > 0 && (
                <div className="fb-place-quick">
                  {ideas.map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      className="fb-feeling"
                      onClick={() => {
                        setPlace(idea)
                        setPicker(null)
                      }}
                    >
                      <Icon name="pin" size={12} /> {idea}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="fb-tools">
            <label className="fb-tool fb-tool-photo">
              <Icon name="camera" size={15} /> Photo
              <input type="file" accept="image/*" hidden onChange={choosePhoto} />
            </label>
            <button
              type="button"
              className="fb-tool fb-tool-feel"
              aria-expanded={picker === 'feeling'}
              onClick={() => setPicker(picker === 'feeling' ? null : 'feeling')}
            >
              <Icon name="heart" size={15} /> Feeling
            </button>
            <button
              type="button"
              className="fb-tool fb-tool-place"
              aria-expanded={picker === 'place'}
              onClick={openPlace}
            >
              <Icon name="pin" size={15} /> Place
            </button>
            <span className={nearLimit ? 'fb-count near' : 'fb-count'}>
              {text.length}/{MAX_POST}
            </span>
          </div>

          <div className="fb-compose-foot">
            <span className="note">{audience}</span>
            <span className="fb-compose-btns">
              <Button variant="ghost" type="button" onClick={cancel}>
                Cancel
              </Button>
              <Button type="submit" disabled={!text.trim() && !photo}>
                Post
              </Button>
            </span>
          </div>
        </form>
      )}
    </Card>
  )
}
