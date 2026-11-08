import { NextResponse } from 'next/server'
import { toErrorResponse } from '@/lib/auth/account'
import { readPersonalRecords } from '@/whatsmedi/carenetwork/personal-records'

export const dynamic = 'force-dynamic'
export async function GET(request: Request) {
  const url = new URL(request.url)
  const view = url.searchParams.get('view')
  const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }
  if ((view !== 'health' && view !== 'care') || url.searchParams.getAll('view').length !== 1 || [...url.searchParams.keys()].some(key => key !== 'view')) {
    return NextResponse.json({ error: 'Choose health or care records; subject selection is not supported.' }, { status: 400, headers })
  }
  try {
    return NextResponse.json(await readPersonalRecords(view), { headers })
  } catch (error) {
    const response = toErrorResponse(error)
    for (const [key, value] of Object.entries(headers)) response.headers.set(key, value)
    return response
  }
}
