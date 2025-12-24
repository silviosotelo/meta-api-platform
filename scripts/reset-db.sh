#!/bin/bash

echo "🗑️  Resetear Base de Datos PostgreSQL"
echo "======================================"

# Variables
DB_NAME="meta_leads"
DB_USER="meta_leads_user"
DB_PASSWORD="meta_leads_user"  # DEBE coincidir con setup-db.sh

# Colores
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "\n${RED}⚠️  ADVERTENCIA: Esto eliminará TODOS los datos${NC}"
echo -e "${YELLOW}¿Estás seguro? (escribe 'SI' para continuar)${NC}"
read -r confirm

if [ "$confirm" != "SI" ]; then
    echo -e "${YELLOW}Operación cancelada${NC}"
    exit 0
fi

echo -e "\n${YELLOW}Eliminando base de datos existente...${NC}"
sudo -u postgres psql -c "DROP DATABASE IF EXISTS $DB_NAME;"
echo -e "${GREEN}✅ Base de datos eliminada${NC}"

echo -e "\n${YELLOW}Recreando base de datos...${NC}"
sudo -u postgres psql -c "CREATE DATABASE $DB_NAME OWNER $DB_USER;"
echo -e "${GREEN}✅ Base de datos creada${NC}"

echo -e "\n${YELLOW}Otorgando privilegios...${NC}"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE $DB_NAME TO $DB_USER;"
sudo -u postgres psql -d $DB_NAME -c "GRANT ALL ON SCHEMA public TO $DB_USER;"
sudo -u postgres psql -d $DB_NAME -c "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO $DB_USER;"
sudo -u postgres psql -d $DB_NAME -c "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO $DB_USER;"
echo -e "${GREEN}✅ Privilegios otorgados${NC}"

echo -e "\n${YELLOW}Ejecutando schema.sql...${NC}"
if [ -f "shared/database/schema.sql" ]; then
    PGPASSWORD=$DB_PASSWORD psql -h localhost -U $DB_USER -d $DB_NAME -f shared/database/schema.sql
    
    if [ $? -eq 0 ]; then
        echo -e "${GREEN}✅ Schema ejecutado correctamente${NC}"
    else
        echo -e "${RED}❌ Error ejecutando schema${NC}"
        exit 1
    fi
else
    echo -e "${RED}❌ Archivo schema.sql no encontrado${NC}"
    exit 1
fi

echo -e "\n${YELLOW}Verificando tablas creadas...${NC}"
PGPASSWORD=$DB_PASSWORD psql -h localhost -U $DB_USER -d $DB_NAME -c "\dt"

echo -e "\n${GREEN}======================================"
echo -e "✅ Base de datos reseteada"
echo -e "======================================${NC}"