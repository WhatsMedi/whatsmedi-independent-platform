'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export default function ResetPasswordPage() {
  const [checking, setChecking] = useState(true)
  const [ready, setReady] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [complete, setComplete] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetch('/api/auth/password-reset', { cache: 'no-store' })
      .then((response) => setReady(response.ok))
      .catch(() => setReady(false))
      .finally(() => setChecking(false))
  }, [])

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (password.length < 8 || password.length > 128) {
      setError('Password must be between 8 and 128 characters.')
      return
    }
    if (password !== confirmation) {
      setError('The passwords do not match.')
      return
    }

    setSaving(true)
    try {
      const response = await fetch('/api/auth/password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      const result = await response.json()
      if (!response.ok) {
        setError(result.error || 'Recovery link expired or unavailable. Request a new link.')
        setReady(false)
        return
      }
      setPassword('')
      setConfirmation('')
      setComplete(true)
    } catch {
      setError('Password could not be updated. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <section className="w-full max-w-md space-y-5 rounded-xl border border-border bg-card p-6">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Reset your password</h1>
          <p className="mt-2 text-sm text-muted-foreground">Choose a new password for your WhatsMedi account.</p>
        </div>
        {checking ? <p role="status">Checking your recovery link…</p> : complete ? (
          <div role="status" className="space-y-4">
            <p>Your password has been updated.</p>
            <Link className="text-primary underline" href="/login">Return to sign in</Link>
          </div>
        ) : !ready ? (
          <div className="space-y-4">
            <p role="alert">This recovery link expired or was already used. Request a new link to continue.</p>
            <Link className="text-primary underline" href="/forgot-password">Request a new reset link</Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="space-y-2">
              <Label htmlFor="new-password">New password</Label>
              <Input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">Confirm new password</Label>
              <Input id="confirm-password" type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required />
            </div>
            <Button type="submit" disabled={saving}>{saving ? 'Updating…' : 'Update password'}</Button>
          </form>
        )}
      </section>
    </main>
  )
}
