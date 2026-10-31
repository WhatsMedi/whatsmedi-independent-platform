const current = process.env.ENCRYPTION_KEY
const previous = process.env.ENCRYPTION_KEY_PREVIOUS
const currentValid = /^[a-f0-9]{64}$/i.test(current ?? '')
const previousValid = /^[a-f0-9]{64}$/i.test(previous ?? '')

process.stdout.write(`${JSON.stringify({
  executionContext: 'Railway run; nurturing-vibrancy / production / wacrm; --no-local',
  ENCRYPTION_KEY_PRESENT: Boolean(current),
  ENCRYPTION_KEY_LENGTH: current?.length ?? 0,
  ENCRYPTION_KEY_VALID_LENGTH_AND_FORMAT: currentValid,
  ENCRYPTION_KEY_PREVIOUS_PRESENT: Boolean(previous),
  ENCRYPTION_KEY_PREVIOUS_LENGTH: previous?.length ?? 0,
  ENCRYPTION_KEY_PREVIOUS_VALID_LENGTH_AND_FORMAT: previousValid,
})}\n`)

if (!currentValid || !previousValid) {
  process.stderr.write('Classification skipped: production key configuration invalid.\n')
  process.exitCode = 1
} else {
  await import('./encryption-key-classification-post-replacement.mjs')
}
