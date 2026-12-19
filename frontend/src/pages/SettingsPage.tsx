import { RefreshCw, CheckCircle2, AlertTriangle, Database, Cpu } from 'lucide-react'
import { j } from '../api'
import { AppCtx } from '../types'
import { Panel, PageHeader } from '../components/ui'
import { useState } from 'react'

export default function SettingsPage({ health, seedDemo, reload }: AppCtx & { refreshHealth?: () => void }) {
  const [live, setLive] = useState(health)
  const [checking, setChecking] = useState(false)

  const checkNow = async () => {
    setChecking(true)
    try {
      const h = await j('/api/health')
      setLive(h)
      await reload()
    } catch {
      setLive(null)
    }
    setChecking(false)
  }

  const h = live || health

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Settings & AI Status"
        subtitle="Local Ollama inference configuration, model verification, and demonstration data controls."
      />

      <Panel
        title="Local AI Engine (Ollama)"
        right={
          <button
            onClick={checkNow}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sand bg-cream px-3 py-1.5 text-xs font-medium hover:border-lagoon"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} /> Test Connection
          </button>
        }
      >
        {!h ? (
          <div className="flex items-center gap-2 text-sm text-terra">
            <AlertTriangle className="h-4 w-4" /> Backend API is unreachable on port 8000.
          </div>
        ) : (
          <div className="space-y-4 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-sand/60 bg-cream/60 p-3.5">
                <div className="text-xs text-espresso/60">Active Provider & Endpoint</div>
                <div className="mt-1 font-semibold text-espresso">
                  {h.provider.toUpperCase()} · {h.ollama_url || 'http://localhost:11434'}
                </div>
              </div>
              <div className="rounded-xl border border-sand/60 bg-cream/60 p-3.5">
                <div className="text-xs text-espresso/60">Configured Model</div>
                <div className="mt-1 flex items-center gap-1.5 font-semibold text-lagoon-deep">
                  <Cpu className="h-4 w-4" /> {h.model}
                </div>
              </div>
            </div>

            {h.ollama_reachable && h.model_available ? (
              <div className="flex items-center gap-2 rounded-xl border border-palm/30 bg-palm/10 p-3.5 text-xs font-medium text-palm">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Connected to local Ollama server and verified model '{h.model}' is ready. Zero paid API credits required.
              </div>
            ) : (
              <div className="flex items-start gap-2 rounded-xl border border-terra/40 bg-terra/10 p-3.5 text-xs text-terra">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <b>Ollama Check Warning:</b> {h.error || 'Ensure Ollama is running locally and qwen2.5:3b is pulled.'}
                </div>
              </div>
            )}

            {h.models?.length > 0 && (
              <div className="text-xs text-espresso/70">
                <b>Installed Ollama Models:</b> {h.models.join(', ')}
              </div>
            )}
          </div>
        )}
      </Panel>

      <Panel title="Demonstration Dataset" subtitle="Seed or inspect the mentor demonstration event in SQLite">
        <p className="text-xs text-espresso/75">
          Load the complete <strong>National AI and Technology Hackathon</strong> (Bhubaneswar, Odisha · 2 days · 300 participants · ₹5,00,000 budget)
          including 12 execution tasks, 10 budget categories, recorded actual expenses, 2-day schedule, 8 department leads, and 5 mapped risks.
        </p>
        <button
          onClick={seedDemo}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-lagoon px-4 py-2 text-xs font-medium text-paper hover:bg-lagoon-deep"
        >
          <Database className="h-4 w-4" /> Load National AI Hackathon Demo
        </button>
      </Panel>
    </div>
  )
}
