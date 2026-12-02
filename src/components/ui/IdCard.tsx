import { useEffect, useRef, useState } from 'react'
import { Button } from './Button'
import { Card } from './Card'
import { Note } from './Tag'
import { useToast } from './Toast'
import { cardPdf, drawIdCard, idCardFileName, saveBlob } from '../../lib/idCard'
import { ImageViewer } from './ImageViewer'
import { usePet } from '../../store/PetStore'

export function IdCard() {
  const { state } = usePet()
  const { notify } = useToast()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [busy, setBusy] = useState<'jpg' | 'pdf' | null>(null)
  const [full, setFull] = useState<string | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    void drawIdCard(canvas, state.pet, state.acct).catch(() => {
      /* preview is best-effort; downloads re-render */
    })
  }, [state.pet, state.acct])

  const download = async (kind: 'jpg' | 'pdf') => {
    const canvas = canvasRef.current
    if (!canvas || busy) return
    setBusy(kind)
    try {
      await drawIdCard(canvas, state.pet, state.acct)
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.92),
      )
      if (!blob) {
        notify('Could not build the card image')
        return
      }
      const name = idCardFileName(state.pet)
      if (kind === 'jpg') {
        saveBlob(blob, name + '.jpg')
        notify('JPG downloaded')
      } else {
        const bytes = new Uint8Array(await blob.arrayBuffer())
        saveBlob(cardPdf(bytes, canvas.width, canvas.height), name + '.pdf')
        notify('PDF downloaded')
      }
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card>
      <div className="k">Pet identity card</div>
      <button
        type="button"
        className="id-preview"
        onClick={() => setFull(canvasRef.current?.toDataURL('image/jpeg', 0.94) ?? null)}
        aria-label={'View the identity card for ' + state.pet.name + ' full size'}
      >
        <canvas
          ref={canvasRef}
          aria-label={'Identity card for ' + state.pet.name}
          role="img"
          className="id-canvas"
        />
      </button>
      <div className="row" style={{ marginTop: 10 }}>
        <Button type="button" disabled={busy !== null} onClick={() => void download('jpg')}>
          {busy === 'jpg' ? 'Preparing…' : 'Download JPG'}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={busy !== null}
          onClick={() => void download('pdf')}
        >
          {busy === 'pdf' ? 'Preparing…' : 'Download PDF'}
        </Button>
      </div>
      <Note>
        The microchip number is printed exactly as entered, so a vet or shelter can match it. This is a
        local document, not an official registry ID.
      </Note>
      <ImageViewer
        src={full}
        alt={'Identity card for ' + state.pet.name}
        onClose={() => setFull(null)}
      />
    </Card>
  )
}
