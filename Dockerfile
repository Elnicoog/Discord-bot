FROM node:24-slim

RUN npm install -g pnpm

WORKDIR /app

COPY . .

RUN pnpm install --frozen-lockfile

RUN pnpm --filter @workspace/api-server run build

CMD ["sh", "-c", "pnpm --filter @workspace/db run push 2>&1 | head -5; node --enable-source-maps ./artifacts/api-server/dist/index.mjs"]
