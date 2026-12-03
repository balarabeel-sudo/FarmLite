import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabaseClient'

// Admin outbreak alerts: raised automatically when several different people scan the same problem
// in one state within 7 days. Staff can warn every farmer in that state, or dismiss the alert.

const A = {
  surface: '#FFFFFF', border: '#E3E7E3', borderSoft: '#EEF1EE', bg: '#F7F8F7',
  green: '#16A34A', greenDark: '#14532D', greenTint: '#ECF7EF',
  text: '#0F1A0F', textMuted: '#6B7280', textSoft: '#9AA39B',
  amber: '#92400E', amberChip: '#FEF3C7', red: '#B91C1C', redBg: '#FEF2F2',
}

type Alert = {
  id: string; country: string; state: string; title: string; kind: string; category: string; contagious: boolean
  scans: number; people: number; status: 'open' | 'warned' | 'dismissed'; warned_count: number | null
  handled_by_name: string | null; created_at: string; updated_at: string; audience: number
}
type Payload = { threshold: number; can_warn: boolean; can_manage: boolean; rows: Alert[] }

const CSS = `
.oa p,.oa h3{margin:0}
.oa{background:${A.surface};border:1px solid ${A.border};border-radius:12px;padding:18px;margin-bottom:16px}
.oa-head{display:flex;align-items:flex-start;gap:12px;flex-wrap:wrap}
.oa-head h3{font-size:14.5px;font-weight:800;color:${A.text}}
.oa-sub{font-size:12px;color:${A.textMuted};margin-top:3px}
.oa-tabs{display:flex;border:1px solid ${A.border};border-radius:9px;overflow:hidden;margin-left:auto}
.oa-tabs button{border:0;background:none;padding:7px 12px;font-size:12px;font-weight:700;color:${A.textMuted};cursor:pointer}
.oa-tabs button.on{background:${A.green};color:#fff}
.oa-item{display:flex;gap:12px;align-items:center;padding:12px;border:1px solid ${A.borderSoft};border-radius:10px;margin-top:10px;flex-wrap:wrap}
.oa-item.hot{border-color:#FCA5A5;background:${A.redBg}}
.oa-chip{display:inline-block;border-radius:999px;padding:2px 9px;font-size:11px;font-weight:700;margin-right:4px}
.oa-btn{border:1px solid ${A.border};background:${A.surface};color:${A.text};border-radius:8px;padding:8px 13px;font-size:12.5px;font-weight:700;cursor:pointer}
.oa-btn.primary{background:${A.green};border-color:${A.green};color:#fff}
.oa-btn.danger{background:${A.red};border-color:${A.red};color:#fff}
.oa-btn:disabled{opacity:.55;cursor:default}
.oa-thr{display:flex;align-items:center;gap:8px;font-size:12.5px;color:${A.textMuted};margin-top:12px;flex-wrap:wrap}
.oa-thr input{width:70px;padding:7px 9px;border:1px solid ${A.border};border-radius:8px;font-size:13px;background:${A.bg}}
.oa-overlay{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:100;display:flex;align-items:center;justify-content:center;padding:16px}
.oa-modal{background:#fff;border-radius:14px;padding:20px;max-width:480px;width:100%;max-height:90vh;overflow:auto}
.oa-modal label{display:block;font-size:12px;font-weight:700;color:${A.text};margin:12px 0 5px}
.oa-modal input,.oa-modal textarea{width:100%;box-sizing:border-box;padding:9px 11px;border:1px solid ${A.border};border-radius:8px;font-size:13px;font-family:inherit;background:${A.bg}}
.oa-modal textarea{min-height:110px;resize:vertical}
.oa-err{background:${A.redBg};color:${A.red};border-radius:8px;padding:9px 11px;font-size:12.5px;margin-top:10px}
`

const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const place = (a: Alert) => a.state + (a.country && a.country !== 'Unknown' ? `, ${a.country}` : '')

function draftFor(a: Alert): { title: string; message: string } {
  const what = a.title
  const title = `${a.kind === 'animal' ? 'Animal disease' : 'Crop'} alert in ${a.state}`.slice(0, 100)
  const action = a.kind === 'animal'
    ? 'Check your animals today. Keep sick ones apart, do not move or sell sick animals, and call a veterinarian. Use FarmBot Scan to check any animal that looks sick.'
    : 'Check your farm today, especially the leaves and stems. Use FarmBot Scan to check any plant that looks affected and act early.'
  const message = `Farmers near you in ${a.state} have reported signs of ${what} this week. ${action}`.slice(0, 500)
  return { title, message }
}

