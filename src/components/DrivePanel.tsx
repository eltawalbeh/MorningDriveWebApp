import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import './drive-panel.css'

type Point = [number, number]
type Forecast = { temp: number, high: number, low: number, code: number, day: boolean }

function LiveMap({ point }: { point: Point }) {
  const element = useRef<HTMLDivElement>(null)
  const view = useRef<{ map: L.Map, marker: L.CircleMarker } | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const node = element.current!
    const map = L.map(node, {
      zoomControl: false, dragging: false, keyboard: false, touchZoom: false,
      scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, zoomAnimation: false
    })
    map.attributionControl.setPrefix(false)
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>',
      keepBuffer: 1
    })
    let loaded = false
    tiles.on('loading', () => { loaded = false })
    tiles.on('tileload', () => { loaded = true; setFailed(false) })
    tiles.on('load', () => setFailed(!loaded))
    tiles.addTo(map)
    const marker = L.circleMarker([0, 0], {
      interactive: false, radius: 8, color: '#fff', weight: 3, fillColor: '#f0a31a', fillOpacity: 1
    }).addTo(map)
    view.current = { map, marker }
    const observer = window.ResizeObserver && new ResizeObserver(() => map.invalidateSize())
    observer?.observe(node)
    return () => { observer?.disconnect(); map.remove(); view.current = null }
  }, [])

  useEffect(() => {
    const current = view.current!
    current.marker.setLatLng(point)
    current.map.setView(point, 15, { animate: false })
  }, [point])

  return <div className="drive-chart">
    <div ref={element} className="drive-map" aria-label="Map following your location" />
    {failed && <span className="drive-map-error">Map unavailable</span>}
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
