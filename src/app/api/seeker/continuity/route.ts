import { NextResponse } from 'next/server'
import { getSeekerContinuitySnapshot } from '@/whatsmedi/carenetwork/seeker-continuity-service'
import { toErrorResponse } from '@/lib/auth/account'

export async function GET() {
  try {
    return NextResponse.json(await getSeekerContinuitySnapshot(), { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return toErrorResponse(error)
  }
}
