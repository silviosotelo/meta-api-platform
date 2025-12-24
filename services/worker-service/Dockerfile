FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
COPY services/worker-service/package*.json ./services/worker-service/

RUN npm ci --only=production

COPY shared ./shared
COPY services/worker-service ./services/worker-service

CMD ["node", "services/worker-service/index.js"]