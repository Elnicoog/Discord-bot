FROM node:24-slim

RUN npm install -g pnpm

WORKDIR /app

# Copy workspace config and lockfile first so pnpm can read
# onlyBuiltDependencies and other settings before installing
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./

# Copy all package.json files to resolve workspace packages
COPY artifacts/api-server/package.json ./artifacts/api-server/
COPY artifacts/bot-status/package.json ./artifacts/bot-status/
COPY artifacts/mockup-sandbox/package.json ./artifacts/mockup-sandbox/
COPY lib/api-client-react/package.json ./lib/api-client-react/
COPY lib/api-spec/package.json ./lib/api-spec/
COPY lib/api-zod/package.json ./lib/api-zod/
COPY lib/db/package.json ./lib/db/
COPY scripts/package.json ./scripts/

RUN pnpm install --frozen-lockfile

COPY . .

RUN pnpm --filter @workspace/api-server run build

CMD ["sh", "-c", "pnpm --filter @workspace/db run push 2>&1 | head -5; node --enable-source-maps ./artifacts/api-server/dist/index.mjs"]
