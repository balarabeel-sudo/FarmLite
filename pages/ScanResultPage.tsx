import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../supabaseClient'
import Icon from '../Icons'
import NetworkError from '../NetworkError'
import { useFarmDeskEnabled } from '../usePlatformStatus'
import { signFarmbotPhotos } from '../farmbotPhotos'
import { SEVERITY_STYLE, confidenceLabel, fmtScanDate, kindInfo } from '../scanShared'
import type { ScanRow } from '../scanShared'

const CSS = `
.sr{min-height:100vh;background:var(--fx-bg);color:var(--fx-text);padding-bottom:40px}
.sr p,.sr h1,.sr h2,.sr h3,.sr ul,.sr ol{margin:0}
.sr-top{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:10px;padding:calc(12px + env(safe-area-inset-top,0px)) 14px 12px;background:var(--fx-card);box-shadow:0 1px 4px rgba(0,0,0,.05)}
.sr-top h1{font-size:16px;font-weight:800;flex:1}
.sr-icon{cursor:pointer;display:flex;padding:4px;background:none;border:0}
.sr-body{max-width:640px;margin:0 auto;padding:14px}
.sr-photos{display:flex;gap:8px;overflow-x:auto;margin-bottom:12px;scrollbar-width:none}
.sr-photos img{height:150px;width:150px;object-fit:cover;border-radius:14px;flex-shrink:0;background:var(--fx-grey1)}
.sr-head{background:var(--fx-card);border:1px solid var(--fx-border);border-radius:18px;padding:16px;margin-bottom:12px}
.sr-kind{font-size:11.5px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--fx-muted)}
.sr-title{font-size:21px;font-weight:800;margin-top:4px;line-height:1.25}
.sr-subject{font-size:13px;color:var(--fx-muted);margin-top:3px}
.sr-badges{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.sr-badge{border-radius:999px;padding:5px 11px;font-size:12px;font-weight:800}
.sr-meter{height:8px;border-radius:4px;background:var(--fx-grey1);margin-top:12px;overflow:hidden}
.sr-meter i{display:block;height:100%;border-radius:4px}
.sr-conf{display:flex;justify-content:space-between;font-size:12px;font-weight:700;margin-top:6px}
.sr-summary{font-size:14px;line-height:1.55;margin-top:12px}
.sr-alert{border-radius:16px;padding:14px;margin-bottom:12px;line-height:1.45;font-size:13.5px}
.sr-alert h3{font-size:14.5px;font-weight:800;margin-bottom:4px}
.sr-card{background:var(--fx-card);border:1px solid var(--fx-border);border-radius:16px;padding:16px;margin-bottom:12px}
.sr-card h3{font-size:14.5px;font-weight:800;margin-bottom:10px;display:flex;align-items:center;gap:8px}
.sr-list{list-style:none;padding:0}
.sr-list li{display:flex;gap:10px;font-size:13.5px;line-height:1.5;padding:5px 0}
.sr-num{width:22px;height:22px;border-radius:50%;background:#16A34A;color:#fff;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0;margin-top:1px}
.sr-dot{width:6px;height:6px;border-radius:50%;background:#16A34A;flex-shrink:0;margin-top:8px}
.sr-alt{padding:8px 0;border-top:1px solid var(--fx-border)}
.sr-alt:first-of-type{border-top:0}
.sr-alt b{font-size:13.5px}
.sr-alt p{font-size:12.5px;color:var(--fx-muted);margin-top:2px;line-height:1.45}
.sr-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px}
.sr-act{display:flex;flex-direction:column;align-items:flex-start;gap:6px;border:1px solid var(--fx-border);background:var(--fx-card);border-radius:14px;padding:12px;cursor:pointer;text-align:left;color:var(--fx-text);font-family:inherit}
.sr-act b{font-size:13px}
.sr-act span{font-size:11.5px;color:var(--fx-muted);line-height:1.35}
.sr-kv{display:flex;gap:10px;font-size:13.5px;padding:5px 0;line-height:1.45}
.sr-kv span{color:var(--fx-muted);min-width:88px;flex-shrink:0}
.sr-foot{font-size:11.5px;color:var(--fx-muted);line-height:1.5;text-align:center;padding:6px 12px}
.sr-skel{height:160px;border-radius:16px;background:var(--fx-grey1);margin-bottom:12px;animation:srp 1.2s ease-in-out infinite}
@keyframes srp{50%{opacity:.5}}
`

const TREND: Record<string, { label: string; color: string; bg: string }> = {
  better: { label: 'Getting better', color: 'var(--fx-green-deep)', bg: 'var(--fx-tint-green)' },
  same: { label: 'About the same', color: 'var(--fx-amber-text)', bg: 'var(--fx-tint-amber)' },
  worse: { label: 'Getting worse', color: 'var(--fx-red-text)', bg: 'var(--fx-tint-red)' },
  unclear: { label: 'Hard to compare', color: 'var(--fx-muted)', bg: 'var(--fx-grey1)' },
}

