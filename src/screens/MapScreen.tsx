import { useEffect, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Card, Grid, Stat } from '../components/ui/Card'
import { Empty } from '../components/ui/Empty'
import { SectionTitle } from '../components/ui/SectionTitle'
import { Segmented } from '../components/ui/Segmented'
import { Tag } from '../components/ui/Tag'
import { PetIcon } from '../components/ui/PetIcon'
import { petTypeOf } from '../lib/petTypes'
import { Icon } from '../lib/icons'
import { HOME } from '../lib/petPlaces'
import { hasPetProfile, petName } from '../lib/pet'
import { isTrackerActive } from '../lib/tracker'
import { tuyaInfo, tuyaLocation, type TuyaReading } from '../lib/tuya'
import { usePet } from '../store/PetStore'
import type { Tab } from '../types'
import { TodayCard } from './TodayCard'
import { HouseholdLog } from './activity/HouseholdLog'
import { PushPrompt } from './activity/PushPrompt'

const WAYPOINTS = [
  { x: 120, y: 150, n: 'Home' },
  { x: 235, y: 85, n: 'Maple Park' },
  { x: 285, y: 205, n: 'Café Corner' },
  { x: 170, y: 245, n: 'Elm Street' },
]

/** Coordinates of the moving pin, anchored so the Home waypoint sits exactly on HOME. */
function pinCoords(x: number, y: number) {
  return {
    lat: HOME.lat - (y - 150) * 0.00012,
    lon: HOME.lon + (x - 120) * 0.00015,
  }
}

type Metric = 'location' | 'heart' | 'steps' | 'sleep'

const METRICS: { value: Metric; label: string }[] = [
  { value: 'location', label: 'Location' },
  { value: 'heart', label: 'Heart' },
  { value: 'steps', label: 'Steps' },
  { value: 'sleep', label: 'Sleep' },
]

// Sample collar readings for the day; the real stream arrives with a paired tracker.
const HEART_SERIES = [66, 64, 62, 61, 60, 61, 66, 72, 83, 96, 118, 104, 88, 79, 84, 91, 106, 112, 97, 85, 77, 71, 68, 65]
const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const STEPS_WEEK = [5200, 7100, 6100, 8400, 6900, 9300, 6420]
const SLEEP_WEEK = [7.4, 6.8, 7.9, 8.2, 7.1, 8.6, 7.7]

const average = (values: number[]) => Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)

/** Points for the sparkline, flattened into a 320×58 view box. */
function chartPoints(values: number[], height = 58): string {
  const max = Math.max(...values)
  const min = Math.min(...values)
  const span = max - min || 1
  return values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * 320
      const y = height - 4 - ((value - min) / span) * (height - 8)
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
}

const barHeight = (values: number[], value: number): string =>
  Math.max(6, Math.round((value / Math.max(...values)) * 100)) + '%'

function HeartPanel({ bpm }: { bpm: number }) {
  return (
    <div className="metric-panel">
      <Card>
        <div className="metric-top">
          <div className="k with-ic">
            <span className="metric-beat">
              <Icon name="heart" size={12} />
            </span>
            <span>Heart rate</span>
          </div>
          <Tag>Live</Tag>
        </div>
        <div className="metric-figure">
          <b>{bpm}</b>
          <span>bpm</span>
        </div>
        <svg
          className="metric-chart"
          viewBox="0 0 320 58"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <polyline
            points={chartPoints(HEART_SERIES)}
            fill="none"
            stroke="var(--acc)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </Card>
      <Grid>
        <Stat icon="heart" label="Resting" value={Math.min(...HEART_SERIES) + ' bpm'} />
        <Stat icon="heart" label="Average" value={average(HEART_SERIES) + ' bpm'} />
        <Stat icon="clock" label="Active" value="74 min" />
        <Stat icon="shield" label="Peak today" value={Math.max(...HEART_SERIES) + ' bpm'} />
      </Grid>
    </div>
  )
}

