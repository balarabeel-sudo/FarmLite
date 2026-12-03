import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../supabaseClient'
import AdminLayout from '../AdminLayout'
import OutbreakAlerts from '../OutbreakAlerts'

// Admin > FarmBot Scan: outbreak map (totals only, never individual people) and FarmBot access limits.

const A = {
  bg: '#F7F8F7', surface: '#FFFFFF', border: '#E3E7E3', borderSoft: '#EEF1EE',
  green: '#16A34A', greenDark: '#14532D', greenTint: '#ECF7EF',
  text: '#0F1A0F', textMuted: '#6B7280', textSoft: '#9AA39B',
  amber: '#92400E', amberChip: '#FEF3C7', red: '#B91C1C', redBg: '#FEF2F2',
}

type StateRow = { country: string; state: string; scans: number; problems: number; emergencies: number }
type TopRow = { title: string; kind: string; category: string; country: string; state: string; now: number; before: number; contagious: boolean; people: number }
type Overview = {
  days: number
  totals: { scans: number; problems: number; emergencies: number; people: number }
  by_kind: Record<string, number>
  by_state: StateRow[]
  top: TopRow[]
  daily: { day: string; scans: number; problems: number }[]
}
type Limit = { key: string; label: string; free: number; premium: number }

// Tile map of Nigeria's 36 states + FCT (column, row): a simple grid that keeps neighbours roughly together.
const NG_TILES: [string, number, number][] = [
  ['Sokoto', 1, 0], ['Katsina', 2, 0], ['Jigawa', 4, 0], ['Yobe', 5, 0], ['Borno', 6, 0],
  ['Kebbi', 0, 1], ['Zamfara', 1, 1], ['Kaduna', 2, 1], ['Kano', 3, 1], ['Bauchi', 4, 1], ['Gombe', 5, 1], ['Adamawa', 6, 1],
  ['Niger', 1, 2], ['FCT', 2, 2], ['Nasarawa', 3, 2], ['Plateau', 4, 2], ['Taraba', 5, 2],
  ['Oyo', 0, 3], ['Kwara', 1, 3], ['Kogi', 2, 3], ['Benue', 3, 3],
  ['Ogun', 0, 4], ['Osun', 1, 4], ['Ekiti', 2, 4], ['Enugu', 3, 4], ['Ebonyi', 4, 4], ['Cross River', 5, 4],
  ['Lagos', 0, 5], ['Ondo', 1, 5], ['Edo', 2, 5], ['Anambra', 3, 5], ['Abia', 4, 5], ['Akwa Ibom', 5, 5],
  ['Delta', 2, 6], ['Imo', 3, 6], ['Rivers', 4, 6],
  ['Bayelsa', 3, 7],
]
const SHORT: Record<string, string> = { 'Cross River': 'C. River', 'Akwa Ibom': 'A. Ibom', Nasarawa: 'Nasarawa' }

function normState(s: string): string {
  const t = (s || '').replace(/\bstate\b/i, '').replace(/\s+/g, ' ').trim().toLowerCase()
  if (!t) return ''
  if (t === 'abuja' || t.includes('federal capital') || t === 'fct') return 'FCT'
  if (t === 'nassarawa') return 'Nasarawa'
  const hit = NG_TILES.find(([n]) => n.toLowerCase() === t)
  return hit ? hit[0] : ''
}
const isNigeria = (c: string) => /nigeria/i.test(c || '')