export default function ScanResultPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const farmDeskOn = useFarmDeskEnabled()
  const [scan, setScan] = useState<ScanRow | null>(null)
  const [prev, setPrev] = useState<ScanRow | null>(null)
  const [photos, setPhotos] = useState<string[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading')

  const load = async () => {
    setState('loading')
    const { data, error } = await supabase.from('farmbot_scans').select('*').eq('id', id).maybeSingle()
    if (error) { setState('error'); return }
    if (!data) { setState('missing'); return }
    const row = data as ScanRow
    setScan(row)
    setState('ready')
    const signed = await signFarmbotPhotos(row.image_paths || [])
    setPhotos((row.image_paths || []).map((p) => signed[p]).filter(Boolean))
    if (row.followup_of) {
      const { data: p } = await supabase.from('farmbot_scans').select('*').eq('id', row.followup_of).maybeSingle()
      setPrev((p as ScanRow) || null)
    }
  }

  useEffect(() => { load() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  const r = scan?.result
  const sev = SEVERITY_STYLE[r?.severity || 'none'] || SEVERITY_STYLE.none
  const conf = confidenceLabel(r?.confidence || 0)
  const lowConf = (r?.confidence || 0) < 55
  const isProduct = scan?.kind === 'product'

  const askFarmBot = () => {
    if (!scan || !r) return
    const q = `I scanned ${r.subject || scan.subject || 'something'} and FarmBot Scan said: "${r.title}". ${r.summary} What else should I know?`
    navigate(`/farmbot?ask=${encodeURIComponent(q.slice(0, 600))}`)
  }

  const findOnMarket = () => {
    if (!r?.market_search) return
    navigate(r.market_search.kind === 'equipment'
      ? `/equipment?q=${encodeURIComponent(r.market_search.query)}`
      : `/marketplace?q=${encodeURIComponent(r.market_search.query)}`)
  }

  return (
    <div className="sr">
      <style>{CSS}</style>
      <div className="sr-top">
        <button className="sr-icon" onClick={() => navigate('/farmbot/scans')} aria-label="Back"><Icon name="arrowLeft" size={22} color="var(--fx-text)" /></button>
        <h1>Scan result</h1>
        <button className="sr-icon" onClick={() => navigate('/farmbot/scan')} aria-label="New scan"><Icon name="camera" size={21} color="#16A34A" /></button>
      </div>

      <div className="sr-body">
        {state === 'loading' && (<><div className="sr-skel" /><div className="sr-skel" /></>)}
        {state === 'error' && <NetworkError onRetry={load} />}
        {state === 'missing' && (
          <div className="sr-card" style={{ textAlign: 'center' }}>
            <h3 style={{ justifyContent: 'center' }}>Scan not found</h3>
            <p style={{ fontSize: 13, color: 'var(--fx-muted)' }}>It may have been deleted.</p>
          </div>
        )}

        {state === 'ready' && scan && r && (
          <>
            {photos.length > 0 && (
              <div className="sr-photos">{photos.map((u) => <img key={u} src={u} alt="" />)}</div>
            )}

            {r.severity === 'emergency' && (
              <div className="sr-alert" style={{ background: '#DC2626', color: '#fff' }}>
                <h3>Act now</h3>
                {scan.kind === 'animal'
                  ? 'Separate the sick animals from the others, do not move or sell any animals, and call a veterinarian or your state veterinary office today.'
                  : 'This problem can spread fast. Act today and contact an extension officer or agronomist as soon as possible.'}
              </div>
            )}

            <div className="sr-head">
              <p className="sr-kind">{kindInfo(scan.kind).title}</p>
              <p className="sr-title">{lowConf && r.is_relevant && !/suspect|possibl|likely/i.test(r.title) ? `Possibly: ${r.title}` : r.title}</p>
              {r.subject && <p className="sr-subject">{r.subject}</p>}
              {r.is_relevant && (
                <>
                  <div className="sr-badges">
                    {!isProduct && <span className="sr-badge" style={{ background: sev.bg, color: sev.fg }}>{sev.label}</span>}
                    {r.contagious && <span className="sr-badge" style={{ background: 'var(--fx-tint-red)', color: 'var(--fx-red-text)' }}>Can spread</span>}
                    {r.see_expert && <span className="sr-badge" style={{ background: 'var(--fx-tint-blue)', color: 'var(--fx-blue-text)' }}>See an expert</span>}
                  </div>
                  <div className="sr-meter"><i style={{ width: `${r.confidence}%`, background: conf.color }} /></div>
                  <div className="sr-conf"><span style={{ color: conf.color }}>{conf.text}</span><span style={{ color: 'var(--fx-muted)' }}>{r.confidence}%</span></div>
                </>
              )}
              {r.summary && <p className="sr-summary">{r.summary}</p>}
            </div>

            {r.comparison && (
              <div className="sr-alert" style={{ background: TREND[r.comparison.trend].bg, color: TREND[r.comparison.trend].color }}>
                <h3>Compared with your earlier scan: {TREND[r.comparison.trend].label}</h3>
                {prev && <p style={{ fontSize: 12.5, marginBottom: 4 }}>Before ({fmtScanDate(prev.created_at)}): {prev.title}</p>}
                {r.comparison.note}
              </div>
            )}

            {(r.image_quality === 'poor' || lowConf) && r.retake_tip && (
              <div className="sr-alert" style={{ background: 'var(--fx-tint-amber)', color: 'var(--fx-amber-text)' }}>
                <h3>For a better answer</h3>
                {r.retake_tip}
              </div>
            )}

            {r.is_relevant && (
              <div className="sr-actions">
                <button className="sr-act" onClick={askFarmBot}>
                  <Icon name="robot" size={20} color="#16A34A" /><b>Ask FarmBot</b><span>Ask follow-up questions</span>
                </button>
                {!isProduct ? (
                  <button className="sr-act" onClick={() => navigate(`/farmbot/scan?kind=${scan.kind}&followup=${scan.id}${scan.subject ? `&subject=${encodeURIComponent(scan.subject)}` : ''}`)}>
                    <Icon name="refresh" size={20} color="#16A34A" /><b>Scan again later</b><span>See if it is getting better</span>
                  </button>
                ) : (
                  <button className="sr-act" onClick={() => navigate('/farmbot/scan?kind=product')}>
                    <Icon name="camera" size={20} color="#16A34A" /><b>Scan another</b><span>Identify another item</span>
                  </button>
                )}
                {r.market_search && (
                  <button className="sr-act" onClick={findOnMarket}>
                    <Icon name="cart" size={20} color="#16A34A" /><b>{isProduct ? 'Find on Farmxie' : 'Find inputs'}</b><span>Search for "{r.market_search.query}"</span>
                  </button>
                )}
                {farmDeskOn && (
                  <button className="sr-act" onClick={() => navigate(`/farm-desk/new?q=${encodeURIComponent(r.market_search?.query || r.title)}`)}>
                    <Icon name="briefcase" size={20} color="#16A34A" /><b>Farm Desk</b><span>Let our team find a supplier or expert</span>
                  </button>
                )}
              </div>
            )}

            {isProduct && r.product && (
              <div className="sr-card">
                <h3><Icon name="package" size={18} color="#16A34A" />About this product</h3>
                {r.product.name && <div className="sr-kv"><span>Name</span><b>{r.product.name}</b></div>}
                {r.product.local_names && <div className="sr-kv"><span>Local names</span>{r.product.local_names}</div>}
                {r.product.variety && <div className="sr-kv"><span>Variety / type</span>{r.product.variety}</div>}
                {r.product.quality && <div className="sr-kv"><span>Quality</span>{r.product.quality}</div>}
                {r.product.uses.length > 0 && <div className="sr-kv"><span>Uses</span>{r.product.uses.join(' · ')}</div>}
                {r.product.storage.length > 0 && (
                  <>
                    <p style={{ fontSize: 13, fontWeight: 800, marginTop: 10 }}>Storage and handling</p>
                    <ul className="sr-list">{r.product.storage.map((s) => <li key={s}><i className="sr-dot" />{s}</li>)}</ul>
                  </>
                )}
              </div>
            )}

            {r.signs_seen.length > 0 && (
              <div className="sr-card">
                <h3><Icon name="eye" size={18} color="#16A34A" />What FarmBot saw</h3>
                <ul className="sr-list">{r.signs_seen.map((s) => <li key={s}><i className="sr-dot" />{s}</li>)}</ul>
              </div>
            )}

            {r.do_now.length > 0 && (
              <div className="sr-card">
                <h3><Icon name="checkCircle" size={18} color="#16A34A" />What to do now</h3>
                <ol className="sr-list">{r.do_now.map((s, i) => <li key={s}><span className="sr-num">{i + 1}</span>{s}</li>)}</ol>
              </div>
            )}

            {r.other_possibilities.length > 0 && (
              <div className="sr-card">
                <h3><Icon name="helpCircle" size={18} color="#16A34A" />It could also be</h3>
                {r.other_possibilities.map((o) => (
                  <div key={o.name} className="sr-alt"><b>{o.name}</b>{o.why && <p>{o.why}</p>}</div>
                ))}
              </div>
            )}

            {r.prevention.length > 0 && (
              <div className="sr-card">
                <h3><Icon name="shield" size={18} color="#16A34A" />Prevent it next time</h3>
                <ul className="sr-list">{r.prevention.map((s) => <li key={s}><i className="sr-dot" />{s}</li>)}</ul>
              </div>
            )}

            {r.see_expert && (
              <div className="sr-alert" style={{ background: 'var(--fx-tint-blue)', color: 'var(--fx-blue-text)' }}>
                <h3>Confirm with an expert</h3>
                {r.expert_reason || 'A photo is not a full check. Confirm with a veterinarian, extension officer or agronomist before treating.'}
              </div>
            )}

            <p className="sr-foot">Scanned {fmtScanDate(scan.created_at)}. FarmBot Scan is an AI helper and can be wrong. Never use medicine or chemicals without following the label or an expert's advice.</p>
          </>
        )}
      </div>
    </div>
  )
}