export default function OutbreakAlerts({ onChanged }: { onChanged?: () => void }) {
  const [tab, setTab] = useState<'open' | 'warned' | 'dismissed'>('open')
  const [data, setData] = useState<Payload | null>(null)
  const [error, setError] = useState('')
  const [warn, setWarn] = useState<Alert | null>(null)
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [modalErr, setModalErr] = useState('')
  const [done, setDone] = useState('')
  const [thr, setThr] = useState('')
  const [thrMsg, setThrMsg] = useState('')

  const load = useCallback(async () => {
    setError('')
    const { data: d, error: e } = await supabase.rpc('admin_outbreak_alerts', { p_status: tab })
    if (e) { setError('Could not load outbreak alerts. ' + e.message); return }
    setData(d as Payload)
    setThr(String((d as Payload).threshold))
  }, [tab])

  useEffect(() => { load() }, [load])

  const openWarn = (a: Alert) => {
    const d = draftFor(a)
    setTitle(d.title)
    setMessage(d.message)
    setModalErr('')
    setWarn(a)
  }

  const send = async () => {
    if (!warn) return
    if (title.trim().length < 3 || message.trim().length < 3) { setModalErr('Title and message are required.'); return }
    setSending(true)
    setModalErr('')
    const { data: d, error: e } = await supabase.rpc('admin_outbreak_warn', { p_alert: warn.id, p_title: title.trim(), p_message: message.trim() })
    setSending(false)
    if (e) { setModalErr(e.message); return }
    setDone(`Warning sent to ${d?.notified ?? 0} people in ${place(warn)}.`)
    setWarn(null)
    load()
    onChanged?.()
  }

  const dismiss = async (a: Alert) => {
    const { error: e } = await supabase.rpc('admin_outbreak_dismiss', { p_alert: a.id })
    if (e) setError(e.message)
    else load()
  }

  const saveThr = async () => {
    const n = parseInt(thr, 10)
    setThrMsg('')
    const { error: e } = await supabase.rpc('admin_outbreak_set_threshold', { p_people: n })
    if (e) setThrMsg(e.message)
    else { setThrMsg('Saved.'); load() }
  }

  const rows = data?.rows || []

  return (
    <div className="oa">
      <style>{CSS}</style>
      <div className="oa-head">
        <div>
          <h3>Outbreak alerts{tab === 'open' && rows.length > 0 ? ` (${rows.length})` : ''}</h3>
          <p className="oa-sub">Raised when {data?.threshold ?? 5} or more different people scan the same problem in one state within 7 days.</p>
        </div>
        <div className="oa-tabs">
          {(['open', 'warned', 'dismissed'] as const).map((t) => (
            <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t === 'open' ? 'Open' : t === 'warned' ? 'Warned' : 'Dismissed'}</button>
          ))}
        </div>
      </div>

      {error && <div className="oa-err">{error}</div>}
      {done && <p style={{ fontSize: 12.5, color: A.green, marginTop: 10, fontWeight: 700 }}>{done}</p>}

      {rows.length === 0 && !error && (
        <p style={{ fontSize: 13, color: A.textMuted, marginTop: 12 }}>
          {tab === 'open' ? 'No open alerts. You will get a notification when one is raised.' : 'Nothing here yet.'}
        </p>
      )}

      {rows.map((a) => (
        <div key={a.id} className={`oa-item${a.contagious && a.status === 'open' ? ' hot' : ''}`}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <p style={{ fontSize: 14, fontWeight: 800, color: A.text }}>{a.title} · {place(a)}</p>
            <p style={{ fontSize: 12, color: A.textMuted, marginTop: 4 }}>
              {a.people} people · {a.scans} scans · {a.kind} · raised {fmt(a.created_at)}
              {a.status === 'warned' && ` · warned ${a.warned_count ?? 0} people${a.handled_by_name ? ` (by ${a.handled_by_name})` : ''}`}
              {a.status === 'dismissed' && a.handled_by_name && ` · dismissed by ${a.handled_by_name}`}
            </p>
            <div style={{ marginTop: 6 }}>
              {a.contagious && <span className="oa-chip" style={{ background: A.redBg, color: A.red }}>Can spread</span>}
              <span className="oa-chip" style={{ background: A.amberChip, color: A.amber }}>{a.category.replace('_', ' ')}</span>
            </div>
          </div>
          {a.status === 'open' && (
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="oa-btn" onClick={() => dismiss(a)}>Dismiss</button>
              {data?.can_warn && (
                <button className={`oa-btn ${a.contagious ? 'danger' : 'primary'}`} disabled={a.audience === 0} onClick={() => openWarn(a)}>
                  {a.audience === 0 ? 'No farmers found' : `Warn ${a.audience} farmers`}
                </button>
              )}
            </div>
          )}
        </div>
      ))}

      {data?.can_manage && (
        <div className="oa-thr">
          <span>Raise an alert when</span>
          <input type="number" min={2} max={100} value={thr} onChange={(e) => setThr(e.target.value)} />
          <span>or more people report the same problem in a state</span>
          <button className="oa-btn" disabled={thr === String(data.threshold)} onClick={saveThr}>Save</button>
          {thrMsg && <span style={{ color: thrMsg === 'Saved.' ? A.green : A.red }}>{thrMsg}</span>}
        </div>
      )}

      {warn && (
        <div className="oa-overlay" onClick={() => !sending && setWarn(null)}>
          <div className="oa-modal" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontSize: 16, fontWeight: 800, color: A.text }}>Warn farmers in {place(warn)}</h3>
            <p className="oa-sub">About {warn.audience} people whose profile, farm or scans are in {warn.state} will get an in-app notification and a phone notification. Tapping it opens FarmBot Scan.</p>
            <label>Title</label>
            <input value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} />
            <label>Message</label>
            <textarea value={message} maxLength={500} onChange={(e) => setMessage(e.target.value)} />
            <p className="oa-sub" style={{ textAlign: 'right' }}>{message.length}/500</p>
            {modalErr && <div className="oa-err">{modalErr}</div>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
              <button className="oa-btn" disabled={sending} onClick={() => setWarn(null)}>Cancel</button>
              <button className="oa-btn primary" disabled={sending} onClick={send}>{sending ? 'Sending…' : 'Send warning'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
