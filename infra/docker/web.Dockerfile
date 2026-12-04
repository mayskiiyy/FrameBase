FROM node:22-alpine AS deps
WORKDIR /src
COPY apps/web/package.json apps/web/package-lock.json* ./apps/web/
COPY packages/ ./packages/
RUN cd apps/web && npm install --no-audit --no-fund

FROM node:22-alpine AS builder
WORKDIR /src
COPY --from=deps /src/apps/web/node_modules ./apps/web/node_modules
COPY apps/web/ ./apps/web/
COPY packages/ ./packages/
ENV NEXT_TELEMETRY_DISABLED=1
RUN cd apps/web && npm run build

FROM node:22-alpine AS runner
RUN addgroup -g 10001 -S framebase && adduser -S framebase -u 10001 -G framebase
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
COPY --from=builder /src/apps/web/.next/standalone ./
COPY --from=builder /src/apps/web/.next/static ./.next/static
COPY --from=builder /src/apps/web/public ./public
RUN mkdir -p /app/.next/cache && chown -R framebase:framebase /app/.next
USER 10001:10001
EXPOSE 3000
CMD ["node", "server.js"]
