FROM oven/bun:1 AS base
WORKDIR /app

COPY apps/backend/package.json .
RUN bun install --frozen-lockfile

COPY apps/backend .
RUN bunx prisma generate

EXPOSE 3001 3002
CMD ["sh", "-c", "bunx prisma db push && bun run src/index.ts"]
