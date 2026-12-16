import { supabase } from './supabaseClient'

// FarmBot Scan: shared types and helpers for the scan pages.
// Scans are created only by the farmbot-scan edge function; the app reads its own rows.

export type ScanKind = 'animal' | 'crop' | 'product'

export type ScanResult = {
  is_relevant: boolean
  image_quality: 'good' | 'poor'
  retake_tip: string
  title: string
  subject: string
  category: string
  confidence: number
  severity: 'none' | 'low' | 'medium' | 'high' | 'emergency'
  contagious: boolean
  summary: string
  signs_seen: string[]
  other_possibilities: { name: string; why: string }[]
  do_now: string[]
  prevention: string[]
  see_expert: boolean
  expert_reason: string
  product: { name: string; local_names: string; variety: string; quality: string; uses: string[]; storage: string[] } | null
  market_search: { kind: 'marketplace' | 'equipment'; query: string } | null
  comparison: { trend: 'better' | 'same' | 'worse' | 'unclear'; note: string } | null
}

export type ScanRow = {
  id: string
  kind: ScanKind
  subject: string | null
  answers: Record<string, string>
  image_paths: string[]
  location_text: string | null
  result: ScanResult
  title: string
  category: string
  confidence: number
  severity: string
  contagious: boolean
  followup_of: string | null
  created_at: string
}

export type ScanUsage = { used: number; limit: number; premium: boolean; photos: number; trial?: boolean }

export type Question = { key: string; label: string; placeholder?: string; options?: string[] }

export const KINDS: { kind: ScanKind; title: string; sub: string; icon: string; tips: string[]; subjectLabel: string; subjectPlaceholder: string; questions: Question[] }[] = [
  {
    kind: 'animal',
    title: 'Animal health',
    sub: 'Check a sick or weak animal',
    icon: 'heart',
    subjectLabel: 'Which animal?',
    subjectPlaceholder: 'e.g. goat, broiler chicken, cow',
    tips: [
      'Take one photo of the whole animal in good daylight',
      'Take a close-up of the problem area (eyes, mouth, skin, legs or droppings)',
      'Hold the phone steady and avoid shadows',
    ],
    questions: [
      { key: 'Age', label: 'How old is it?', placeholder: 'e.g. 4 weeks, 2 years' },
      { key: 'Signs started', label: 'When did the signs start?', options: ['Today', '2-3 days', 'About a week', 'Longer'] },
      { key: 'Eating', label: 'Is it eating and drinking?', options: ['Yes, normally', 'Less than usual', 'Not at all'] },
      { key: 'Others affected', label: 'Are other animals sick or dying?', options: ['No, only this one', 'A few', 'Many', 'Some have died'] },
      { key: 'Notes', label: 'Anything else? (optional)', placeholder: 'e.g. coughing, diarrhoea, recent vaccination' },
    ],
  },
  {
    kind: 'crop',
    title: 'Crop problem',
    sub: 'Find disease, pests or poor growth',
    icon: 'seedling',
    subjectLabel: 'Which crop?',
    subjectPlaceholder: 'e.g. maize, tomato, rice',
    tips: [
      'Take a close-up of the affected leaf, stem or fruit',
      'Take one photo of the underside of the leaf if you see spots or insects',
      'Take one photo of the whole plant',
    ],
    questions: [
      { key: 'Crop age', label: 'How old is the crop?', placeholder: 'e.g. 3 weeks after planting, flowering' },
      { key: 'Spread', label: 'How much of the farm is affected?', options: ['A few plants', 'One area', 'Most of the farm'] },
      { key: 'Signs started', label: 'When did you notice it?', options: ['Today', 'This week', 'More than a week ago'] },
      { key: 'Recent weather', label: 'Recent weather', options: ['Very rainy', 'Normal', 'Very dry or hot'] },
      { key: 'Notes', label: 'Anything else? (optional)', placeholder: 'e.g. sprayed last week, used fertilizer' },
    ],
  },
  {
    kind: 'product',
    title: 'Identify a product',
    sub: 'Name a crop, seed, input or tool',
    icon: 'package',
    subjectLabel: 'What do you think it is? (optional)',
    subjectPlaceholder: 'e.g. a type of beans, a fertilizer bag',
    tips: [
      'Place the item on a plain surface in good light',
      'Take a close-up so the shape, colour and texture are clear',
      'For bags or bottles, include the label',
    ],
    questions: [
      { key: 'Purpose', label: 'What do you want to know?', options: ['What it is', 'Its quality', 'How to use it', 'How to store it'] },
      { key: 'Notes', label: 'Anything else? (optional)', placeholder: 'e.g. bought at the market in Kano' },
    ],
  },
]

export const kindInfo = (k: ScanKind) => KINDS.find((x) => x.kind === k) ?? KINDS[0]

export const SEVERITY_STYLE: Record<string, { label: string; bg: string; fg: string }> = {
  none: { label: 'No problem seen', bg: 'var(--fx-tint-green)', fg: 'var(--fx-green-deep)' },
  low: { label: 'Mild', bg: 'var(--fx-tint-green)', fg: 'var(--fx-green-deep)' },
  medium: { label: 'Needs attention', bg: 'var(--fx-tint-amber)', fg: 'var(--fx-amber-text)' },
  high: { label: 'Serious', bg: 'var(--fx-tint-red)', fg: 'var(--fx-red-text)' },
  emergency: { label: 'Emergency', bg: '#DC2626', fg: '#FFFFFF' },
}

export function confidenceLabel(c: number): { text: string; color: string } {
  if (c >= 75) return { text: 'High confidence', color: '#16A34A' }
  if (c >= 55) return { text: 'Medium confidence', color: '#D97706' }
  return { text: 'Low confidence', color: '#DC2626' }
}

export async function fetchScanUsage(): Promise<ScanUsage | null> {
  const { data, error } = await supabase.rpc('farmbot_scan_usage')
  if (error || !data) return null
  return data as ScanUsage
}

export type ScanResponse = { id?: string; result?: ScanResult; usage?: ScanUsage; code?: string; error?: string }

export async function runScan(body: {
  kind: ScanKind
  image_paths: string[]
  keep_paths?: string[] // photos that belong to a chat and must not be deleted if the scan fails
  subject?: string
  answers?: Record<string, string>
  location?: string
  followup_of?: string | null
}): Promise<ScanResponse> {
  const { data, error } = await supabase.functions.invoke('farmbot-scan', { body })
  if (error) {
    // Error responses (4xx) still carry a JSON body with a friendly message
    try {
      const ctx = (error as { context?: Response }).context
      if (ctx && typeof ctx.json === 'function') {
        const j = await ctx.json()
        if (j && typeof j === 'object') return j as ScanResponse
      }
    } catch { /* ignore */ }
    return { code: 'network', error: 'Could not reach FarmBot. Check your connection and try again.' }
  }
  return (data || {}) as ScanResponse
}

export const fmtScanDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
