
import { NextResponse } from 'next/server'
import packageJson from '@/../package.json'

export const dynamic = 'force-dynamic'

export async function GET() {
    return NextResponse.json({
        version: process.env.NEXT_PUBLIC_APP_VERSION || packageJson.version
    })
}
