const names = ['DATABASE_URL', 'SUPABASE_DB_URL', 'POSTGRES_URL', 'DIRECT_URL']
const presence = Object.fromEntries(names.map((name) => [name, Boolean(process.env[name])]))
process.stdout.write(`${JSON.stringify({
  executionContext: 'Railway run; nurturing-vibrancy / production / wacrm; --no-local',
  readOnlyPostgresConnectionVariablePresence: presence,
  valuesReadOrPrinted: false,
})}\n`)
