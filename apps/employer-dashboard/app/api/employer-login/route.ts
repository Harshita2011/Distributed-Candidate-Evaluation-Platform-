import { NextRequest, NextResponse } from 'next/server';

const configuredGatewayUrl =
  process.env.API_GATEWAY_URL?.trim() ?? process.env.NEXT_PUBLIC_API_GATEWAY_URL?.trim();
const gatewayUrl =
  configuredGatewayUrl && configuredGatewayUrl.length > 0
    ? configuredGatewayUrl.replace(/\/$/, '')
    : 'http://localhost:4000';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const response = await fetch(`${gatewayUrl}/candidate/employer/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
    const data = await response.json();
    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Employer login proxy failed' },
      { status: 502 },
    );
  }
}
