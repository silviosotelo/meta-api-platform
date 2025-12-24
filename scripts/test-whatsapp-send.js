require('dotenv').config();
const axios = require('axios');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function question(query) {
  return new Promise(resolve => rl.question(query, resolve));
}

async function testWhatsAppSend() {
  console.log('📱 Test de Envío de WhatsApp\n');
  console.log('═'.repeat(60));

  const config = {
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID,
    accessToken: process.env.META_ACCESS_TOKEN,
    apiVersion: process.env.META_API_VERSION || 'v21.0'
  };

  // Solicitar número de destino
  console.log('\n⚠️  IMPORTANTE:');
  console.log('El número debe estar registrado como "test number" si estás en modo desarrollo.');
  console.log('Verifica en: https://developers.facebook.com/apps/\n');
  
  const toNumber = await question('Número de destino (ej: 595994116214): ');
  
  if (!toNumber) {
    console.log('❌ Número requerido');
    rl.close();
    return;
  }

  const formattedNumber = toNumber.startsWith('+') ? toNumber.substring(1) : toNumber;

  console.log('\n📝 Selecciona tipo de mensaje:');
  console.log('1. Texto simple');
  console.log('2. Template (hello_world)');
  
  const messageType = await question('\nOpción (1 o 2): ');

  let payload;

  if (messageType === '2') {
    // Template hello_world (viene pre-aprobado)
    payload = {
      messaging_product: 'whatsapp',
      to: formattedNumber,
      type: 'template',
      template: {
        name: 'hello_world',
        language: {
          code: 'en_US'
        }
      }
    };
  } else {
    // Mensaje de texto
    const message = await question('\nMensaje a enviar: ') || 'Hola! Este es un mensaje de prueba 👋';
    
    payload = {
      messaging_product: 'whatsapp',
      to: formattedNumber,
      type: 'text',
      text: {
        preview_url: false,
        body: message
      }
    };
  }

  console.log('\n📤 Enviando mensaje...\n');
  console.log('Payload:', JSON.stringify(payload, null, 2));
  console.log('');

  try {
    const url = `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/messages`;
    
    const response = await axios.post(url, payload, {
      headers: {
        'Authorization': `Bearer ${config.accessToken}`,
        'Content-Type': 'application/json'
      }
    });

    console.log('✅ Mensaje enviado!\n');
    console.log('Response:', JSON.stringify(response.data, null, 2));
    console.log('');
    
    const messageId = response.data.messages[0].id;
    console.log('📬 Message ID:', messageId);
    console.log('📞 Enviado a:', response.data.contacts[0].wa_id);
    console.log('');
    console.log('⏳ Esperando entrega...');
    console.log('');
    console.log('Para verificar estado:');
    console.log(`node scripts/check-message-status.js "${messageId}"`);
    console.log('');
    console.log('⚠️  Si NO recibes el mensaje:');
    console.log('1. El número debe estar en la lista de "test numbers"');
    console.log('2. Verifica que WhatsApp esté instalado en ese número');
    console.log('3. Revisa los webhooks para ver errores de entrega');
    console.log('');
    console.log('Para agregar número de prueba:');
    console.log('https://developers.facebook.com/apps/ > Tu App > WhatsApp > API Setup');

  } catch (error) {
    console.error('❌ Error enviando mensaje:\n');
    console.error(JSON.stringify(error.response?.data || error.message, null, 2));
    console.error('');
    
    if (error.response?.data?.error?.code === 131047) {
      console.log('💡 Error 131047: Número no es válido para recibir mensajes');
      console.log('');
      console.log('Soluciones:');
      console.log('1. Agrega el número como "test number"');
      console.log('2. Verifica el formato: sin + ni espacios (ej: 595994116214)');
      console.log('3. Asegúrate que el número tenga WhatsApp activo');
    }
  }

  rl.close();
}

testWhatsAppSend();