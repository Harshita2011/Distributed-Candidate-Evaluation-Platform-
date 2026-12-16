import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';

const loginPath = '/login';

const getSecret = () => {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('Missing or weak JWT_ACCESS_SECRET for employer-dashboard middleware');
  }
  return new TextEncoder().encode(secret);
};

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith('/_next') || pathname === '/favicon.ico' || pathname.startsWith(loginPath)) {
    return NextResponse.next();
  }

  const token = request.cookies.get('employer_token')?.value;
  if (!token) {
    return NextResponse.redirect(new URL(loginPath, request.url));
  }

  try {
    const payload = (
      await jwtVerify(token, getSecret(), {
        issuer: 'zetheta-auth',
        audience: 'zetheta-platform',
      })
    ).payload as Record<string, unknown>;
    if (payload.role !== 'employer') {
      return NextResponse.redirect(new URL(loginPath, request.url));
    }
    return NextResponse.next();
  } catch {
    return NextResponse.redirect(new URL(loginPath, request.url));
  }
}

export const config = {
  matcher: ['/((?!api).*)'],
};