function StepsPanel() {
  const steps = 6420
  const goal = 8000
  return (
    <div className="metric-panel">
      <Card>
        <div className="metric-top">
          <div className="k with-ic">
            <Icon name="paw" size={12} />
            <span>Steps today</span>
          </div>
          <Tag>{Math.round((steps / goal) * 100)}% of goal</Tag>
        </div>
        <div className="metric-figure">
          <b>{steps.toLocaleString()}</b>
          <span>steps</span>
        </div>
        <div className="metric-goal">
          <i style={{ width: (steps / goal) * 100 + '%' }} />
        </div>
      </Card>
      <Card>
        <div className="k">Steps this week</div>
        <div className="metric-bars">
          {STEPS_WEEK.map((value, index) => (
            <div
              className={index === STEPS_WEEK.length - 1 ? 'metric-bar on' : 'metric-bar'}
              key={index}
            >
              <i
                style={{
                  height: barHeight(STEPS_WEEK, value),
                  animationDelay: index * 45 + 'ms',
                }}
              />
              <small>{WEEK[index]}</small>
            </div>
          ))}
        </div>
      </Card>
      <Grid>
        <Stat icon="map" label="Distance" value="4.8 km" />
        <Stat icon="clock" label="Active" value="74 min" />
        <Stat icon="paw" label="Walks" value="3" />
        <Stat icon="pin" label="Longest walk" value="1.4 km" />
      </Grid>
    </div>
  )
}

function SleepPanel() {
  return (
    <div className="metric-panel">
      <Card>
        <div className="metric-top">
          <div className="k with-ic">
            <Icon name="moon" size={12} />
            <span>Sleep &amp; rest</span>
          </div>
          <Tag>Last night</Tag>
        </div>
        <div className="metric-figure">
          <b>7 h 40</b>
          <span>asleep</span>
        </div>
        <div className="metric-bars">
          {SLEEP_WEEK.map((value, index) => (
            <div
              className={index === SLEEP_WEEK.length - 1 ? 'metric-bar on' : 'metric-bar'}
              key={index}
            >
              <i
                style={{
                  height: barHeight(SLEEP_WEEK, value),
                  animationDelay: index * 45 + 'ms',
                }}
              />
              <small>{WEEK[index]}</small>
            </div>
          ))}
        </div>
      </Card>
      <Grid>
        <Stat icon="moon" label="Asleep" value="7 h 40" />
        <Stat icon="moon" label="Resting awake" value="2 h 10" />
        <Stat icon="clock" label="7-day average" value="7 h 41" />
        <Stat icon="sparkle" label="Nights at target" value="4 of 7" />
      </Grid>
    </div>
  )
}

type MapScreenProps = {
  onOpenProfile: () => void
  onOpenShop: () => void
  onOpenTab: (tab: Tab) => void
}

