import { NextRequest, NextResponse } from 'next/server';

const configuredGatewayUrl =
  process.env.API_GATEWAY_URL?.trim() ?? process.env.NEXT_PUBLIC_API_GATEWAY_URL?.trim();
const gatewayUrl =
  configuredGatewayUrl && configuredGatewayUrl.length > 0
    ? configuredGatewayUrl.replace(/\/$/, '')
    : 'http://localhost:4000';

async function forward(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const token = request.cookies.get('employer_token')?.value;
  if (!token) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const resolvedParams = await params;
  const path = resolvedParams.path.join('/');
  const search = request.nextUrl.search;
  const targetUrl = `${gatewayUrl}/employer/${path}${search}`;

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };

  const contentType = request.headers.get('content-type');
  if (contentType) {
    headers['Content-Type'] = contentType;
  }

  let body: string | undefined;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    try {
      body = await request.text();
    } catch {
      // No body
    }
  }

  try {
    const upstreamRes = await fetch(targetUrl, {
      method: request.method,
      headers,
      body,
      cache: 'no-store',
    });

    const data = await upstreamRes.json();
    return NextResponse.json(data, { status: upstreamRes.status });
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Gateway request failed' },
      { status: 502 },
    );
  }
}

export { forward as GET, forward as POST };

