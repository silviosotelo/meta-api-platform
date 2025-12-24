require('dotenv').config();
const axios = require('axios');

async function checkMessageStatus() {
  console.log('📨 Verificar Estado de Mensaje\n');

  const messageId = process.argv[2];
  
  if (!messageId) {
    console.log('Uso: node scripts/check-message-status.js <message_id>');
    console.log('');
    console.log('Ejemplo:');
    console.log('node scripts/check-message-status.js wamid.HBgMNTk1OTk0MTE2MjE0FQIAERgSQkU4NUJFRUQyNjFEOEZBMDc4AA==');
    process.exit(1);
  }

  const accessToken = process.env.META_ACCESS_TOKEN;
  const apiVersion = process.env.META_API_VERSION || 'v21.0';

  try {
    // Verificar estado del mensaje
    const url = `https://graph.facebook.com/${apiVersion}/${messageId}`;
    
    const response = await axios.get(url, {
      params: {
        access_token: accessToken
      }
    });

    console.log('Estado del mensaje:\n');
    console.log(JSON.stringify(response.data, null, 2));

  } catch (error) {
    if (error.response?.status === 404) {
      console.log('⚠️  Mensaje no encontrado o aún no procesado');
      console.log('');
      console.log('Esto puede significar:');
      console.log('1. El mensaje fue rechazado silenciosamente');
      console.log('2. El número de destino no está en la lista de prueba');
      console.log('3. El mensaje está en cola de procesamiento');
    } else {
      console.error('❌ Error:', error.response?.data || error.message);
    }
  }
}

checkMessageStatus();