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
    if (!response.ok) {
      return NextResponse.json(data, { status: response.status });
    }

    const nextResponse = NextResponse.json(
      { ok: true, email: data.email, role: data.role },
      { status: 200 },
    );

    const isProduction = process.env.NODE_ENV === 'production';
    nextResponse.cookies.set('employer_token', data.accessToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      path: '/',
      maxAge: 3600,
    });

    return nextResponse;
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Employer login proxy failed' },
      { status: 502 },
    );
  }
}
