import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';

const getSecret = () => {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('Missing or weak JWT_ACCESS_SECRET');
  }
  return new TextEncoder().encode(secret);
};

export async function GET(request: NextRequest) {
  const token = request.cookies.get('employer_token')?.value;
  if (!token) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { payload } = await jwtVerify(token, getSecret(), {
      issuer: 'zetheta-auth',
      audience: 'zetheta-platform',
    });

    if (payload.role !== 'employer') {
      return NextResponse.json({ message: 'Employer role required' }, { status: 403 });
    }

    return NextResponse.json({ token, email: payload.email });
  } catch {
    return NextResponse.json({ message: 'Invalid or expired session' }, { status: 401 });
  }
}