const CSS = `
.so p,.so h2,.so h3{margin:0}
.so-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:16px}
.so-seg{display:flex;border:1px solid ${A.border};border-radius:9px;overflow:hidden;background:${A.surface}}
.so-seg button{border:0;background:none;padding:8px 13px;font-size:12.5px;font-weight:700;color:${A.textMuted};cursor:pointer}
.so-seg button.on{background:${A.green};color:#fff}
.so-cards{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px}
.so-card{background:${A.surface};border:1px solid ${A.border};border-radius:12px;padding:14px 16px}
.so-card p.l{font-size:12px;color:${A.textMuted};font-weight:600}
.so-card p.v{font-size:24px;font-weight:800;color:${A.text};margin-top:4px}
.so-grid2{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:16px;margin-bottom:16px}
.so-panel{background:${A.surface};border:1px solid ${A.border};border-radius:12px;padding:18px}
.so-panel h3{font-size:14.5px;font-weight:800;color:${A.text}}
.so-panel .sub{font-size:12px;color:${A.textMuted};margin-top:3px}
.so-map{display:grid;grid-template-columns:repeat(7,1fr);grid-template-rows:repeat(8,auto);gap:4px;margin-top:14px}
.so-tile{aspect-ratio:1.25;border-radius:7px;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;border:2px solid transparent;font-size:10px;font-weight:700;line-height:1.1;text-align:center;padding:2px;overflow:hidden}
.so-tile b{font-size:13px}
.so-tile.sel{border-color:${A.text}}
.so-legend{display:flex;align-items:center;gap:6px;font-size:11px;color:${A.textMuted};margin-top:10px;flex-wrap:wrap}
.so-legend i{width:16px;height:10px;border-radius:3px;display:inline-block}
.so-row{display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid ${A.borderSoft}}
.so-row:first-of-type{border-top:0}
.so-chip{display:inline-block;border-radius:999px;padding:2px 9px;font-size:11px;font-weight:700}
.so-bars{display:flex;align-items:flex-end;gap:3px;height:120px;margin-top:14px}
.so-bars div{flex:1;display:flex;flex-direction:column;justify-content:flex-end;gap:1px;min-width:3px}
.so-bars span{display:block;border-radius:2px 2px 0 0}
.so-btn{border:1px solid ${A.border};background:${A.surface};color:${A.text};border-radius:8px;padding:8px 14px;font-size:12.5px;font-weight:700;cursor:pointer}
.so-btn.primary{background:${A.green};border-color:${A.green};color:#fff}
.so-btn:disabled{opacity:.55;cursor:default}
.so-lim{display:grid;grid-template-columns:1fr 110px 110px 90px;gap:10px;align-items:center;padding:10px 0;border-top:1px solid ${A.borderSoft}}
.so-lim input{width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid ${A.border};border-radius:8px;font-size:13px;background:${A.bg}}
.so-err{background:${A.redBg};color:${A.red};border-radius:10px;padding:10px 12px;font-size:13px;margin-bottom:12px}
@media (max-width:1000px){.so-grid2{grid-template-columns:1fr}.so-cards{grid-template-columns:repeat(2,1fr)}.so-lim{grid-template-columns:1fr 1fr auto}.so-lim>span:first-child{grid-column:1/-1}.so-lim.h{display:none}}
`

