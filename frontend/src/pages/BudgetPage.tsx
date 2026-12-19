import { useEffect, useState } from 'react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, PieChart, Pie, Cell } from 'recharts'
import { AlertTriangle, Plus, Trash2, Wallet, TrendingUp, ShieldCheck } from 'lucide-react'
import { send, j, inr } from '../api'
import { AppCtx } from '../types'
import { Panel, PageHeader, StatCard, EmptyState } from '../components/ui'

const COLORS = ['#12858F', '#4E6B3A', '#C25934', '#9A846B', '#0B4F57', '#7F9E9C', '#D49A6A', '#607D8B']

export default function BudgetPage({ ev, upsert, setView, seedDemo }: AppCtx) {
  const [cats, setCats] = useState<any[]>(ev?.plan?.budget?.categories || [])
  const [expForm, setExpForm] = useState({ category: 'Venue', description: '', amount: '', vendor: '', paid_on: '' })

  useEffect(() => {
    setCats(ev?.plan?.budget?.categories || [])
    if (ev?.plan?.budget?.categories?.[0]?.name) {
      setExpForm(f => ({ ...f, category: ev.plan.budget.categories[0].name }))
    }
  }, [ev?.id, ev?.plan?.budget])

  if (!ev) {
    return (
      <div>
        <PageHeader title="Budget Intelligence" subtitle="Planned vs actual expense tracking, financial health, and cost optimizations." />
        <EmptyState setView={setView} seedDemo={seedDemo} />
      </div>
    )
  }

  const b = ev.plan.budget
  const totalBudget = Number(ev.requirements?.budget_inr || 0)
  const expenses = ev.expenses || []

  const allocatedCats = cats.reduce((s, c) => s + Number(c.allocated || 0), 0)
  const estimatedTotal = cats.reduce((s, c) => s + Number(c.estimated || 0), 0)
  const actualTotal = expenses.reduce((s, x) => s + Number(x.amount || 0), 0)
  const contingency = Number(b.contingency || 0)
  const revenue =
    Number(b.revenue ?? 0) ||
    Number(ev.requirements?.sponsorship_amount || 0) +
      Number(ev.requirements?.ticket_revenue || 0) +
      Number(ev.requirements?.registration_revenue || 0) +
      Number(ev.requirements?.other_revenue || 0)
  const remainingFromBudget = totalBudget - actualTotal
  const netPosition = revenue - (actualTotal > 0 ? actualTotal : estimatedTotal)
  const utilisationPct = totalBudget > 0 ? Math.round((actualTotal / totalBudget) * 100) : 0

  const actualByCategory: Record<string, number> = {}
  expenses.forEach(x => {
    actualByCategory[x.category] = (actualByCategory[x.category] || 0) + Number(x.amount || 0)
  })

  const chartData = cats.map(c => ({
    name: c.name,
    Allocated: Number(c.allocated || 0),
    Estimated: Number(c.estimated || 0),
    Actual: actualByCategory[c.name] || 0,
  }))

  const saveCategories = async (next: any[]) => {
    const updated = await send(`/api/events/${ev.id}/plan`, 'PUT', {
      budget: { ...b, categories: next },
    })
    upsert(updated)
  }

  const addExpense = async (e: any) => {
    e.preventDefault()
    if (!expForm.description.trim() || !Number(expForm.amount)) return
    const updated = await send(`/api/events/${ev.id}/expenses`, 'POST', {
      category: expForm.category,
      description: expForm.description,
      amount: Number(expForm.amount),
      vendor: expForm.vendor,
      paid_on: expForm.paid_on,
    })
    upsert(updated)
    setExpForm(f => ({ ...f, description: '', amount: '', vendor: '', paid_on: '' }))
  }

  const deleteExpense = async (id: number) => {
    const updated = await j(`/api/events/${ev.id}/expenses/${id}`, { method: 'DELETE' })
    upsert(updated)
  }

  const overAllocated = allocatedCats + contingency > totalBudget + 1

  return (
    <div className="space-y-6">
      <PageHeader
        title="Budget Intelligence"
        subtitle={`${ev.name} · Clear separation of Allocated, Estimated, and Recorded Actual Spend`}
      />

      {/* Financial KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total Budget" value={inr(totalBudget)} hint={`Allocated + Cont.: ${inr(allocatedCats + contingency)}`} icon={Wallet} />
        <StatCard label="Estimated Expenditure" value={inr(estimatedTotal)} hint={`Est. remaining: ${inr(totalBudget - estimatedTotal)}`} tone="teal" />
        <StatCard label="Actual Recorded Spend" value={inr(actualTotal)} hint={`${utilisationPct}% of total budget utilised`} tone={actualTotal > totalBudget ? 'warn' : 'green'} />
        <StatCard label="Remaining & Reserve" value={inr(remainingFromBudget)} hint={`Contingency reserve: ${inr(contingency)}`} icon={ShieldCheck} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Projected Revenue" value={inr(revenue)} hint="Sponsorship + registrations + tickets" icon={TrendingUp} />
        <StatCard
          label="Net Financial Position"
          value={inr(netPosition)}
          hint={netPosition >= 0 ? 'Projected surplus / break-even' : 'Projected deficit vs revenue'}
          tone={netPosition >= 0 ? 'green' : 'warn'}
        />
        <StatCard label="Recorded Transactions" value={expenses.length} hint="Persisted in SQLite expense ledger" />
      </div>

      {(overAllocated || estimatedTotal > totalBudget || actualTotal > totalBudget) && (
        <div className="flex items-start gap-3 rounded-2xl border border-terra/40 bg-terra/10 p-4 text-sm text-terra">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <b>Overspending Warning:</b>{' '}
            {overAllocated
              ? `Category allocations plus contingency exceed total budget by ${inr(allocatedCats + contingency - totalBudget)}. `
              : ''}
            {estimatedTotal > totalBudget
              ? `Estimated spend exceeds total budget by ${inr(estimatedTotal - totalBudget)}.`
              : ''}
          </div>
        </div>
      )}

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Planned vs Estimated vs Actual Spending" subtitle="Category-level financial comparison">
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tickFormatter={v => `₹${Math.round(v / 1000)}k`} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: any) => inr(v)} />
                <Legend />
                <Bar dataKey="Allocated" fill="#12858F" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Estimated" fill="#D49A6A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Actual" fill="#4E6B3A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Allocation Distribution" subtitle="Share of budget across categories + contingency">
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={[...cats.map(c => ({ name: c.name, value: c.allocated })), { name: 'Contingency', value: contingency }]}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={55}
                  outerRadius={95}
                  paddingAngle={2}
                >
                  {cats.concat([0]).map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: any) => inr(v)} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Category Table */}
      <Panel title="Category Allocations" subtitle="Edit allocated amounts inline; totals recalculate automatically in Python">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-sand/70 text-espresso/60">
                <th className="py-2.5">Category</th>
                <th className="py-2.5">Allocated (₹)</th>
                <th className="py-2.5">Estimated (₹)</th>
                <th className="py-2.5">Actual Recorded (₹)</th>
                <th className="py-2.5">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sand/50">
              {cats.map((c, idx) => {
                const act = actualByCategory[c.name] || 0
                return (
                  <tr key={c.name}>
                    <td className="py-2.5 font-medium text-espresso">{c.name}</td>
                    <td className="py-2.5">
                      <input
                        type="number"
                        value={c.allocated}
                        onChange={e => setCats(cats.map((x, k) => (k === idx ? { ...x, allocated: Number(e.target.value) || 0 } : x)))}
                        onBlur={() => saveCategories(cats)}
                        className="w-28 rounded-lg border border-sand bg-cream px-2 py-1 text-xs"
                      />
                    </td>
                    <td className={`py-2.5 ${c.estimated > c.allocated ? 'font-semibold text-terra' : ''}`}>{inr(c.estimated)}</td>
                    <td className={`py-2.5 font-medium ${act > c.allocated ? 'text-terra' : 'text-palm'}`}>{inr(act)}</td>
                    <td className="py-2.5 text-espresso/65">{c.notes}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Record Actual Expense & Ledger */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Record Actual Expense" subtitle="Track real vendor payments separately from estimates">
          <form onSubmit={addExpense} className="grid gap-3 sm:grid-cols-2">
            <select
              value={expForm.category}
              onChange={e => setExpForm({ ...expForm, category: e.target.value })}
              className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs"
            >
              {cats.map(c => <option key={c.name}>{c.name}</option>)}
            </select>
            <input
              required
              type="number"
              min={1}
              value={expForm.amount}
              onChange={e => setExpForm({ ...expForm, amount: e.target.value })}
              placeholder="Amount (₹) *"
              className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs"
            />
            <input
              required
              value={expForm.description}
              onChange={e => setExpForm({ ...expForm, description: e.target.value })}
              placeholder="Description (e.g. Stage AV advance) *"
              className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs sm:col-span-2"
            />
            <input
              value={expForm.vendor}
              onChange={e => setExpForm({ ...expForm, vendor: e.target.value })}
              placeholder="Vendor name"
              className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs"
            />
            <input
              type="date"
              value={expForm.paid_on}
              onChange={e => setExpForm({ ...expForm, paid_on: e.target.value })}
              className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs"
            />
            <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-lagoon px-4 py-2 text-xs font-medium text-paper hover:bg-lagoon-deep sm:col-span-2">
              <Plus className="h-3.5 w-3.5" /> Record Expense
            </button>
          </form>

          {b.optimizations?.length > 0 && (
            <div className="mt-5 border-t border-sand/50 pt-4">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-espresso/60">Cost-Saving Recommendations</h4>
              <ul className="list-disc space-y-1 pl-4 text-xs text-espresso/80">
                {b.optimizations.map((o, i) => <li key={i}>{o}</li>)}
              </ul>
            </div>
          )}
        </Panel>

        <Panel title="Actual Expense Ledger" subtitle={`${expenses.length} recorded payment(s)`}>
          {expenses.length ? (
            <div className="max-h-80 space-y-2 overflow-y-auto">
              {expenses.map(x => (
                <div key={x.id} className="flex items-center justify-between gap-3 rounded-xl border border-sand/50 bg-cream/60 px-3.5 py-2.5 text-xs">
                  <div>
                    <div className="font-semibold text-espresso">{x.description}</div>
                    <div className="text-espresso/60">
                      {x.category} {x.vendor ? `· ${x.vendor}` : ''} {x.paid_on ? `· ${x.paid_on}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-espresso">{inr(x.amount)}</span>
                    <button onClick={() => deleteExpense(x.id)} className="text-espresso/45 hover:text-terra">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-espresso/60">No actual expenses recorded yet. Use the form to log payments.</p>
          )}
        </Panel>
      </div>
    </div>
  )
}
