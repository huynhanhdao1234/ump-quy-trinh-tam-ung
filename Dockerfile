FROM node:20-alpine AS client-build

WORKDIR /app/client
COPY client/package.json client/package-lock.json* ./
RUN npm ci
COPY client/ .
RUN npm run build

FROM node:20-alpine

WORKDIR /app
COPY server/package.json server/package-lock.json* ./
RUN npm ci --production

COPY server/ .
COPY --from=client-build /app/client/dist ./client-dist
COPY db/init.sql ./init.sql
COPY db/migrate-unit-names.sql ./migrate-unit-names.sql
COPY db/migrate-positions.sql ./migrate-positions.sql
COPY db/migrate-so-thanh-chu.sql ./migrate-so-thanh-chu.sql
COPY db/migrate-file-dinh-kem.sql ./migrate-file-dinh-kem.sql
COPY db/migrate-so-phieu-chi.sql ./migrate-so-phieu-chi.sql
COPY db/migrate-kiem-nhiem-thoi-han.sql ./migrate-kiem-nhiem-thoi-han.sql

ENV NODE_ENV=production
EXPOSE ${PORT:-3000}

CMD ["node", "app.js"]
