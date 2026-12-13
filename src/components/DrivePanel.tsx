import { useEffect, useRef, useState } from 'react'
import './drive-panel.css'

type Point = [number, number]
type Forecast = { temp: number, high: number, low: number, code: number, day: boolean }

const tileSize = 256
const zoom = 15
const count = 2 ** zoom

function LiveMap({ point: [lat, lon] }: { point: Point }) {
  const element = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState([0, 0])
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const node = element.current!
    const measure = () => setSize([node.clientWidth, node.clientHeight])
    measure()
    const observer = window.ResizeObserver && new ResizeObserver(measure)
    observer?.observe(node)
    window.addEventListener('resize', measure)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])

  // Web Mercator pixel coordinates at a fixed zoom. Render only visible tiles.
  const radians = Math.max(-85.05112878, Math.min(85.05112878, lat)) * Math.PI / 180
  const centerX = (lon + 180) / 360 * count * tileSize
  const centerY = (1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2 * count * tileSize
  const [width, height] = size
  const left = Math.round(centerX - width / 2)
  const top = Math.round(centerY - height / 2)
  const tiles = []
  for (let x = Math.floor(left / tileSize); width && x * tileSize < left + width; x++) {
    for (let y = Math.max(0, Math.floor(top / tileSize)); y < count && y * tileSize < top + height; y++) {
      const column = (x + count) % count
      const url = 'https://tile.openstreetmap.org/' + zoom + '/' + column + '/' + y + '.png'
      tiles.push(<img key={url + ':' + retry} src={url} alt="" draggable={false}
        style={{ left: x * tileSize - left, top: y * tileSize - top }}
        onError={() => setFailed(true)} />)
    }
  }

  return <div ref={element} className="drive-map" aria-label="Map following your location">
    <div className="drive-tiles">{tiles}</div>
    <span className="drive-marker" aria-hidden="true" />
    {failed && <button className="drive-map-error" onClick={() => {
      setFailed(false)
      setRetry(n => n + 1)
    }}>Retry map</button>}
    <a className="drive-attribution" href="https://www.openstreetmap.org/copyright">&copy; OpenStreetMap</a>
  </div>
}

function condition(code: number, day: boolean) {
  if (code === 0) return [day ? 'Sunny' : 'Clear', day ? '☀' : '☾']
  if (code <= 2) return ['Partly cloudy', '⛅︎']
  if (code === 3) return ['Overcast', '☁']
  if (code <= 48) return ['Fog', '≋']
  if (code >= 95) return ['Thunderstorms', 'ϟ']
  if ((code >= 71 && code <= 77) || code >= 85) return ['Snow', '❄']
  return [code <= 57 ? 'Drizzle' : 'Rain', '☂']
}

function Weather({ point }: { point: Point }) {
  const [forecast, setForecast] = useState<Forecast | null>(null)
  const [area, setArea] = useState('')
  const [failed, setFailed] = useState(false)
  const latest = useRef(point)
  useEffect(() => { latest.current = point }, [point])

  useEffect(() => {
    let controller: AbortController
    let timeout: number
    const refresh = () => {
      controller?.abort()
      controller = new AbortController()
      const { signal } = controller
      timeout = window.setTimeout(() => controller.abort(), 12000)
      const [lat, lon] = latest.current
      const coords = 'latitude=' + lat.toFixed(2) + '&longitude=' + lon.toFixed(2)
      const read = async (url: string) => {
        const response = await fetch(url, { signal, referrerPolicy: 'no-referrer' })
        if (!response.ok) throw new Error('Unavailable')
        return response.json()
      }
      read('https://api.bigdatacloud.net/data/reverse-geocode-client?' + coords + '&localityLanguage=en')
        .then(data => setArea(data.locality || data.city || data.principalSubdivision || ''))
        .catch(() => setArea(''))
      read('https://api.open-meteo.com/v1/forecast?' + coords +
        '&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1')
        .then(({ current, daily }) => {
          const temp = current.temperature_2m
          const high = daily.temperature_2m_max[0]
          const low = daily.temperature_2m_min[0]
          const code = current.weather_code
          if (![temp, high, low, code].every(Number.isFinite)) throw new Error('Missing data')
          setForecast({ temp, high, low, code, day: current.is_day === 1 })
          setFailed(false)
        })
        .catch(() => { setForecast(null); setFailed(true) })
    }
    refresh()
    const timer = window.setInterval(refresh, 15 * 60 * 1000)
    return () => { clearInterval(timer); clearTimeout(timeout); controller.abort() }
  }, [])

  const [label, icon] = forecast ? condition(forecast.code, forecast.day) : []
  return <div className="drive-weather">
    {forecast && <div className="drive-temp"><span aria-hidden="true">{icon}</span>{Math.round(forecast.temp)}°<small>C</small></div>}
    <div className="min-w-0">
      <strong className="block truncate">{area || 'Current location'}</strong>
      {forecast ? <span>{label} · H {Math.round(forecast.high)}° · L {Math.round(forecast.low)}°</span>
        : failed ? 'Weather unavailable' : 'Checking weather…'}
    </div>
  </div>
}

export default function DrivePanel({ online }: { online: boolean }) {
  const [point, setPoint] = useState<Point | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!navigator.geolocation) {
      setError('Location is unavailable in this browser.')
      return
    }
    const id = navigator.geolocation.watchPosition(({ coords }) => {
      setPoint([coords.latitude, coords.longitude])
      setError('')
    }, err => {
      setPoint(null)
      setError(err.code === 1 ? 'Allow location in browser settings for weather and map.' : 'Waiting for a GPS signal.')
    }, { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 })
    return () => navigator.geolocation.clearWatch(id)
  }, [attempt])

  return <aside className="drive-panel" aria-label="Local weather and map">
    {online && point ? <>
      <Weather point={point} />
      <LiveMap point={point} />
      <div className="drive-credit"><a href="https://open-meteo.com/">Open-Meteo</a> · <a href="https://www.bigdatacloud.com/">BigDataCloud</a></div>
    </> : <div className="drive-message" role="status">
      <strong>Weather &amp; map</strong>
      <p>{online ? error || 'Finding your location…' : 'Waiting for a connection…'}</p>
      {online && error && navigator.geolocation && <button onClick={() => { setError(''); setAttempt(n => n + 1) }}>Retry location</button>}
    </div>}
  </aside>
}
