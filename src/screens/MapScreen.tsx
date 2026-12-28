import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Card, Grid, Stat } from '../components/ui/Card'
import { Empty } from '../components/ui/Empty'
import { SectionTitle } from '../components/ui/SectionTitle'
import { Segmented } from '../components/ui/Segmented'
import { Tag } from '../components/ui/Tag'
import { PetIcon } from '../components/ui/PetIcon'
import { petTypeOf } from '../lib/petTypes'
import { Icon } from '../lib/icons'
import { hasPetProfile, petName } from '../lib/pet'
import { TRACKER_ENABLED, isTrackerActive } from '../lib/tracker'
import { tuyaLocation, type TuyaReading } from '../lib/tuya'
import { usePet } from '../store/PetStore'
import type { FlatRecord } from '../lib/records'
import type { Tab } from '../types'
import { TodayCard } from './TodayCard'
import { HouseholdLog } from './activity/HouseholdLog'
import { PushPrompt } from './activity/PushPrompt'

type Metric = 'location' | 'heart' | 'steps' | 'sleep'

const METRICS: { value: Metric; label: string }[] = [
  { value: 'location', label: 'Location' },
  { value: 'heart', label: 'Heart' },
  { value: 'steps', label: 'Steps' },
  { value: 'sleep', label: 'Sleep' },
]

// Sample collar readings for the day; Tuya currently supplies location and
// battery only, so these panels stay marked as samples until the collar
// reports them.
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

/** A plain message for each Tuya failure the app can recover from. */
function problemText(code?: string): string {
  switch (code) {
    case 'location_not_enabled':
      return 'Live location is not switched on for this tracker yet. In Tuya, check that the project has location permission and Device Location Service access.'
    case 'device_not_linked':
      return 'This tracker is not linked to the PetLyfe cloud project. Link its Tuya app account, then try again.'
    case 'no_location':
      return 'No live location yet. The tracker may be switched off or out of signal.'
    case 'no_device':
      return 'No tracker is linked yet. Add the tracker device ID on the server.'
    case 'closed':
      return 'Tracker readings are not set up yet.'
    default:
      return 'Could not read the tracker. Check your connection and try again.'
  }
}

/** Map tiles with a pin on the tracker's real coordinates. */
function mapEmbedUrl(lat: number, lon: number): string {
  const dLat = 0.004
  const dLon = 0.006
  const bbox = [lon - dLon, lat - dLat, lon + dLon, lat + dLat].map((value) => value.toFixed(6)).join(',')
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat.toFixed(6)},${lon.toFixed(6)}`
}

function mapsLink(lat: number, lon: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lon.toFixed(6)}`
}

function updatedText(ms: number | null): string {
  if (!ms) return 'Updated time unknown'
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return 'Updated time unknown'
  const now = new Date()
  const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  if (date.toDateString() === now.toDateString()) return 'Updated ' + time
  const day = date.toLocaleDateString([], { day: 'numeric', month: 'short' })
  return 'Updated ' + day + ', ' + time
}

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
          <Tag>Sample</Tag>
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
          <Tag>Sample · {Math.round((steps / goal) * 100)}% of goal</Tag>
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
          <Tag>Sample · last night</Tag>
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
  /** Open the screen for a due row on the Today card. */
  onOpenRecord: (record: FlatRecord) => void
  /** Slide of Today's log to show first: 0 today, 1 calendar, 2 weekly plan. */
  initialSlide?: number
  /** Show the weekly plan tip guide when Activity opens for a home tip. */
  planGuide?: boolean
  /** Close the weekly plan tip guide. */
  onGuideClose?: () => void
}

