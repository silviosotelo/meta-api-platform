require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD
});

async function testConnection() {
  try {
    console.log('🔄 Probando conexión a PostgreSQL...');
    console.log('Host:', process.env.DB_HOST);
    console.log('Database:', process.env.DB_NAME);
    console.log('User:', process.env.DB_USER);
    console.log('');
    
    // Test conexión
    const result = await pool.query('SELECT version()');
    console.log('✅ Conexión exitosa!');
    console.log('PostgreSQL version:', result.rows[0].version.split('\n')[0]);
    console.log('');
    
    // Verificar extensiones
    const extensions = await pool.query(`
      SELECT extname, extversion 
      FROM pg_extension 
      WHERE extname IN ('pgcrypto', 'uuid-ossp')
      ORDER BY extname;
    `);
    
    console.log('🔌 Extensiones instaladas:');
    if (extensions.rows.length > 0) {
      extensions.rows.forEach(row => {
        console.log(`  ✅ ${row.extname} (v${row.extversion})`);
      });
    } else {
      console.log('  ⚠️  No hay extensiones instaladas');
    }
    console.log('');
    
    // Verificar tablas
    const tables = await pool.query(`
      SELECT 
        table_name,
        (SELECT COUNT(*) FROM information_schema.columns 
         WHERE table_schema = 'public' AND table_name = t.table_name) as column_count
      FROM information_schema.tables t
      WHERE table_schema = 'public'
      ORDER BY table_name;
    `);
    
    console.log('📋 Tablas encontradas:', tables.rows.length);
    if (tables.rows.length > 0) {
      tables.rows.forEach(row => {
        console.log(`  ✅ ${row.table_name} (${row.column_count} columnas)`);
      });
    } else {
      console.log('  ⚠️  No hay tablas creadas');
    }
    console.log('');
    
    // Verificar índices
    const indexes = await pool.query(`
      SELECT 
        schemaname,
        tablename,
        indexname
      FROM pg_indexes
      WHERE schemaname = 'public'
      ORDER BY tablename, indexname;
    `);
    
    console.log('🔍 Índices creados:', indexes.rows.length);
    console.log('');
    
    // Verificar triggers
    const triggers = await pool.query(`
      SELECT 
        trigger_name,
        event_object_table,
        action_statement
      FROM information_schema.triggers
      WHERE trigger_schema = 'public'
      ORDER BY event_object_table, trigger_name;
    `);
    
    console.log('⚡ Triggers creados:', triggers.rows.length);
    if (triggers.rows.length > 0) {
      triggers.rows.forEach(row => {
        console.log(`  ✅ ${row.trigger_name} en ${row.event_object_table}`);
      });
    }
    console.log('');
    
    // Test de inserción
    console.log('🧪 Probando inserción en whatsapp_conversations...');
    const testInsert = await pool.query(`
      INSERT INTO whatsapp_conversations (phone_number, contact_name, status)
      VALUES ('595981000000', 'Test Contact', 'active')
      RETURNING id, phone_number, contact_name, created_at;
    `);
    
    console.log('  ✅ Inserción exitosa!');
    console.log('  ID generado:', testInsert.rows[0].id);
    console.log('  Teléfono:', testInsert.rows[0].phone_number);
    console.log('  Creado:', testInsert.rows[0].created_at);
    
    // Limpiar test
    await pool.query(`DELETE FROM whatsapp_conversations WHERE phone_number = '595981000000'`);
    console.log('  🗑️  Datos de prueba eliminados');
    console.log('');
    
    console.log('✅ TODAS LAS VERIFICACIONES PASARON');
    console.log('');
    console.log('🚀 La base de datos está lista para usarse');
    
    await pool.end();
    process.exit(0);
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error('');
    console.error('Detalles del error:');
    console.error(error);
    console.error('');
    console.error('Verifica:');
    console.error('1. PostgreSQL está corriendo');
    console.error('2. Credenciales en .env son correctas');
    console.error('3. Base de datos existe y tiene las extensiones instaladas');
    console.error('4. Usuario tiene permisos suficientes');
    console.error('');
    console.error('Intenta ejecutar: ./scripts/reset-db.sh');
    
    await pool.end();
    process.exit(1);
  }
}

testConnection();