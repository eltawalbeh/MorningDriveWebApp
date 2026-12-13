import { MEDIA, type Station } from '../config/media'
import './station-picker.css'

type Props = {
  online: boolean
  onSelect: (station: Station) => void
  onBack: () => void
}

export default function StationPicker({ online, onSelect, onBack }: Props) {
  return (
    <section className="station-picker" aria-labelledby="station-title">
      <button className="station-link" onClick={onBack}>← Back to Start</button>
      <h1 id="station-title">Select <span>Radio</span></h1>
      {!online && <p role="status">Reconnect to listen live.</p>}
      <div className="station-list">
        {MEDIA.stations.map(station => (
          <button key={station.label} disabled={!online} onClick={() => onSelect(station)}>
            <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
              <path d="M4 13v6m6-11v16m6-21v26m6-19v12m6-9v6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
            {station.label}
            <span aria-hidden="true">▶</span>
          </button>
        ))}
      </div>
    </section>
  )
}
