import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../supabaseClient'
import { useAuth } from '../AuthContext'
import Icon from '../Icons'
import { isPermissionError, removeFarmbotPhotos, uploadFarmbotPhotos } from '../farmbotPhotos'
import { KINDS, fetchScanUsage, kindInfo, runScan } from '../scanShared'
import type { ScanKind, ScanUsage } from '../scanShared'

// file = a new photo picked here; path = a photo already uploaded (sent over from a FarmBot chat)
type Pic = { id: string; file?: File; path?: string; url: string }
type FromChat = { paths?: string[]; urls?: string[]; note?: string }

const CSS = `
.scan{min-height:100vh;background:var(--fx-bg);color:var(--fx-text);padding-bottom:110px}
.scan p,.scan h1,.scan h2,.scan h3{margin:0}
.scan-top{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:10px;padding:calc(12px + env(safe-area-inset-top,0px)) 14px 12px;background:var(--fx-card);box-shadow:0 1px 4px rgba(0,0,0,.05)}
.scan-top h1{font-size:16px;font-weight:800;flex:1}
.scan-icon{cursor:pointer;display:flex;padding:4px;background:none;border:0}
.scan-body{max-width:640px;margin:0 auto;padding:16px 14px}
.scan-hero{background:linear-gradient(135deg,#14532D,#16A34A);color:#fff;border-radius:18px;padding:18px;margin-bottom:16px}
.scan-hero h2{font-size:19px;font-weight:800}
.scan-hero p{font-size:13px;opacity:.92;margin-top:6px;line-height:1.45}
.scan-kind{display:flex;align-items:center;gap:14px;width:100%;text-align:left;background:var(--fx-card);border:1.5px solid var(--fx-border);border-radius:16px;padding:16px;margin-bottom:10px;cursor:pointer;color:var(--fx-text);font:inherit}
.scan-kind:active{transform:scale(.99)}
.scan-kind .ic{width:46px;height:46px;border-radius:14px;background:var(--fx-tint-green);display:flex;align-items:center;justify-content:center;flex-shrink:0}
.scan-kind h3{font-size:15px;font-weight:800}
.scan-kind p{font-size:12.5px;color:var(--fx-muted);margin-top:3px}
.scan-steps{display:flex;gap:6px;margin-bottom:14px}
.scan-steps i{flex:1;height:4px;border-radius:2px;background:var(--fx-border)}
.scan-steps i.on{background:#16A34A}
.scan-card{background:var(--fx-card);border:1px solid var(--fx-border);border-radius:16px;padding:16px;margin-bottom:12px}
.scan-card h3{font-size:15px;font-weight:800;margin-bottom:10px}
.scan-tips{list-style:none;padding:0;margin:0}
.scan-tips li{display:flex;gap:8px;font-size:13px;line-height:1.45;color:var(--fx-text);padding:4px 0}
.scan-pics{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:12px}
.scan-pic{position:relative;aspect-ratio:1;border-radius:12px;overflow:hidden;background:var(--fx-grey1)}
.scan-pic img{width:100%;height:100%;object-fit:cover;display:block}
.scan-pic button{position:absolute;top:4px;right:4px;width:24px;height:24px;border-radius:50%;border:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;cursor:pointer}
.scan-add{aspect-ratio:1;border-radius:12px;border:2px dashed var(--fx-border2);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;cursor:pointer;color:var(--fx-muted);font-size:11.5px;font-weight:700;background:none;font-family:inherit}
.scan-field{margin-bottom:14px}
.scan-field label{display:block;font-size:13px;font-weight:700;margin-bottom:6px}
.scan-field input{width:100%;box-sizing:border-box;padding:11px 12px;border:1px solid var(--fx-border);border-radius:10px;font-size:14px;background:var(--fx-bg);color:var(--fx-text);font-family:inherit}
.scan-chips{display:flex;flex-wrap:wrap;gap:6px}
.scan-chip{border:1px solid var(--fx-border);background:var(--fx-bg);color:var(--fx-text);border-radius:999px;padding:7px 12px;font-size:12.5px;font-weight:600;cursor:pointer;font-family:inherit}
.scan-chip.on{background:#16A34A;border-color:#16A34A;color:#fff}
.scan-bar{position:fixed;left:0;right:0;bottom:0;z-index:6;background:var(--fx-card);border-top:1px solid var(--fx-border);padding:12px 14px calc(12px + env(safe-area-inset-bottom,0px))}
.scan-bar-in{max-width:640px;margin:0 auto;display:flex;gap:10px}
.scan-btn{flex:1;border:0;border-radius:12px;padding:14px;font-size:15px;font-weight:800;cursor:pointer;font-family:inherit;background:#16A34A;color:#fff}
.scan-btn.ghost{flex:0 0 auto;background:var(--fx-bg);color:var(--fx-text);border:1px solid var(--fx-border);padding:14px 18px}
.scan-btn:disabled{opacity:.5;cursor:default}
.scan-err{background:var(--fx-tint-red);color:var(--fx-red-text);border-radius:12px;padding:12px;font-size:13px;margin-bottom:12px;line-height:1.45}
.scan-upsell{background:var(--fx-tint-amber);border:1px solid var(--fx-bd-amber);border-radius:16px;padding:16px;margin-bottom:14px}
.scan-upsell h3{font-size:15px;font-weight:800;color:var(--fx-amber-text)}
.scan-upsell p{font-size:13px;color:var(--fx-amber-text);margin-top:4px;line-height:1.45}
.scan-busy{position:fixed;inset:0;z-index:20;background:rgba(10,20,12,.82);display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;gap:16px;padding:24px;text-align:center}
.scan-ring{width:88px;height:88px;border-radius:50%;border:4px solid rgba(255,255,255,.2);border-top-color:#4ADE80;animation:scanspin 1s linear infinite}
@keyframes scanspin{to{transform:rotate(360deg)}}
.scan-note{font-size:11.5px;color:var(--fx-muted);line-height:1.45;margin-top:6px}
`

