FROM node:24-slim

RUN npm install -g pnpm

WORKDIR /app

COPY package.json ./
RUN npm install

COPY . .

RUN npm run build

CMD ["sh", "-c", "npm run db:push 2>&1 | head -5; npm run start"]