export function MapScreen({
  onOpenProfile,
  onOpenTab,
  onOpenRecord,
  initialSlide = 0,
  planGuide = false,
  onGuideClose,
}: MapScreenProps) {
  const { state } = usePet()
  const ready = hasPetProfile(state.pet)
  // Tracking is the tracker's part of the app: activating the device switches
  // the readings on.
  const activated = TRACKER_ENABLED && isTrackerActive(state.tracker)
  const [metric, setMetric] = useState<Metric>('location')
  const [reading, setReading] = useState<TuyaReading | null>(null)
  const [problem, setProblem] = useState<{ code?: string; detail?: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [checked, setChecked] = useState(false)
  const requestSeq = useRef(0)
  // An empty log means Activity hasn't been used yet, so the log leads above the
  // tracker. Captured on open, so logging the first entry doesn't move the card
  // out from under the tap. A pet with no profile keeps its log below instead.
  const [emptyOnOpen] = useState(() => state.log.length === 0)
  const logAbove = ready && (!activated || emptyOnOpen)

  const refresh = useCallback(async () => {
    const seq = ++requestSeq.current
    setBusy(true)
    const result = await tuyaLocation()
    if (seq !== requestSeq.current) return
    setBusy(false)
    setChecked(true)
    if (result.state === 'ok') {
      setReading(result.reading)
      setProblem(null)
    } else if (result.state === 'closed') {
      setProblem({ code: 'closed' })
    } else {
      setProblem({ code: result.code, detail: result.detail })
    }
  }, [])

  // Read once when Activity opens, then keep the location fresh while the app
  // is visible. The interval pauses itself when the tab is in the background.
  useEffect(() => {
    if (!activated) return
    void refresh()
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh()
    }, 30000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
      requestSeq.current += 1
    }
  }, [activated, refresh])

  const live = activated && Boolean(reading) && reading?.online !== false && !problem
  const tagText = !activated
    ? 'Tracker off'
    : reading?.online === false
      ? 'Tracker offline'
      : live
        ? 'Live tracking'
        : 'Tracker on'
  const positionLabel =
    reading?.online === true
      ? 'Live position'
      : reading?.online === false
        ? 'Last known position'
        : 'Latest position'
  const whereLabel =
    reading?.online === true
      ? 'Live location'
      : reading?.online === false
        ? 'Last known location'
        : 'Latest location'
  const battery = reading?.battery ?? null
  const coords = reading ? reading.lat.toFixed(5) + ', ' + reading.lon.toFixed(5) : ''

  return (
    <>
      {ready && <TodayCard onOpen={onOpenTab} onOpenRecord={onOpenRecord} />}
      {ready && TRACKER_ENABLED && (
        <div className="activity-head page-head">
          <Tag>
            <span className={live ? 'live-dot' : 'idle-dot'} aria-hidden="true" />
            {tagText}
          </Tag>
        </div>
      )}
      {/* One log, above or below the tracker: without a tracker (or before any
          entry) it leads, because care logging is what works on day one. */}
      {logAbove && (
        <HouseholdLog
          initialSlide={initialSlide}
          planGuide={planGuide}
          onGuideClose={onGuideClose}
        />
      )}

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
              {reading ? (
                <>
                  <Card className="map tracker-map">
                    <iframe
                      key={coords}
                      src={mapEmbedUrl(reading.lat, reading.lon)}
                      title={'Map showing ' + petName(state.pet) + '’s location'}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                    <div className="tracker-map-foot">
                      <span>
                        <Icon name="pin" size={11} />
                        {positionLabel}
                        {reading.protocol ? ' · ' + reading.protocol : ''}
                      </span>
                      <a
                        href={mapsLink(reading.lat, reading.lon)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open in Maps
                      </a>
                    </div>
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
                            {whereLabel}
                          </span>
                        </div>
                        {battery !== null && (
                          <span className="now-battery-label" title={'Tracker battery ' + battery + '%'}>
                            <Icon name="battery" size={13} />
                            {battery}%
                          </span>
                        )}
                      </div>
                      {battery !== null && (
                        <span className="now-battery" aria-hidden="true">
                          <i style={{ width: battery + '%' }} />
                        </span>
                      )}
                      <div className="now-meta">
                        <span>
                          <Icon name="clock" size={11} />
                          {updatedText(reading.report_time)}
                        </span>
                        <span title={coords}>
                          <Icon name="map" size={11} />
                          {coords}
                        </span>
                      </div>
                    </div>
                  </Card>

                  {problem && (
                    <div className="tracker-warning" role="status">
                      <span>
                        <Icon name="pin" size={12} />
                        Could not refresh. Showing the last known location.
                      </span>
                    </div>
                  )}

                  <div className="tracker-tools">
                    <span className="note">Updates every 30 seconds.</span>
                    <Button
                      variant="ghost"
                      type="button"
                      onClick={() => void refresh()}
                      disabled={busy}
                    >
                      {busy ? 'Refreshing…' : 'Refresh'}
                    </Button>
                  </div>
                </>
              ) : busy || !checked ? (
                <Card className="tracker-state">
                  <div className="tracker-state-ic">
                    <Icon name="pin" size={18} />
                  </div>
                  <b>Finding your tracker…</b>
                  <p>Reading the latest location from Tuya.</p>
                </Card>
              ) : (
                <Card className="tracker-state">
                  <div className="tracker-state-ic">
                    <Icon name="pin" size={18} />
                  </div>
                  <b>Live location isn’t available yet</b>
                  <p>{problemText(problem?.code)}</p>
                  <Button type="button" onClick={() => void refresh()} disabled={busy}>
                    {busy ? 'Trying…' : 'Try again'}
                  </Button>
                  {problem?.detail && (
                    <details className="tracker-detail">
                      <summary>Technical details</summary>
                      <span>{problem.detail}</span>
                    </details>
                  )}
                </Card>
              )}
            </>
          )}
          {metric === 'heart' && <HeartPanel bpm={88} />}
          {metric === 'steps' && <StepsPanel />}
          {metric === 'sleep' && <SleepPanel />}
        </>
      )}

      {!logAbove && (
        <HouseholdLog
          initialSlide={initialSlide}
          planGuide={planGuide}
          onGuideClose={onGuideClose}
        />
      )}
    </>
  )
}
