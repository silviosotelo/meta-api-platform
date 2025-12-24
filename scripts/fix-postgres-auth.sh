#!/bin/bash

echo "🔧 Arreglando autenticación de PostgreSQL"
echo "=========================================="

# Encontrar archivo pg_hba.conf
HBA_FILE=$(sudo -u postgres psql -tAc "SHOW hba_file;")

echo "📁 Archivo pg_hba.conf: $HBA_FILE"
echo ""

# Hacer backup
echo "📦 Creando backup..."
sudo cp $HBA_FILE ${HBA_FILE}.backup.$(date +%Y%m%d_%H%M%S)
echo "✅ Backup creado"

# Mostrar configuración actual
echo ""
echo "📋 Configuración actual:"
sudo grep -v "^#" $HBA_FILE | grep -v "^$"

echo ""
echo "🔄 Cambiando 'peer' a 'md5'..."

# Cambiar peer a md5 para local
sudo sed -i 's/local\s*all\s*all\s*peer/local   all             all                                     md5/' $HBA_FILE

# Cambiar peer/ident a md5 para host
sudo sed -i 's/host\s*all\s*all\s*127.0.0.1\/32\s*ident/host    all             all             127.0.0.1\/32            md5/' $HBA_FILE
sudo sed -i 's/host\s*all\s*all\s*127.0.0.1\/32\s*peer/host    all             all             127.0.0.1\/32            md5/' $HBA_FILE
sudo sed -i 's/host\s*all\s*all\s*::1\/128\s*ident/host    all             all             ::1\/128                 md5/' $HBA_FILE
sudo sed -i 's/host\s*all\s*all\s*::1\/128\s*peer/host    all             all             ::1\/128                 md5/' $HBA_FILE

echo "✅ Cambios realizados"

echo ""
echo "📋 Nueva configuración:"
sudo grep -v "^#" $HBA_FILE | grep -v "^$"

echo ""
echo "🔄 Reiniciando PostgreSQL..."

# Detectar sistema e intentar reiniciar
if command -v systemctl &> /dev/null; then
    # SystemD (Ubuntu/Debian/CentOS moderno)
    PG_VERSION=$(psql --version | grep -oP '\d+' | head -1)
    
    # Intentar diferentes nombres de servicio
    if sudo systemctl restart postgresql; then
        echo "✅ PostgreSQL reiniciado (postgresql)"
    elif sudo systemctl restart postgresql@${PG_VERSION}-main; then
        echo "✅ PostgreSQL reiniciado (postgresql@${PG_VERSION}-main)"
    elif sudo systemctl restart postgresql-${PG_VERSION}; then
        echo "✅ PostgreSQL reiniciado (postgresql-${PG_VERSION})"
    else
        echo "⚠️  No se pudo reiniciar automáticamente"
        echo "Ejecuta manualmente: sudo systemctl restart postgresql"
    fi
elif command -v service &> /dev/null; then
    # Service (sistemas antiguos)
    sudo service postgresql restart
    echo "✅ PostgreSQL reiniciado"
else
    echo "⚠️  Sistema de init no reconocido"
    echo "Reinicia PostgreSQL manualmente"
fi

echo ""
echo "✅ Configuración completada"
echo ""
echo "🧪 Prueba la conexión con:"
echo "psql -U meta_leads_user -d meta_leads"