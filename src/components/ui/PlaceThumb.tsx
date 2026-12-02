import { useState } from 'react'

const TILE_ZOOM = 14
const TILE_SIZE = 256
const TILES_PER_SIDE = 3

function tilePosition(lat: number, lon: number, zoom: number) {
  const n = 2 ** zoom
  const x = ((lon + 180) / 360) * n
  const latRad = (lat * Math.PI) / 180
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  return { x, y }
}

/**
 * The tile holding the place, plus its neighbours, so a wide banner is always
 * filled with map. Returns the block and where the place sits inside it.
 */
function tileBlock(x: number, y: number) {
  const tileX = Math.floor(x)
  const tileY = Math.floor(y)
  const tiles: { key: string; src: string }[] = []
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      tiles.push({
        key: dx + ':' + dy,
        src:
          'https://tile.openstreetmap.org/' + TILE_ZOOM + '/' + (tileX + dx) + '/' + (tileY + dy) + '.png',
      })
    }
  }
  const before = Math.floor(TILES_PER_SIDE / 2)
  return {
    tiles,
    left: (x - tileX + before) / TILES_PER_SIDE,
    top: (y - tileY + before) / TILES_PER_SIDE,
  }
}

type PlaceThumbProps = { lat: number; lon: number; className?: string }

const mediaClass = (className?: string) => (className ? 'place-media ' + className : 'place-media')

/** A map preview of a place, sized by its container. */
export function PlaceThumb({ lat, lon, className }: PlaceThumbProps) {
  const { x, y } = tilePosition(lat, lon, TILE_ZOOM)
  const { tiles, left, top } = tileBlock(x, y)

  return (
    <span className={mediaClass(className)} aria-hidden="true">
      <span
        className="place-tiles"
        style={{ transform: `translate(${-left * 100}%, ${-top * 100}%)` }}
      >
        {tiles.map((tile) => (
          <img
            key={tile.key}
            src={tile.src}
            alt=""
            width={TILE_SIZE}
            height={TILE_SIZE}
            loading="lazy"
            decoding="async"
          />
        ))}
      </span>
      <i className="place-dot" />
    </span>
  )
}

type PlaceMediaProps = { lat: number; lon: number; photo?: string; className?: string }

/** A place's featured photo when it has one, otherwise its map preview. */
export function PlaceMedia({ lat, lon, photo, className }: PlaceMediaProps) {
  // A photo that fails to load leaves the map preview in its place instead of a broken image.
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  if (!photo || failedSrc === photo) return <PlaceThumb lat={lat} lon={lon} className={className} />
  return (
    <span className={mediaClass(className)} aria-hidden="true">
      <img
        className="place-photo"
        src={photo}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setFailedSrc(photo)}
      />
    </span>
  )
}