const BUSY_STEPS = ['Uploading photos…', 'Looking closely at the photos…', 'Checking signs and possible causes…', 'Preparing your advice…']

export default function ScanPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [params] = useSearchParams()
  const routeState = (useLocation().state || null) as FromChat | null
  const followupOf = params.get('followup')
  const presetKind = params.get('kind') as ScanKind | null

  const [kind, setKind] = useState<ScanKind | null>(presetKind && KINDS.some((k) => k.kind === presetKind) ? presetKind : null)
  const [step, setStep] = useState<1 | 2 | 3>(presetKind ? 2 : 1)
  const [pics, setPics] = useState<Pic[]>(() => {
    const paths = Array.isArray(routeState?.paths) ? routeState!.paths : []
    const urls = Array.isArray(routeState?.urls) ? routeState!.urls : []
    return paths.slice(0, 5).map((path, i) => ({ id: `chat-${i}`, path, url: urls[i] || '' })).filter((p) => !!p.url)
  })
  const fromChat = pics.some((p) => !!p.path)
  const [subject, setSubject] = useState(params.get('subject') || '')
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    const note = (routeState?.note || '').trim()
    const init: Record<string, string> = {}
    if (note) init['Question asked in chat'] = note.slice(0, 300)
    return init
  })
  const [location, setLocation] = useState('')
  const [usage, setUsage] = useState<ScanUsage | null>(null)
  const [busy, setBusy] = useState(false)
  const [busyStep, setBusyStep] = useState(0)
  const [error, setError] = useState('')
  const [upgrade, setUpgrade] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const camRef = useRef<HTMLInputElement>(null)

  const maxPhotos = Math.max(1, Math.min(5, usage?.photos || 3))
  const locked = usage !== null && usage.limit <= 0

  useEffect(() => {
    fetchScanUsage().then(setUsage)
    if (!user) return
    supabase.from('farm_profiles').select('farm_location').eq('user_id', user.id).maybeSingle().then(({ data }) => {
      if (data?.farm_location) setLocation((cur) => cur || data.farm_location)
    })
  }, [user])

  useEffect(() => () => { pics.forEach((p) => { if (p.file) URL.revokeObjectURL(p.url) }) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!busy) return
    setBusyStep(0)
    const t = setInterval(() => setBusyStep((s) => Math.min(BUSY_STEPS.length - 1, s + 1)), 3500)
    return () => clearInterval(t)
  }, [busy])

  const info = kind ? kindInfo(kind) : null

  const addFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const files: File[] = Array.from((e.target.files || []) as ArrayLike<File>).filter((f) => f.type.startsWith('image/'))
    e.target.value = ''
    if (files.length === 0) return
    setError('')
    setPics((cur) => {
      const room = maxPhotos - cur.length
      if (files.length > room) {
        if (usage?.trial) { setUpgrade(true) }
        else setError(`You can add up to ${maxPhotos} photos per scan.`)
      }
      return [...cur, ...files.slice(0, Math.max(0, room)).map((file) => ({ id: Math.random().toString(36).slice(2), file, url: URL.createObjectURL(file) }))]
    })
  }

  const removePic = (id: string) => setPics((cur) => {
    const p = cur.find((x) => x.id === id)
    if (p?.file) URL.revokeObjectURL(p.url)
    return cur.filter((x) => x.id !== id)
  })

  const submit = async () => {
    if (!user || !kind || pics.length === 0) return
    setBusy(true)
    setError('')
    setUpgrade(false)
    // Photos from the chat are already uploaded (and must be kept for the chat); only new ones are uploaded now.
    const kept = pics.map((p) => p.path).filter((p): p is string => !!p && p.startsWith(`${user.id}/`))
    let added: string[] = []
    try {
      const files = pics.map((p) => p.file).filter((f): f is File => !!f)
      if (files.length > 0) added = await uploadFarmbotPhotos(user.id, files)
    } catch (e) {
      setBusy(false)
      if (isPermissionError(e)) { setUpgrade(true); setError("You've reached your limit. Upgrade to Premium to keep scanning.") }
      else setError('Your photos could not be uploaded. Check your connection and try again.')
      return
    }
    const paths = [...kept, ...added]
    const res = await runScan({ kind, image_paths: paths, keep_paths: kept, subject: subject.trim(), answers, location: location.trim(), followup_of: followupOf })
    if (res.id) {
      navigate(`/farmbot/scan/${res.id}`, { replace: true })
      return
    }
    // The server removes photos on its own errors; a network failure may leave them, so clean up here too.
    if (res.code === 'network') await removeFarmbotPhotos(added)
    setBusy(false)
    if (res.code === 'scan_premium' || (res.code === 'scan_limit' && res.usage && !res.usage.premium)) setUpgrade(true)
    if (res.usage) setUsage(res.usage)
    setError(res.error || 'Something went wrong. Please try again.')
  }

  const back = () => {
    if (step === 1 || (step === 2 && presetKind)) navigate(-1)
    else setStep((s) => (s - 1) as 1 | 2 | 3)
  }

  return (
    <div className="scan">
      <style>{CSS}</style>
      <div className="scan-top">
        <button className="scan-icon" onClick={back} aria-label="Back"><Icon name="arrowLeft" size={22} color="var(--fx-text)" /></button>
        <h1>{followupOf ? 'Scan again to compare' : 'FarmBot Scan'}</h1>
        <button className="scan-icon" onClick={() => navigate('/farmbot/scans')} aria-label="My scans"><Icon name="clock" size={21} color="#16A34A" /></button>
      </div>

      <div className="scan-body">
        {step > 1 && (
          <div className="scan-steps"><i className="on" /><i className={step >= 3 ? 'on' : ''} /></div>
        )}

        {(locked || upgrade) && (
          <div className="scan-upsell">
            <h3>{usage?.trial || upgrade ? "You've reached your limit" : 'Unlock FarmBot Scan'}</h3>
            <p>Take a photo of a sick animal, a crop problem or any farm product, and FarmBot tells you what it is and what to do next.</p>
            <button className="scan-btn" style={{ marginTop: 12, width: '100%' }} onClick={() => navigate('/premium')}>Upgrade to Premium</button>
          </div>
        )}

        {error && !upgrade && <div className="scan-err">{error}</div>}

        {step === 1 && (
          <>
            <div className="scan-hero">
              <h2>What do you want to scan?</h2>
              <p>{fromChat
                ? `Your ${pics.length === 1 ? 'photo' : `${pics.length} photos`} from the chat will be used. Choose what it shows for a full report.`
                : 'Take clear photos and FarmBot will check for diseases, pests and problems, or tell you what a product is.'}</p>
            </div>
            {KINDS.map((k) => (
              <button key={k.kind} className="scan-kind" onClick={() => { setKind(k.kind); setAnswers((cur) => { const q = cur['Question asked in chat']; const next: Record<string, string> = {}; if (q) next['Question asked in chat'] = q; return next }); setStep(2) }}>
                <span className="ic"><Icon name={k.icon} size={24} color="#16A34A" /></span>
                <span style={{ flex: 1 }}>
                  <h3>{k.title}</h3>
                  <p>{k.sub}</p>
                </span>
                <Icon name="chevronRight" size={18} color="var(--fx-muted)" />
              </button>
            ))}
            <p className="scan-note">FarmBot Scan is an AI helper. It can be wrong, and a photo is not a full check. For serious problems, always confirm with a veterinarian, extension officer or agronomist.</p>
          </>
        )}

        {step === 2 && info && (
          <>
            <div className="scan-card">
              <h3>{info.title}: take good photos</h3>
              <ul className="scan-tips">
                {info.tips.map((t) => (
                  <li key={t}><Icon name="checkCircle" size={16} color="#16A34A" />{t}</li>
                ))}
              </ul>
              <div className="scan-pics">
                {pics.map((p) => (
                  <div key={p.id} className="scan-pic">
                    <img src={p.url} alt="" />
                    <button onClick={() => removePic(p.id)} aria-label="Remove photo"><Icon name="close" size={14} color="#fff" /></button>
                  </div>
                ))}
                {pics.length < maxPhotos && (
                  <>
                    <button className="scan-add" onClick={() => camRef.current?.click()}><Icon name="camera" size={22} color="var(--fx-muted)" />Camera</button>
                    {pics.length < maxPhotos - 1 && (
                      <button className="scan-add" onClick={() => fileRef.current?.click()}><Icon name="image" size={22} color="var(--fx-muted)" />Gallery</button>
                    )}
                  </>
                )}
              </div>
              <p className="scan-note">{usage && !usage.trial ? `Up to ${maxPhotos} photos. ` : ''}More angles give a better answer.</p>
              <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={addFiles} />
              <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={addFiles} />
            </div>
          </>
        )}

        {step === 3 && info && (
          <div className="scan-card">
            <h3>A few quick questions</h3>
            <div className="scan-field">
              <label>{info.subjectLabel}</label>
              <input value={subject} maxLength={80} onChange={(e) => setSubject(e.target.value)} placeholder={info.subjectPlaceholder} />
            </div>
            {info.questions.map((q) => (
              <div key={q.key} className="scan-field">
                <label>{q.label}</label>
                {q.options ? (
                  <div className="scan-chips">
                    {q.options.map((o) => (
                      <button key={o} className={`scan-chip${answers[q.key] === o ? ' on' : ''}`}
                        onClick={() => setAnswers((a) => ({ ...a, [q.key]: a[q.key] === o ? '' : o }))}>{o}</button>
                    ))}
                  </div>
                ) : (
                  <input value={answers[q.key] || ''} maxLength={200} placeholder={q.placeholder}
                    onChange={(e) => setAnswers((a) => ({ ...a, [q.key]: e.target.value }))} />
                )}
              </div>
            ))}
            <div className="scan-field">
              <label>Where is the farm?</label>
              <input value={location} maxLength={120} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Gwarzo, Kano State" />
              <p className="scan-note">Helps FarmBot consider local diseases and weather.</p>
            </div>
          </div>
        )}
      </div>

      {step > 1 && (
        <div className="scan-bar">
          <div className="scan-bar-in">
            <button className="scan-btn ghost" onClick={back}>Back</button>
            {step === 2 ? (
              <button className="scan-btn" disabled={pics.length === 0} onClick={() => { setError(''); setStep(3) }}>Continue</button>
            ) : (
              <button className="scan-btn" disabled={busy || pics.length === 0 || locked} onClick={submit}>Scan now</button>
            )}
          </div>
        </div>
      )}

      {busy && (
        <div className="scan-busy">
          <div className="scan-ring" />
          <p style={{ fontSize: 16, fontWeight: 800 }}>{BUSY_STEPS[busyStep]}</p>
          <p style={{ fontSize: 12.5, opacity: 0.8 }}>This usually takes 10 to 30 seconds.</p>
        </div>
      )}
    </div>
  )
}
