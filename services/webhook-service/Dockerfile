FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
COPY services/webhook-service/package*.json ./services/webhook-service/

RUN npm ci --only=production

COPY shared ./shared
COPY services/webhook-service ./services/webhook-service

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3001/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

CMD ["node", "services/webhook-service/index.js"]