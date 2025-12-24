#!/bin/bash

echo "🗄️  Configuración de Base de Datos PostgreSQL"
echo "=============================================="

# Variables (edita estas)
DB_NAME="meta_leads"
DB_USER="meta_leads_user"
DB_PASSWORD="meta_leads_user"  # CAMBIA ESTO

# Colores
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "\n${YELLOW}Verificando PostgreSQL...${NC}"
if ! command -v psql &> /dev/null; then
    echo -e "${RED}❌ PostgreSQL no encontrado${NC}"
    exit 1
fi

echo -e "${GREEN}✅ PostgreSQL encontrado${NC}"

# Verificar si el usuario ya existe
echo -e "\n${YELLOW}Verificando si el usuario ya existe...${NC}"
USER_EXISTS=$(sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='$DB_USER'")

if [ "$USER_EXISTS" = "1" ]; then
    echo -e "${YELLOW}⚠️  Usuario $DB_USER ya existe${NC}"
    echo -e "${YELLOW}¿Deseas eliminarlo y recrearlo? (y/n)${NC}"
    read -r recreate
    
    if [ "$recreate" = "y" ]; then
        echo -e "${YELLOW}Eliminando usuario y base de datos...${NC}"
        sudo -u postgres psql -c "DROP DATABASE IF EXISTS $DB_NAME;"
        sudo -u postgres psql -c "DROP USER IF EXISTS $DB_USER;"
        echo -e "${GREEN}✅ Usuario eliminado${NC}"
    else
        echo -e "${YELLOW}Usando usuario existente${NC}"
        DB_ALREADY_EXISTS=true
    fi
fi

if [ "$DB_ALREADY_EXISTS" != "true" ]; then
    # Crear usuario
    echo -e "\n${YELLOW}Creando usuario $DB_USER...${NC}"
    sudo -u postgres psql -c "CREATE USER $DB_USER WITH PASSWORD '$DB_PASSWORD';"
    echo -e "${GREEN}✅ Usuario creado${NC}"

    # Crear base de datos
    echo -e "\n${YELLOW}Creando base de datos $DB_NAME...${NC}"
    sudo -u postgres psql -c "CREATE DATABASE $DB_NAME OWNER $DB_USER;"
    echo -e "${GREEN}✅ Base de datos creada${NC}"

    # Otorgar privilegios
    echo -e "\n${YELLOW}Otorgando privilegios...${NC}"
    sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE $DB_NAME TO $DB_USER;"
    
    # Privilegios en schema
    sudo -u postgres psql -d $DB_NAME -c "GRANT ALL ON SCHEMA public TO $DB_USER;"
    sudo -u postgres psql -d $DB_NAME -c "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO $DB_USER;"
    sudo -u postgres psql -d $DB_NAME -c "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO $DB_USER;"
    
    echo -e "${GREEN}✅ Privilegios otorgados${NC}"
fi

# Ejecutar schema
echo -e "\n${YELLOW}¿Deseas ejecutar el schema SQL? (y/n)${NC}"
read -r run_schema

if [ "$run_schema" = "y" ]; then
    if [ -f "shared/database/schema.sql" ]; then
        echo -e "${YELLOW}Ejecutando schema.sql...${NC}"
        PGPASSWORD=$DB_PASSWORD psql -U $DB_USER -d $DB_NAME -f shared/database/schema.sql
        echo -e "${GREEN}✅ Schema ejecutado${NC}"
    else
        echo -e "${RED}❌ Archivo schema.sql no encontrado${NC}"
    fi
fi

# Verificar conexión
echo -e "\n${YELLOW}Verificando conexión...${NC}"
if PGPASSWORD=$DB_PASSWORD psql -U $DB_USER -d $DB_NAME -c "SELECT version();" > /dev/null 2>&1; then
    echo -e "${GREEN}✅ Conexión exitosa${NC}"
else
    echo -e "${RED}❌ Error en la conexión${NC}"
    exit 1
fi

# Mostrar configuración
echo -e "\n${GREEN}=============================================="
echo -e "✅ Configuración completada"
echo -e "==============================================${NC}"
echo -e "\n${YELLOW}Configuración para .env:${NC}"
echo "DB_HOST=localhost"
echo "DB_PORT=5432"
echo "DB_NAME=$DB_NAME"
echo "DB_USER=$DB_USER"
echo "DB_PASSWORD=$DB_PASSWORD"
echo ""
echo -e "${YELLOW}Comando de conexión:${NC}"
echo "psql -U $DB_USER -d $DB_NAME"
echo ""