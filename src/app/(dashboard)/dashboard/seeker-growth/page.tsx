'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '@/hooks/use-auth'
import { createClient } from '@/lib/supabase/client'

const target = 10_000_000
const formatNumber = new Intl.NumberFormat('en-IN')
const reportingDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const card = 'rounded-lg border bg-card p-4'
const input = 'mt-1 block w-full rounded-md border bg-background px-3 py-2'

type DailyCount = { reporting_day: string; verified_activations: number }
type Snapshot = { total: number | null; recent: DailyCount[] }

export default function SeekerGrowthPage() {
  const { accountId, profileLoading, canEditSettings } = useAuth()
  if (profileLoading) return <p>Checking account access…</p>
  if (!accountId || !canEditSettings) return <p>Account owner or admin access is required.</p>
  return <GrowthDashboard key={accountId} accountId={accountId} />
}

function GrowthDashboard({ accountId }: { accountId: string }) {
  const today = reportingDate.format(new Date())
  const [day, setDay] = useState(today)
  const [count, setCount] = useState('')
  const [days, setDays] = useState('100')
  const [conversion, setConversion] = useState('40')
  const [reachConversion, setReachConversion] = useState('0.504')
  const [cost, setCost] = useState('0.10')
  const [bookedReach, setBookedReach] = useState('0')
  const [chatCapacity, setChatCapacity] = useState('0')
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    const { data, error: loadError } = await createClient().rpc('seeker_growth_snapshot', {
      target_account_id: accountId,
    })
    if (loadError || !data) {
      setSnapshot(null)
      setError('The growth ledger is unavailable. Check the reporting database configuration.')
      return
    }
    setSnapshot(data as Snapshot)
    setError('')
  }, [accountId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = Number(count)
    if (!count.trim() || !Number.isInteger(value) || value < 0 || value > target || !day || day > today) return
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const { error: saveError } = await createClient().from('seeker_growth_daily').upsert({
        account_id: accountId,
        reporting_day: day,
        verified_activations: value,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'account_id,reporting_day' })
      if (saveError) {
        setError('The daily total could not be saved. Check account access and database configuration.')
        return
      }
      setStatus('Daily total saved.')
      setCount('')
      await refresh()
    } catch {
      setError('The daily total could not be confirmed. Refresh before retrying.')
    } finally {
      setBusy(false)
    }
  }

  const total = snapshot?.total
  const todayCount = snapshot?.recent.find(row => row.reporting_day === today)?.verified_activations
  const remaining = total == null ? null : Math.max(0, target - total)
  const validDays = Number.isInteger(Number(days)) && Number(days) > 0
  const validConversion = Number(conversion) > 0 && Number(conversion) <= 100
  const dailyPace = remaining === null || !validDays ? null : Math.ceil(remaining / Number(days))
  const chatPace = dailyPace === null || !validConversion ? null : Math.ceil(dailyPace / (Number(conversion) / 100))
  const reachRate = Number(reachConversion) / 100
  const requiredReach = remaining === null || reachRate <= 0 || reachRate > 1
    ? null : Math.ceil(remaining / reachRate)
  const variableCost = remaining === null || !cost.trim() || Number(cost) < 0
    ? null : remaining * Number(cost)
  const confirmedForecast = remaining === null || !validDays || !validConversion ||
      reachRate < 0 || reachRate > 1 || !bookedReach.trim() || Number(bookedReach) < 0 ||
      !chatCapacity.trim() || Number(chatCapacity) < 0
    ? null : Math.min(remaining, Math.floor(Number(bookedReach) * reachRate),
      Math.floor(Number(chatCapacity) * Number(days) * (Number(conversion) / 100)))
  const display = (value: number | null | undefined) => value == null ? '—' : formatNumber.format(value)

  return (
    <div className="space-y-5">
      <div>
        <Link href="/dashboard" className="text-sm underline">Back to dashboard</Link>
        <h1 className="mt-2 text-2xl font-bold">Seeker growth</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Track progress toward 1 crore verified first-task activations. Reporting uses India Standard Time.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ['Recorded today', display(todayCount)],
          ['Recorded total', display(total)],
          ['Remaining to 1 crore', display(remaining)],
        ].map(([label, value]) => (
          <div key={label} className={card}>
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="mt-1 text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        Totals come from daily aggregates entered by an owner or admin. Enter each consented seeker once,
        on the day they complete their first useful task. Missing days stay blank.
      </p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {status && <p role="status" className="text-sm">{status}</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        <form className={card} onSubmit={save}>
          <h2 className="font-semibold">Record a reconciled daily count</h2>
          <p className="mt-1 text-sm text-muted-foreground">Saving a date updates that day’s aggregate.</p>
          <label className="mt-3 block text-sm">
            Reporting day
            <input type="date" className={input} max={today} required value={day} onChange={e => {
              const selected = e.target.value
              setDay(selected)
              const existing = snapshot?.recent.find(row => row.reporting_day === selected)
              setCount(existing ? String(existing.verified_activations) : '')
            }} />
          </label>
          <label className="mt-3 block text-sm">
            Verified new activations
            <input type="number" className={input} required min={0} max={target} step={1}
              value={count} onChange={e => setCount(e.target.value)} />
          </label>
          <button type="submit" disabled={busy || !snapshot}
            className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">
            {busy ? 'Saving…' : 'Save daily total'}
          </button>
        </form>
        <section className={card} aria-labelledby="growth-scenario">
          <h2 id="growth-scenario" className="font-semibold">Target calculator</h2>
          <p className="mt-1 text-sm text-muted-foreground">Adjust the scenario using your measured rates.</p>
          <label className="mt-3 block text-sm">
            Days remaining
            <input type="number" className={input} min={1} step={1} value={days} onChange={e => setDays(e.target.value)} />
          </label>
          <label className="mt-3 block text-sm">
            Eligible chat to activation (%)
            <input type="number" className={input} min={0} max={100} step="any" value={conversion}
              onChange={e => setConversion(e.target.value)} />
          </label>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <label className="block text-sm">
              Unique reach to activation (%)
              <input type="number" className={input} min={0} max={100} step="any" value={reachConversion}
                onChange={e => setReachConversion(e.target.value)} />
            </label>
            <label className="block text-sm">
              Variable cost per activation (₹)
              <input type="number" className={input} min={0} step="any" value={cost}
                onChange={e => setCost(e.target.value)} />
            </label>
            <label className="block text-sm">
              Confirmed unique reach
              <input type="number" className={input} min={0} step={1} value={bookedReach}
                onChange={e => setBookedReach(e.target.value)} />
            </label>
            <label className="block text-sm">
              Tested eligible chats per day
              <input type="number" className={input} min={0} step={1} value={chatCapacity}
                onChange={e => setChatCapacity(e.target.value)} />
            </label>
          </div>
          <p className="mt-4 text-sm">Activations required per day <strong>{display(dailyPace)}</strong></p>
          <p className="mt-1 text-sm">Eligible chats required per day <strong>{display(chatPace)}</strong></p>
          <p className="mt-1 text-sm">Eligible unique reach needed <strong>{display(requiredReach)}</strong></p>
          <p className="mt-1 text-sm">Remaining variable cost <strong>{variableCost === null ? '—' :
            new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(variableCost)}</strong></p>
          <p className="mt-1 text-sm">Scenario activations supported <strong>{display(confirmedForecast)}</strong></p>
          <p className="mt-1 text-sm">Gap after confirmed inputs <strong>{display(
            remaining === null || confirmedForecast === null ? null : remaining - confirmedForecast,
          )}</strong></p>
        </section>
      </div>
      <section className={card} aria-labelledby="growth-recent">
        <div className="flex items-center justify-between gap-3">
          <h2 id="growth-recent" className="font-semibold">Latest 30 recorded days</h2>
          <button type="button" disabled={busy} onClick={() => void refresh()} className="rounded-md border px-3 py-1 text-sm">
            Refresh
          </button>
        </div>
        {snapshot?.recent.length ? (
          <table className="mt-3 w-full text-sm">
            <thead><tr><th scope="col" className="text-left">Reporting date</th>
              <th scope="col" className="text-right">Verified activations</th></tr></thead>
            <tbody>{snapshot.recent.map(row => (
              <tr key={row.reporting_day} className="border-t">
                <td className="py-2">{row.reporting_day}</td>
                <td className="text-right">{display(row.verified_activations)}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <p className="mt-3 text-sm text-muted-foreground">
          {snapshot ? 'No verified daily counts have been entered.' : 'Reporting data is not available.'}
        </p>}
      </section>
    </div>
  )
}
