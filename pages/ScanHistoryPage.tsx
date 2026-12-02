import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../supabaseClient'
import Icon from '../Icons'
import NetworkError from '../NetworkError'
import { signFarmbotPhotos } from '../farmbotPhotos'
import { KINDS, SEVERITY_STYLE, fmtScanDate, kindInfo } from '../scanShared'
import type { ScanKind, ScanRow } from '../scanShared'

const PAGE = 20

const CSS = `
.sh{min-height:100vh;background:var(--fx-bg);color:var(--fx-text);padding-bottom:40px}
.sh p,.sh h1,.sh h3{margin:0}
.sh-top{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:10px;padding:calc(12px + env(safe-area-inset-top,0px)) 14px 12px;background:var(--fx-card);box-shadow:0 1px 4px rgba(0,0,0,.05)}
.sh-top h1{font-size:16px;font-weight:800;flex:1}
.sh-icon{cursor:pointer;display:flex;padding:4px;background:none;border:0}
.sh-body{max-width:640px;margin:0 auto;padding:14px}
.sh-chips{display:flex;gap:6px;overflow-x:auto;margin-bottom:12px;scrollbar-width:none}
.sh-chip{border:1px solid var(--fx-border);background:var(--fx-card);color:var(--fx-text);border-radius:999px;padding:7px 13px;font-size:12.5px;font-weight:700;cursor:pointer;white-space:nowrap;font-family:inherit}
.sh-chip.on{background:#16A34A;border-color:#16A34A;color:#fff}
.sh-row{display:flex;gap:12px;align-items:center;background:var(--fx-card);border:1px solid var(--fx-border);border-radius:14px;padding:10px;margin-bottom:8px;cursor:pointer}
.sh-thumb{width:62px;height:62px;border-radius:10px;object-fit:cover;background:var(--fx-grey1);flex-shrink:0;display:flex;align-items:center;justify-content:center}
.sh-row h3{font-size:14px;font-weight:800;line-height:1.3}
.sh-row p{font-size:12px;color:var(--fx-muted);margin-top:3px}
.sh-sev{display:inline-block;border-radius:999px;padding:2px 8px;font-size:11px;font-weight:800;margin-top:5px}
.sh-empty{text-align:center;padding:40px 16px}
.sh-empty h3{font-size:16px;font-weight:800;margin-top:12px}
.sh-empty p{font-size:13px;color:var(--fx-muted);margin-top:6px;line-height:1.45}
.sh-btn{border:0;border-radius:12px;padding:13px 18px;font-size:14px;font-weight:800;cursor:pointer;background:#16A34A;color:#fff;font-family:inherit;margin-top:16px}
.sh-more{width:100%;border:1px solid var(--fx-border);background:var(--fx-card);color:var(--fx-text);border-radius:12px;padding:12px;font-weight:700;cursor:pointer;font-family:inherit}
.sh-skel{height:84px;border-radius:14px;background:var(--fx-grey1);margin-bottom:8px;animation:shp 1.2s ease-in-out infinite}
@keyframes shp{50%{opacity:.5}}
`

export default function ScanHistoryPage() {
  const navigate = useNavigate()
  const [filter, setFilter] = useState<ScanKind | 'all'>('all')
  const [rows, setRows] = useState<ScanRow[]>([])
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  const fetchPage = async (offset: number) => {
    let q = supabase.from('farmbot_scans')
      .select('id, kind, subject, image_paths, title, category, confidence, severity, contagious, followup_of, created_at')
      .order('created_at', { ascending: false })
      .range(offset, offset + PAGE - 1)
    if (filter !== 'all') q = q.eq('kind', filter)
    const { data, error } = await q
    if (error) throw error
    const list = (data || []) as unknown as ScanRow[]
    const firsts = list.map((r) => r.image_paths?.[0]).filter(Boolean) as string[]
    signFarmbotPhotos(firsts).then((s) => setThumbs((t) => ({ ...t, ...s })))
    return list
  }

  const load = async () => {
    setState('loading')
    try {
      const list = await fetchPage(0)
      setRows(list)
      setHasMore(list.length === PAGE)
      setState('ready')
    } catch {
      setState('error')
    }
  }

  const more = async () => {
    setLoadingMore(true)
    try {
      const list = await fetchPage(rows.length)
      setRows((r) => [...r, ...list])
      setHasMore(list.length === PAGE)
    } catch { /* keep what we have */ }
    setLoadingMore(false)
  }

  useEffect(() => { load() }, [filter]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="sh">
      <style>{CSS}</style>
      <div className="sh-top">
        <button className="sh-icon" onClick={() => navigate('/farmbot')} aria-label="Back"><Icon name="arrowLeft" size={22} color="var(--fx-text)" /></button>
        <h1>My scans</h1>
        <button className="sh-icon" onClick={() => navigate('/farmbot/scan')} aria-label="New scan"><Icon name="camera" size={21} color="#16A34A" /></button>
      </div>
      <div className="sh-body">
        <div className="sh-chips">
          <button className={`sh-chip${filter === 'all' ? ' on' : ''}`} onClick={() => setFilter('all')}>All</button>
          {KINDS.map((k) => (
            <button key={k.kind} className={`sh-chip${filter === k.kind ? ' on' : ''}`} onClick={() => setFilter(k.kind)}>{k.title}</button>
          ))}
        </div>

        {state === 'loading' && [0, 1, 2, 3].map((i) => <div key={i} className="sh-skel" />)}
        {state === 'error' && <NetworkError onRetry={load} />}
        {state === 'ready' && rows.length === 0 && (
          <div className="sh-empty">
            <Icon name="camera" size={40} color="#16A34A" />
            <h3>No scans yet</h3>
            <p>Take a photo of a sick animal, a crop problem or any farm product and FarmBot will tell you what it is.</p>
            <button className="sh-btn" onClick={() => navigate('/farmbot/scan')}>Start a scan</button>
          </div>
        )}
        {state === 'ready' && rows.map((r) => {
          const sev = SEVERITY_STYLE[r.severity] || SEVERITY_STYLE.none
          const thumb = r.image_paths?.[0] ? thumbs[r.image_paths[0]] : undefined
          return (
            <div key={r.id} className="sh-row" onClick={() => navigate(`/farmbot/scan/${r.id}`)}>
              {thumb ? <img className="sh-thumb" src={thumb} alt="" /> : <div className="sh-thumb"><Icon name={kindInfo(r.kind).icon} size={22} color="var(--fx-muted)" /></div>}
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3>{r.title}</h3>
                <p>{kindInfo(r.kind).title}{r.subject ? ` · ${r.subject}` : ''} · {fmtScanDate(r.created_at)}</p>
                {r.kind !== 'product' && <span className="sh-sev" style={{ background: sev.bg, color: sev.fg }}>{sev.label}</span>}
              </div>
              <Icon name="chevronRight" size={18} color="var(--fx-muted)" />
            </div>
          )
        })}
        {state === 'ready' && hasMore && (
          <button className="sh-more" disabled={loadingMore} onClick={more}>{loadingMore ? 'Loading…' : 'Load more'}</button>
        )}
      </div>
    </div>
  )
}
