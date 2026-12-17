import { readAuthPolicy } from '@/lib/auth-policy'
import { NextResponse } from 'next/server'

export async function GET() {
   return NextResponse.json(await readAuthPolicy(), {
      headers: { 'Cache-Control': 'no-store' },
   })
}
