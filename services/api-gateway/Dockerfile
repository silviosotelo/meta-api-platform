FROM node:18-alpine

WORKDIR /app

# Copiar package files
COPY package*.json ./
COPY services/api-gateway/package*.json ./services/api-gateway/

# Instalar dependencias
RUN npm ci --only=production

# Copiar código fuente
COPY shared ./shared
COPY services/api-gateway ./services/api-gateway

# Exponer puerto
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# Start
CMD ["node", "services/api-gateway/index.js"]