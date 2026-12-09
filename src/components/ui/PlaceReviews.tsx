import { useState, type FormEvent } from 'react'
import { Button } from './Button'
import { Stars } from './Stars'
import { Note } from './Tag'
import { Icon } from '../../lib/icons'
import { useToast } from './Toast'
import {
  ratingSummary,
  removeMyReview,
  saveMyReview,
  setMyVote,
  usePlaceBoard,
} from '../../lib/placeReviews'
import { timeAgo } from '../../lib/format'

const MAX_REVIEW = 400

type VotesProps = { placeId: string; placeName: string }

/** Up or down, one per account, shared with everyone else who opens the place. */
export function PlaceVotes({ placeId, placeName }: VotesProps) {
  const board = usePlaceBoard()
  const { notify } = useToast()
  const tally = board.votes[placeId] ?? { up: 0, down: 0, mine: 0 as const }

  const vote = async (value: 1 | -1) => {
    const result = await setMyVote(placeId, value)
    if (result === 'signed-out') notify('Sign in to vote on places')
    else if (result === 'failed') notify('Could not save your vote — check your connection')
  }

  return (
    <div className="place-votes">
      <span className="place-votes-q">Would you go back?</span>
      <div className="place-vote-group">
        <button
          type="button"
          className={tally.mine === 1 ? 'place-vote on' : 'place-vote'}
          aria-pressed={tally.mine === 1}
          aria-label={'Recommend ' + placeName}
          onClick={() => void vote(1)}
        >
          <Icon name="thumbUp" size={13} />
          {tally.up}
        </button>
        <button
          type="button"
          className={tally.mine === -1 ? 'place-vote on' : 'place-vote'}
          aria-pressed={tally.mine === -1}
          aria-label={'Do not recommend ' + placeName}
          onClick={() => void vote(-1)}
        >
          <Icon name="thumbDown" size={13} />
          {tally.down}
        </button>
      </div>
    </div>
  )
}

type PlaceReviewsProps = {
  placeId: string
  placeName: string
  author: string
}

/** One review per account per place; posting again replaces the earlier one. */
export function PlaceReviews({ placeId, placeName, author }: PlaceReviewsProps) {
  const board = usePlaceBoard()
  const { notify } = useToast()
  const list = board.reviews[placeId] ?? []
  const mine = list.find((review) => review.userId === board.userId)
  const { avg, count } = ratingSummary(list)

  const [editing, setEditing] = useState(false)
  const [rating, setRating] = useState(0)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)

  const start = () => {
    setRating(mine?.rating ?? 0)
    setText(mine?.text ?? '')
    setEditing(true)
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!rating || busy) return
    setBusy(true)
    const result = await saveMyReview({
      placeId,
      rating,
      text: text.trim().slice(0, MAX_REVIEW),
      author,
    })
    setBusy(false)
    if (result === 'signed-out') {
      notify('Sign in to leave a review')
      return
    }
    if (result === 'failed') {
      notify('Could not post your review — check your connection')
      return
    }
    setEditing(false)
    notify(mine ? 'Review updated' : 'Review posted to ' + placeName)
  }

  const remove = async () => {
    setEditing(false)
    const result = await removeMyReview(placeId)
    if (result === 'failed') notify('Could not remove your review — check your connection')
    else if (result === 'saved') notify('Review removed')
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
        {!editing && board.userId && (
          <Button variant="ghost" type="button" onClick={start}>
            {mine ? 'Edit your review' : 'Write a review'}
          </Button>
        )}
      </div>

      {editing && (
        <form className="review-form" onSubmit={(event) => void submit(event)}>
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
              <Button type="submit" disabled={!rating || busy}>
                {mine ? 'Update' : 'Post'} review
              </Button>
            </span>
          </div>
        </form>
      )}

      {!board.ready ? (
        <Note>Loading reviews…</Note>
      ) : list.length === 0 ? (
        <Note>No reviews yet.</Note>
      ) : (
        <div className="review-list">
          {list.map((review) => (
            <div className="review" key={review.id}>
              <div className="row">
                <b>
                  {review.author}
                  {review.userId === board.userId ? ' (you)' : ''}
                </b>
                <Note>{timeAgo(review.t)}</Note>
              </div>
              <div className="review-stars">
                <Stars value={review.rating} size={11} />
              </div>
              {review.text && <p>{review.text}</p>}
              {review.userId === board.userId && (
                <button type="button" className="link-btn" onClick={() => void remove()}>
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