export function MapScreen({ onOpenProfile, onOpenTab }: MapScreenProps) {
  const { state } = usePet()
  const ready = hasPetProfile(state.pet)
  // Tracking is the tracker's part of the app: activating the device switches
  // the readings on.
  const activated = isTrackerActive(state.tracker)
  const [at, setAt] = useState(0)
  const [updated, setUpdated] = useState(() => new Date())
  const [metric, setMetric] = useState<Metric>('location')
  const [tuyaReady, setTuyaReady] = useState(false)
  const [tuyaMissing, setTuyaMissing] = useState<string[]>([])
  const [tuyaReading, setTuyaReading] = useState<TuyaReading | null>(null)
  const [tuyaError, setTuyaError] = useState<string | null>(null)
  const [tuyaBusy, setTuyaBusy] = useState(false)
  // An empty log means Activity hasn't been used yet, so the log leads above the
  // tracker. Captured on open, so logging the first entry doesn't move the card
  // out from under the tap. A pet with no profile keeps its log below instead.
  const [emptyOnOpen] = useState(() => state.log.length === 0)
  const logAbove = ready && (!activated || emptyOnOpen)
  const [bpm, setBpm] = useState(88)

  useEffect(() => {
    const id = window.setInterval(() => {
      setAt((prev) => {
        let next = prev
        while (next === prev) next = Math.floor(Math.random() * WAYPOINTS.length)
        return next
      })
      setUpdated(new Date())
    }, 6000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    const id = window.setInterval(() => setBpm(78 + Math.round(Math.random() * 24)), 4000)
    return () => window.clearInterval(id)
  }, [])

  // Simple Tuya test: check readiness, then read the linked tracker once.
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const info = await tuyaInfo()
      if (cancelled || !info) return
      setTuyaReady(info.ready)
      setTuyaMissing(info.missing)
      if (!info.ready) return
      setTuyaBusy(true)
      const result = await tuyaLocation()
      if (cancelled) return
      setTuyaBusy(false)
      if (result.state === 'ok') {
        setTuyaReading(result.reading)
        setTuyaError(null)
      } else if (result.state === 'failed') {
        setTuyaError(result.detail ?? 'could not read the tracker')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const refreshTuya = async () => {
    setTuyaBusy(true)
    const result = await tuyaLocation()
    setTuyaBusy(false)
    if (result.state === 'ok') {
      setTuyaReading(result.reading)
      setTuyaError(null)
    } else if (result.state === 'failed') {
      setTuyaError(result.detail ?? 'could not read the tracker')
    }
  }

  const waypoint = WAYPOINTS[at]
  const location = waypoint.n === 'Home' ? 'At home' : 'Near ' + waypoint.n
  const pin = pinCoords(waypoint.x, waypoint.y)
  const coords = pin.lat.toFixed(4) + ', ' + pin.lon.toFixed(4)
  const battery = 82
  const updatedAt = updated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })


  return (
    <>
      {ready && <TodayCard onOpen={onOpenTab} />}
      {ready && (
        <Card className="tuya-test">
          <div className="metric-top">
            <div className="k with-ic">
              <Icon name="pin" size={12} />
              <span>Tuya tracker (test)</span>
            </div>
            <Tag>{tuyaReady ? 'Ready' : 'Not set up'}</Tag>
          </div>
          {!tuyaReady ? (
            <p className="tuya-missing">
              {tuyaMissing.length
                ? 'Missing: ' + tuyaMissing.join(', ')
                : 'Checking setup...'}
            </p>
          ) : tuyaReading ? (
            <>
              <div className="now-meta">
                <span>{tuyaReading.name || tuyaReading.device_id}</span>
                <span>{tuyaReading.online ? 'Online' : 'Offline'}</span>
                <span>Battery {tuyaReading.battery ?? '—'}%</span>
              </div>
              <div className="now-meta">
                <span>
                  {tuyaReading.lat.toFixed(5)}, {tuyaReading.lon.toFixed(5)}
                </span>
                <span>{tuyaReading.protocol ?? ''}</span>
                <span>
                  Updated{' '}
                  {tuyaReading.report_time
                    ? new Date(tuyaReading.report_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                    : '—'}
                </span>
              </div>
            </>
          ) : tuyaError ? (
            <p className="tuya-missing">{tuyaError}</p>
          ) : (
            <p className="tuya-missing">Reading tracker...</p>
          )}
          {tuyaReady && (
            <Button type="button" onClick={refreshTuya} disabled={tuyaBusy}>
              {tuyaBusy ? 'Reading...' : 'Refresh location'}
            </Button>
          )}
        </Card>
      )}
      <div className="activity-head page-head">
        <SectionTitle>Activity</SectionTitle>
        {ready && (
          <Tag>
            <span className={activated ? 'live-dot' : 'idle-dot'} aria-hidden="true" />
            {activated ? 'Live tracking' : 'Tracker off'}
          </Tag>
        )}
      </div>
      {/* One log, above or below the tracker: without a tracker (or before any
          entry) it leads, because care logging is what works on day one. */}
      {logAbove && <HouseholdLog />}

      {/* After the first care log, ask for phone reminders while push is off. */}
      {ready && state.log.length > 0 && <PushPrompt />}

      {!ready ? (
        <Card className="big">
          <Empty
            icon="paw"
            title="No pet profile yet"
            hint="Add your pet to unlock records, reminders and lost-pet tools."
            action={
              <Button type="button" onClick={onOpenProfile}>
                Add your pet
              </Button>
            }
          />
        </Card>
      ) : !activated ? null : (
        <>
          <SectionTitle>Tracking</SectionTitle>
          <Segmented options={METRICS} value={metric} onChange={setMetric} />
          {metric === 'location' && (
            <>
          <Card className="map">
        <svg viewBox="0 0 360 300" role="img" aria-label="Map of pet location">
          <rect x="200" y="40" width="110" height="90" rx="14" fill="var(--park)" />
          <path d="M0 270 Q120 210 230 250 T360 215 L360 300 L0 300Z" fill="var(--water)" />
          <g stroke="var(--road)" strokeWidth="12" fill="none" strokeLinecap="round">
            <path d="M0 150H360" />
            <path d="M120 0V230" />
            <path d="M285 0V215" />
            <path d="M60 40L330 270" strokeWidth="7" />
          </g>
          <circle
            cx="120"
            cy="150"
            r="52"
            fill="var(--acc)"
            fillOpacity=".12"
            stroke="var(--acc)"
            strokeDasharray="5 4"
          />
          <g
            transform="translate(108,138)"
            fill="none"
            stroke="var(--mute)"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 11l8-7 8 7" />
            <path d="M6.5 10v10h11V10" />
          </g>
          <text x="255" y="70" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--ink)" fillOpacity=".78">
            Maple Park
          </text>
          <text x="285" y="232" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--ink)" fillOpacity=".78">
            Café Corner
          </text>
          <text x="170" y="268" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--ink)" fillOpacity=".78">
            Elm Street
          </text>
          <g
            style={{
              transition: 'transform 2.5s ease',
              transform: `translate(${waypoint.x}px,${waypoint.y}px)`,
            }}
          >
            <circle r="20" fill="var(--acc)" fillOpacity=".22" />
            {state.pet.photo ? (
              <>
                <defs>
                  <clipPath id="pet-pin">
                    <circle r="15" />
                  </clipPath>
                </defs>
                <image
                  href={state.pet.photo.data}
                  x="-15"
                  y="-15"
                  width="30"
                  height="30"
                  clipPath="url(#pet-pin)"
                  preserveAspectRatio="xMidYMid slice"
                />
              </>
            ) : (
              <>
                <circle r="15" fill="var(--acc)" />
                <g transform="translate(-10,-10)" color="var(--acc-ink)">
                  <PetIcon type={petTypeOf(state.pet.emoji)} size={20} />
                </g>
              </>
            )}
          </g>
        </svg>
      </Card>

      <Card className="now">
        {state.pet.photo?.data ? (
          <img
            className="now-avatar"
            src={state.pet.photo.data}
            alt={petName(state.pet)}
          />
        ) : (
          <span className="now-avatar fallback" aria-hidden="true">
            <PetIcon type={petTypeOf(state.pet.emoji)} size={18} />
          </span>
        )}
        <div className="now-body">
          <div className="now-head">
            <div className="now-id">
              <b>{petName(state.pet)}</b>
              <span className="now-where">
                <Icon name="pin" size={11} />
                {location}
              </span>
            </div>
            <span className="now-battery-label" title={'Collar battery ' + battery + '%'}>
              <Icon name="battery" size={13} />
              {battery}%
            </span>
          </div>
          <span className="now-battery" aria-hidden="true">
            <i style={{ width: battery + '%' }} />
          </span>
          <div className="now-meta">
            <span>
              <Icon name="clock" size={11} />
              Updated {updatedAt}
            </span>
            <span>
              <Icon name="map" size={11} />
              {coords}
            </span>
          </div>
        </div>
      </Card>
            </>
          )}
          {metric === 'heart' && <HeartPanel bpm={bpm} />}
          {metric === 'steps' && <StepsPanel />}
          {metric === 'sleep' && <SleepPanel />}
        </>
      )}

      {!logAbove && <HouseholdLog />}
    </>
  )
}
