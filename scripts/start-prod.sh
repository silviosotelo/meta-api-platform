#!/bin/bash

echo "🚀 Starting Meta Leads Platform - Production Mode"
echo "===================================================="

# Verificar .env
if [ ! -f .env ]; then
    echo "❌ Error: archivo .env no encontrado"
    exit 1
fi

# Verificar servicios
echo "Verificando servicios..."

if ! pg_isready -q; then
    echo "❌ PostgreSQL no está corriendo"
    exit 1
fi

if ! redis-cli ping > /dev/null 2>&1; then
    echo "❌ Redis no está corriendo"
    exit 1
fi

echo "✅ Todos los servicios están corriendo"
echo ""

# Usar PM2 si está disponible
if command -v pm2 &> /dev/null; then
    echo "Iniciando con PM2..."
    
    pm2 start ecosystem.config.js
    pm2 save
    
    echo ""
    echo "✅ Servicios iniciados con PM2"
    echo "Ver logs: pm2 logs"
    echo "Ver status: pm2 status"
else
    echo "PM2 no encontrado, iniciando directamente..."
    npm run start:all
fi