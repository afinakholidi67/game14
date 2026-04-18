FROM oven/bun:1 AS build
WORKDIR /app
COPY apps/frontend/package.json .
RUN bun install --frozen-lockfile
COPY apps/frontend .
RUN bun run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY apps/frontend/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
