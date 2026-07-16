import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import jwt from 'jsonwebtoken';
import { isAdminEmail, JWT_SECRET, ADMIN_ROLE } from './src/lib/constants';
import {
  checkRateLimit,
  getClientIp,
  addSecurityHeaders,
  containsDangerousPattern,
  isSuspiciousRequest,
  sanitizeInput,
} from './src/lib/security';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const clientIp = getClientIp(request);

  // Block suspicious requests immediately
  if (isSuspiciousRequest(request)) {
    console.warn(`[SECURITY] Suspicious request blocked from ${clientIp}: ${pathname}`);
    return new NextResponse('Forbidden', { status: 403 });
  }

  // Apply rate limiting with endpoint-specific limits
  const rateLimitResult = checkRateLimit(clientIp, pathname);
  if (!rateLimitResult.allowed) {
    console.warn(`[SECURITY] Rate limit exceeded for ${clientIp} on ${pathname}`);
    const response = new NextResponse('Too Many Requests', { status: 429 });
    response.headers.set('Retry-After', String(Math.ceil((rateLimitResult.resetTime - Date.now()) / 1000)));
    response.headers.set('X-RateLimit-Limit', String(rateLimitResult.remaining + 1));
    response.headers.set('X-RateLimit-Remaining', '0');
    response.headers.set('X-RateLimit-Reset', String(rateLimitResult.resetTime));
    return addSecurityHeaders(response);
  }

  // Check for dangerous patterns in URL and query parameters
  const url = request.nextUrl.toString();
  if (containsDangerousPattern(url)) {
    console.error(`[SECURITY] Dangerous pattern detected from ${clientIp}: ${url}`);
    return new NextResponse('Bad Request', { status: 400 });
  }

  // Check query parameters for injection attempts
  const searchParams = request.nextUrl.searchParams;
  for (const [key, value] of searchParams.entries()) {
    if (containsDangerousPattern(key) || containsDangerousPattern(value)) {
      console.error(`[SECURITY] Malicious query parameter from ${clientIp}: ${key}=${value}`);
      return new NextResponse('Bad Request', { status: 400 });
    }
  }

  // Protect /ipmen route
  if (pathname.startsWith('/ipmen')) {
    // Check for admin token in cookies or authorization header
    const authToken = request.cookies.get('admin_token')?.value ||
      request.headers.get('authorization')?.replace('Bearer ', '');

    if (!authToken) {
      // No token, redirect to home
      return NextResponse.redirect(new URL('/', request.url));
    }

    try {
      // Verify JWT token
      const decoded = jwt.verify(authToken, JWT_SECRET) as any;

      // Check if it's an admin email
      if (!isAdminEmail(decoded.email) || decoded.role !== ADMIN_ROLE) {
        // Invalid admin token, redirect to home
        console.warn(`[SECURITY] Invalid admin access attempt from ${clientIp}`);
        return NextResponse.redirect(new URL('/', request.url));
      }

      // Valid admin token, allow access
      const response = NextResponse.next();
      return addSecurityHeaders(response);
    } catch (error) {
      // Invalid token, redirect to home
      console.warn(`[SECURITY] JWT verification failed from ${clientIp}`);
      return NextResponse.redirect(new URL('/', request.url));
    }
  }

  // For all other routes, add security headers and continue
  const response = NextResponse.next();
  return addSecurityHeaders(response);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ]
};