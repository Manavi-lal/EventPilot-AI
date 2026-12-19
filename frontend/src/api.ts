export async function j(url: string, opt?: RequestInit) {
  const r = await fetch(url, opt)
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || r.statusText)
  return r.json()
}

export const send = (url: string, method: string, body?: any) =>
  j(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

// Reads the backend's server-sent events (real LangGraph execution states).
export async function stream(url: string, body: any, onEvent: (e: any) => void) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!r.ok || !r.body) throw new Error('Backend request failed (' + r.status + ')')
  const rd = r.body.getReader()
  const dec = new TextDecoder()
  let buf = ''
  for (;;) {
    const { done, value } = await rd.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    const parts = buf.split('\n\n')
    buf = parts.pop() || ''
    for (const p of parts) {
      if (p.startsWith('data: ')) onEvent(JSON.parse(p.slice(6)))
    }
  }
}

export const inr = (n: number | undefined | null) =>
  '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN')

export const normalizeStatus = (s: string | undefined): 'Not Started' | 'In Progress' | 'Blocked' | 'Completed' => {
  const v = (s || '').trim().toLowerCase()
  if (v === 'done' || v === 'completed') return 'Completed'
  if (v === 'in_progress' || v === 'in progress') return 'In Progress'
  if (v === 'blocked') return 'Blocked'
  return 'Not Started'
}
