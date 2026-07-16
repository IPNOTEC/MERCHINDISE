FROM node:18-alpine AS base

# Install pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

# Install dependencies only when needed
FROM base AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Install ALL dependencies (including devDependencies) for custom server
COPY package.json pnpm-lock.yaml* ./
RUN pnpm install --frozen-lockfile

# Rebuild the source code only when needed
FROM base AS builder
WORKDIR /app

# Install build dependencies for native modules (sharp, etc.)
RUN apk add --no-cache build-base python3 vips-dev jpeg-dev libpng-dev giflib-dev tiff-dev libwebp-dev

COPY package.json pnpm-lock.yaml* ./
# Install all dependencies (including devDependencies) for build
RUN pnpm install --frozen-lockfile

COPY . .

# Set environment variables for build
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Build the application
RUN pnpm run build

# Production image, copy all the files and run next
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8010
ENV NEXT_TELEMETRY_DISABLED=1

# SECURITY: Create a non-root user with restricted permissions FIRST
RUN addgroup --system --gid 8010 nodejs && \
    adduser --system --uid 8010 --ingroup nodejs --disabled-password --no-create-home nextjs

# Install only minimal runtime dependencies
RUN apk add --no-cache vips-dev

# Copy public folder
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# Copy Next.js standalone output (includes its own node_modules)
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Copy additional node_modules for custom server dependencies (socket.io, etc.)
# These are merged with standalone's node_modules
COPY --from=deps --chown=nextjs:nodejs /app/node_modules ./node_modules

# Copy custom server.js from builder (it was copied there via COPY . .)
COPY --from=builder --chown=nextjs:nodejs /app/server.js ./server.js

# Verify server.js exists (will fail build if missing)
RUN test -f /app/server.js && echo "server.js found!" || (echo "ERROR: server.js not found!" && exit 1)
RUN ls -la /app/

# SECURITY: Set restrictive file permissions (but readable by nextjs user)
RUN chown -R nextjs:nodejs /app && \
    chmod -R 555 /app 2>/dev/null || true

# SECURITY: Create minimal /tmp directory with restricted permissions
RUN mkdir -p /tmp && chmod 700 /tmp && chown nextjs:nodejs /tmp

# SECURITY: Remove dangerous tools LAST (keep /bin/sh for healthcheck)
RUN rm -f /usr/bin/wget /usr/bin/curl /sbin/apk 2>/dev/null || true

# Switch to non-root user
USER nextjs

# SECURITY: Add health check using Node.js (not shell)
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s --retries=3 \
    CMD node -e "require('http').get('http://localhost:8010/api/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# Expose the port
EXPOSE 8010

# SECURITY: Use exec form to avoid shell interpretation
CMD ["node", "server.js"]