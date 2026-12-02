import { useState, type FormEvent } from 'react'
import { Button } from './Button'
import { Stars } from './Stars'
import { Note } from './Tag'
import { useToast } from './Toast'
import { addPlaceReview, ratingSummary, removePlaceReview, useCommunity } from '../../lib/community'
import { timeAgo } from '../../lib/format'

const MAX_REVIEW = 400

type PlaceReviewsProps = {
  placeId: string
  placeName: string
  email: string
  author: string
}

/** One person, one review per place; posting again replaces their old review. */
export function PlaceReviews({ placeId, placeName, email, author }: PlaceReviewsProps) {
  const community = useCommunity()
  const { notify } = useToast()
  const list = [...(community.reviews[placeId] ?? [])].sort((a, b) => b.t.localeCompare(a.t))
  const mine = list.find((review) => review.email === email)
  const { avg, count } = ratingSummary(list)

  const [editing, setEditing] = useState(false)
  const [rating, setRating] = useState(0)
  const [text, setText] = useState('')

  const start = () => {
    setRating(mine?.rating ?? 0)
    setText(mine?.text ?? '')
    setEditing(true)
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!rating) return
    addPlaceReview(placeId, { rating, text: text.trim().slice(0, MAX_REVIEW), author, email })
    setEditing(false)
    notify(mine ? 'Review updated' : 'Review posted to ' + placeName)
  }

  const remove = () => {
    removePlaceReview(placeId, email)
    setEditing(false)
    notify('Review removed')
  }

  return (
    <div className="reviews">
      <div className="reviews-head">
        <span className="review-score">
          <Stars value={avg} size={12} />
          <b>{count ? avg.toFixed(1) : 'No reviews'}</b>
          {count > 0 && (
            <small>
              {count} {count === 1 ? 'review' : 'reviews'}
            </small>
          )}
        </span>
        {!editing && (
          <Button variant="ghost" type="button" onClick={start}>
            {mine ? 'Edit your review' : 'Write a review'}
          </Button>
        )}
      </div>

      <div className="review-note">
        <Note>From PetLyfe pet parents in the community — not Google reviews.</Note>
      </div>

      {editing && (
        <form className="review-form" onSubmit={submit}>
          <div className="row">
            <span className="pet-type-label">Your rating</span>
            <Stars value={rating} size={20} onChange={setRating} />
          </div>
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value.slice(0, MAX_REVIEW))}
            rows={3}
            placeholder={'How was it for your pet? Parking, shade, fences, water…'}
            aria-label={'Your review of ' + placeName}
          />
          <div className="row" style={{ marginTop: 5 }}>
            <Note>
              {text.length}/{MAX_REVIEW}
            </Note>
            <span style={{ display: 'flex', gap: 6 }}>
              <Button variant="ghost" type="button" onClick={() => setEditing(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!rating}>
                {mine ? 'Update' : 'Post'} review
              </Button>
            </span>
          </div>
        </form>
      )}

      {list.length === 0 ? (
        <Note>
          No reviews yet. Be the first to say how {placeName} went with your pet.
        </Note>
      ) : (
        <div className="review-list">
          {list.map((review) => (
            <div className="review" key={review.id}>
              <div className="row">
                <b>
                  {review.author}
                  {review.email === email ? ' (you)' : ''}
                </b>
                <Note>{timeAgo(review.t)}</Note>
              </div>
              <div className="review-stars">
                <Stars value={review.rating} size={11} />
              </div>
              {review.text && <p>{review.text}</p>}
              {review.email === email && (
                <button type="button" className="link-btn" onClick={remove}>
                  Delete review
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
