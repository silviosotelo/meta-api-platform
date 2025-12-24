#!/bin/bash

echo "🚀 Meta Leads Platform - Setup Script"
echo "======================================"

# Colores
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Verificar Node.js
echo -e "\n${YELLOW}Verificando Node.js...${NC}"
if ! command -v node &> /dev/null; then
    echo -e "${RED}❌ Node.js no está instalado${NC}"
    echo "Por favor instala Node.js desde https://nodejs.org/"
    exit 1
fi
echo -e "${GREEN}✅ Node.js $(node --version)${NC}"

# Verificar npm
if ! command -v npm &> /dev/null; then
    echo -e "${RED}❌ npm no está instalado${NC}"
    exit 1
fi
echo -e "${GREEN}✅ npm $(npm --version)${NC}"

# Verificar PostgreSQL
echo -e "\n${YELLOW}Verificando PostgreSQL...${NC}"
if ! command -v psql &> /dev/null; then
    echo -e "${YELLOW}⚠️  PostgreSQL no encontrado en PATH${NC}"
    echo "Asegúrate de tener PostgreSQL instalado y corriendo"
else
    echo -e "${GREEN}✅ PostgreSQL encontrado${NC}"
fi

# Verificar Redis
echo -e "\n${YELLOW}Verificando Redis...${NC}"
if ! command -v redis-cli &> /dev/null; then
    echo -e "${YELLOW}⚠️  Redis no encontrado en PATH${NC}"
    echo "Asegúrate de tener Redis instalado y corriendo"
else
    echo -e "${GREEN}✅ Redis encontrado${NC}"
fi

# Instalar dependencias
echo -e "\n${YELLOW}Instalando dependencias...${NC}"
npm install

echo -e "\n${YELLOW}Instalando dependencias de servicios...${NC}"
cd services/api-gateway && npm install && cd ../..
cd services/webhook-service && npm install && cd ../..
cd services/worker-service && npm install && cd ../..
cd services/notification-service && npm install && cd ../..

echo -e "${GREEN}✅ Dependencias instaladas${NC}"

# Crear archivo .env si no existe
if [ ! -f .env ]; then
    echo -e "\n${YELLOW}Creando archivo .env...${NC}"
    cp .env.example .env
    echo -e "${GREEN}✅ Archivo .env creado${NC}"
    echo -e "${YELLOW}⚠️  IMPORTANTE: Edita el archivo .env con tus credenciales${NC}"
else
    echo -e "\n${GREEN}✅ Archivo .env ya existe${NC}"
fi

# Crear base de datos
echo -e "\n${YELLOW}¿Deseas crear la base de datos? (y/n)${NC}"
read -r create_db

if [ "$create_db" = "y" ]; then
    echo -e "${YELLOW}Ingresa la contraseña de PostgreSQL:${NC}"
    createdb -U postgres meta_leads
    
    echo -e "${YELLOW}Ejecutando schema...${NC}"
    psql -U postgres -d meta_leads -f shared/database/schema.sql
    
    echo -e "${GREEN}✅ Base de datos creada${NC}"
fi

echo -e "\n${GREEN}======================================"
echo -e "✅ Setup completado"
echo -e "======================================${NC}"
echo -e "\n${YELLOW}Próximos pasos:${NC}"
echo "1. Edita el archivo .env con tus credenciales"
echo "2. Asegúrate de que PostgreSQL y Redis estén corriendo"
echo "3. Ejecuta: npm run start:all"
echo ""