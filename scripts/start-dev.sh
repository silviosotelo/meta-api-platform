#!/bin/bash

echo "🚀 Starting Meta Leads Platform - Development Mode"
echo "===================================================="

# Verificar .env
if [ ! -f .env ]; then
    echo "❌ Error: archivo .env no encontrado"
    echo "Ejecuta: npm run setup"
    exit 1
fi

# Verificar PostgreSQL
echo "Verificando PostgreSQL..."
if ! pg_isready -q; then
    echo "❌ PostgreSQL no está corriendo"
    echo "Inicia PostgreSQL antes de continuar"
    exit 1
fi
echo "✅ PostgreSQL OK"

# Verificar Redis
echo "Verificando Redis..."
if ! redis-cli ping > /dev/null 2>&1; then
    echo "❌ Redis no está corriendo"
    echo "Inicia Redis antes de continuar"
    exit 1
fi
echo "✅ Redis OK"

echo ""
echo "Iniciando servicios..."
echo "======================================"
echo "API Gateway:      http://localhost:3000"
echo "Webhook Service:  http://localhost:3001"
echo "Worker Service:   Background process"
echo "Notification:     Background process"
echo "======================================"
echo ""

# Iniciar todos los servicios
npm run dev:all