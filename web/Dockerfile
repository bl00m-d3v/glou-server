FROM node:26-alpine@sha256:86e5f875d14818ce8131f24a3e8936c20694140045b8f03b645e60534852424e AS builder

WORKDIR /app

COPY package*.json .npmrc ./
RUN npm ci
ARG NEXT_PUBLIC_API_URL=http://api:3001
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
# Name the image is published under, passed by docker-publish.yml and inlined
# by the build: an image published under the old name shows the banner
# announcing the move (shared/image-move.ts). Empty in local and e2e builds.
ARG GLOU_IMAGE=
ENV NEXT_PUBLIC_GLOU_IMAGE=$GLOU_IMAGE

COPY . .
# #466: contracts shared with the API, imported as @shared/* -> ../shared
# (= /shared from WORKDIR /app). Named build context "shared", see
# docker-compose.e2e.yml / docker-publish.yml. By hand:
# docker build --build-context shared=./shared ./web
COPY --from=shared . /shared
RUN npm run build

# ─── Production image ────────────────────────────────────────────────────────
FROM node:26-alpine@sha256:86e5f875d14818ce8131f24a3e8936c20694140045b8f03b645e60534852424e AS runner

RUN addgroup -g 1001 glou && adduser -u 1001 -G glou -s /bin/sh -D glou

WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1

COPY --from=builder /app/public ./public
COPY --from=builder --chown=glou:glou /app/.next/standalone ./
COPY --from=builder --chown=glou:glou /app/.next/static ./.next/static
# #979: preloaded before Next's server, it sets the X-Forwarded-For the API
# reads (TRUSTED_PROXY_HOPS) — see lib/client-address.mjs.
COPY --from=builder /app/client-address-hook.mjs ./
COPY --from=builder /app/lib/client-address.mjs ./lib/

USER glou

EXPOSE 3000

CMD ["node", "--import", "./client-address-hook.mjs", "server.js"]