export default function ScanOutbreaksPage() {
  const navigate = useNavigate()
  const [days, setDays] = useState(7)
  const [kind, setKind] = useState<string>('')
  const [data, setData] = useState<Overview | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<string>('')
  const [limits, setLimits] = useState<Limit[]>([])
  const [canEdit, setCanEdit] = useState(false)
  const [edits, setEdits] = useState<Record<string, { free: string; premium: string }>>({})
  const [savingKey, setSavingKey] = useState('')
  const [limitMsg, setLimitMsg] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const { data: d, error: e } = await supabase.rpc('admin_scan_outbreaks', { p_days: days, p_kind: kind || null })
    if (e) setError('Could not load scan data. ' + e.message)
    else setData(d as Overview)
    setLoading(false)
  }, [days, kind])

  const loadLimits = useCallback(async () => {
    const { data: d } = await supabase.rpc('admin_farmbot_limits_get')
    if (d) {
      setLimits(d.rows || [])
      setCanEdit(!!d.can_edit)
      const e: Record<string, { free: string; premium: string }> = {}
      ;(d.rows || []).forEach((r: Limit) => { e[r.key] = { free: String(r.free), premium: String(r.premium) } })
      setEdits(e)
    }
  }, [])

  useEffect(() => { load() }, [load])
  useEffect(() => { loadLimits() }, [loadLimits])

  // Nigeria tiles: problems per state
  const tileStats = useMemo(() => {
    const m: Record<string, StateRow> = {}
    ;(data?.by_state || []).forEach((r) => {
      if (!isNigeria(r.country)) return
      const n = normState(r.state)
      if (!n) return
      const cur = m[n] || { country: 'Nigeria', state: n, scans: 0, problems: 0, emergencies: 0 }
      m[n] = { ...cur, scans: cur.scans + r.scans, problems: cur.problems + r.problems, emergencies: cur.emergencies + r.emergencies }
    })
    return m
  }, [data])
  const maxProblems = Math.max(1, ...Object.values(tileStats).map((s) => s.problems))
  const otherPlaces = (data?.by_state || []).filter((r) => !isNigeria(r.country) || !normState(r.state))

  const tileColor = (n: number) => {
    if (n <= 0) return { bg: '#F1F4F1', fg: A.textSoft }
    const t = n / maxProblems
    if (t > 0.66) return { bg: '#B91C1C', fg: '#fff' }
    if (t > 0.33) return { bg: '#F97316', fg: '#fff' }
    return { bg: '#FDE68A', fg: A.amber }
  }

  const top = (data?.top || []).filter((t) => !selected || (isNigeria(t.country) ? normState(t.state) === selected : t.state === selected))
  const maxDaily = Math.max(1, ...(data?.daily || []).map((d) => d.scans))

  const saveLimit = async (key: string) => {
    const e = edits[key]
    if (!e) return
    const free = parseInt(e.free, 10), premium = parseInt(e.premium, 10)
    if (!Number.isFinite(free) || !Number.isFinite(premium) || free < 0 || premium < 0) { setLimitMsg('Enter whole numbers, 0 or more.'); return }
    setSavingKey(key)
    setLimitMsg('')
    const { error: err } = await supabase.rpc('admin_farmbot_limits_set', { p_key: key, p_free: free, p_premium: premium })
    setSavingKey('')
    if (err) setLimitMsg('Could not save: ' + err.message)
    else { setLimitMsg('Saved. The change applies right away.'); loadLimits() }
  }

  const t = data?.totals

  return (
    <AdminLayout title="FarmBot Scan">
      <style>{CSS}</style>
      <div className="so">
        <div className="so-bar">
          <div className="so-seg">
            {[7, 30, 90].map((d) => <button key={d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>Last {d} days</button>)}
          </div>
          <div className="so-seg">
            {[['', 'All'], ['animal', 'Animals'], ['crop', 'Crops'], ['product', 'Products']].map(([k, l]) => (
              <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{l}</button>
            ))}
          </div>
          <button className="so-btn" onClick={load} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button>
        </div>

        {error && <div className="so-err">{error}</div>}

        <OutbreakAlerts />

        <div className="so-cards">
          <div className="so-card"><p className="l">Scans</p><p className="v">{t?.scans ?? '–'}</p></div>
          <div className="so-card"><p className="l">Problems found</p><p className="v">{t?.problems ?? '–'}</p></div>
          <div className="so-card"><p className="l">Emergencies / can spread</p><p className="v" style={{ color: (t?.emergencies || 0) > 0 ? A.red : A.text }}>{t?.emergencies ?? '–'}</p></div>
          <div className="so-card"><p className="l">People scanning</p><p className="v">{t?.people ?? '–'}</p></div>
        </div>

        <div className="so-grid2">
          <div className="so-panel">
            <h3>Outbreak map: Nigeria</h3>
            <p className="sub">Problems found per state (diseases, pests, deficiencies, injuries). Tap a state to filter the list.</p>
            <div className="so-map">
              {NG_TILES.map(([name, c, r]) => {
                const s = tileStats[name]
                const col = tileColor(s?.problems || 0)
                return (
                  <div key={name} className={`so-tile${selected === name ? ' sel' : ''}`}
                    style={{ gridColumn: c + 1, gridRow: r + 1, background: col.bg, color: col.fg, boxShadow: s?.emergencies ? `inset 0 0 0 2px ${A.red}` : undefined }}
                    title={`${name}: ${s?.scans || 0} scans, ${s?.problems || 0} problems, ${s?.emergencies || 0} emergencies`}
                    onClick={() => setSelected(selected === name ? '' : name)}>
                    <span>{SHORT[name] || name}</span>
                    {s?.problems ? <b>{s.problems}</b> : null}
                  </div>
                )
              })}
            </div>
            <div className="so-legend">
              <i style={{ background: '#F1F4F1' }} />None <i style={{ background: '#FDE68A' }} />Low <i style={{ background: '#F97316' }} />Medium <i style={{ background: '#B91C1C' }} />High
              <span style={{ marginLeft: 8 }}>Red outline = emergency or spreading problem</span>
            </div>
            {otherPlaces.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <p style={{ fontSize: 12, fontWeight: 700, color: A.textMuted }}>Other or unknown places</p>
                {otherPlaces.slice(0, 8).map((p) => (
                  <div key={`${p.country}-${p.state}`} className="so-row" style={{ cursor: 'pointer' }} onClick={() => setSelected(selected === p.state ? '' : p.state)}>
                    <span style={{ flex: 1, fontSize: 13 }}>{p.state}{p.country && p.country !== 'Unknown' ? `, ${p.country}` : ''}</span>
                    <span style={{ fontSize: 12, color: A.textMuted }}>{p.scans} scans · {p.problems} problems</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="so-panel">
            <h3>Top problems{selected ? `: ${selected}` : ''}</h3>
            <p className="sub">Compared with the {data?.days ?? days} days before. Only answers with 50%+ confidence are counted.</p>
            {selected && <button className="so-btn" style={{ marginTop: 10 }} onClick={() => setSelected('')}>Show all places</button>}
            <div style={{ marginTop: 10 }}>
              {top.length === 0 && <p style={{ fontSize: 13, color: A.textMuted, padding: '12px 0' }}>No problems recorded for this filter yet.</p>}
              {top.slice(0, 15).map((r, i) => {
                const rising = r.now >= 3 && r.now >= r.before * 2
                return (
                  <div key={i} className="so-row">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 13.5, fontWeight: 700, color: A.text }}>{r.title}</p>
                      <p style={{ fontSize: 12, color: A.textMuted, marginTop: 2 }}>
                        {r.state}{r.country !== 'Unknown' ? `, ${r.country}` : ''} · {r.kind} · {r.people} {r.people === 1 ? 'person' : 'people'}
                      </p>
                    </div>
                    {r.contagious && <span className="so-chip" style={{ background: A.redBg, color: A.red }}>Spreads</span>}
                    {rising && <span className="so-chip" style={{ background: A.amberChip, color: A.amber }}>Rising</span>}
                    <div style={{ textAlign: 'right', minWidth: 56 }}>
                      <p style={{ fontSize: 16, fontWeight: 800, color: A.text }}>{r.now}</p>
                      <p style={{ fontSize: 11, color: A.textSoft }}>before {r.before}</p>
                    </div>
                  </div>
                )
              })}
            </div>
            <div style={{ marginTop: 14, padding: 12, background: A.greenTint, borderRadius: 10, fontSize: 12.5, color: A.greenDark, lineHeight: 1.5 }}>
              Open alerts above can warn farmers in one state with one tap. For other announcements, use the Notifications page.
              <div><button className="so-btn" style={{ marginTop: 8 }} onClick={() => navigate('/admin/notifications')}>Open Notifications</button></div>
            </div>
          </div>
        </div>

        <div className="so-grid2">
          <div className="so-panel">
            <h3>Scans per day</h3>
            <p className="sub">Green = all scans, red = scans that found a problem.</p>
            <div className="so-bars">
              {(data?.daily || []).map((d) => (
                <div key={d.day} title={`${d.day}: ${d.scans} scans, ${d.problems} problems`}>
                  <span style={{ height: `${((d.scans - d.problems) / maxDaily) * 110}px`, background: '#86EFAC' }} />
                  <span style={{ height: `${(d.problems / maxDaily) * 110}px`, background: '#F87171' }} />
                </div>
              ))}
            </div>
            {(data?.daily || []).length === 0 && <p style={{ fontSize: 13, color: A.textMuted }}>No scans in this period yet.</p>}
            <p className="sub" style={{ marginTop: 10 }}>
              Animals {data?.by_kind?.animal || 0} · Crops {data?.by_kind?.crop || 0} · Products {data?.by_kind?.product || 0}
            </p>
          </div>

          <div className="so-panel">
            <h3>Who can use FarmBot photos and Scan</h3>
            <p className="sub">Set a free value above 0 to open a feature to every user. Premium values apply to Premium members. Changes apply right away.</p>
            {limitMsg && <p style={{ fontSize: 12.5, marginTop: 10, color: limitMsg.startsWith('Saved') ? A.green : A.red }}>{limitMsg}</p>}
            <div style={{ marginTop: 8 }}>
              <div className="so-lim h" style={{ borderTop: 0, fontSize: 11.5, fontWeight: 700, color: A.textMuted }}>
                <span>Limit</span><span>Free users</span><span>Premium</span><span />
              </div>
              {limits.map((l) => (
                <div key={l.key} className="so-lim">
                  <span style={{ fontSize: 13, fontWeight: 600, color: A.text }}>{l.label}</span>
                  <input type="number" min={0} disabled={!canEdit} value={edits[l.key]?.free ?? ''}
                    onChange={(e) => setEdits((x) => ({ ...x, [l.key]: { ...x[l.key], free: e.target.value } }))} />
                  <input type="number" min={0} disabled={!canEdit} value={edits[l.key]?.premium ?? ''}
                    onChange={(e) => setEdits((x) => ({ ...x, [l.key]: { ...x[l.key], premium: e.target.value } }))} />
                  {canEdit ? (
                    <button className="so-btn primary" disabled={savingKey === l.key || (edits[l.key]?.free === String(l.free) && edits[l.key]?.premium === String(l.premium))}
                      onClick={() => saveLimit(l.key)}>{savingKey === l.key ? 'Saving…' : 'Save'}</button>
                  ) : <span />}
                </div>
              ))}
              {!canEdit && limits.length > 0 && <p className="sub" style={{ marginTop: 8 }}>You need the FarmBot manage permission to change these.</p>}
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  )
}
