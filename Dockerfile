FROM node:alpine AS builder

WORKDIR /app
COPY . .
RUN npm ci && npm run build

FROM node:alpine AS runner

WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist .

ENV NODE_ENV=production
ENV TZ=Asia/Shanghai

CMD ["node", "index.js"]
