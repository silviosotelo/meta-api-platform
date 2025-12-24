require('dotenv').config();
const axios = require('axios');

async function checkTestNumbers() {
  console.log('📱 Verificando Números de Prueba\n');

  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = process.env.META_ACCESS_TOKEN;
  const apiVersion = process.env.META_API_VERSION || 'v21.0';

  if (!phoneNumberId || !accessToken) {
    console.error('❌ Falta configuración en .env');
    process.exit(1);
  }

  try {
    // Obtener información del phone number
    const phoneUrl = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}`;
    
    const response = await axios.get(phoneUrl, {
      params: {
        access_token: accessToken,
        fields: 'id,verified_name,display_phone_number,quality_rating,is_official_business_account,account_mode'
      }
    });

    const phone = response.data;
    
    console.log('📞 Información del Número de WhatsApp:\n');
    console.log('ID:', phone.id);
    console.log('Nombre:', phone.verified_name);
    console.log('Número:', phone.display_phone_number);
    console.log('Quality:', phone.quality_rating);
    console.log('Modo:', phone.account_mode || 'SANDBOX');
    console.log('Cuenta Oficial:', phone.is_official_business_account ? 'Sí' : 'No');
    console.log('');

    if (!phone.is_official_business_account || phone.account_mode === 'SANDBOX') {
      console.log('⚠️  Tu cuenta está en MODO DESARROLLO/SANDBOX');
      console.log('');
      console.log('Esto significa que:');
      console.log('1. Solo puedes enviar mensajes a números registrados como "test numbers"');
      console.log('2. Tienes límite de 1000 conversaciones gratuitas');
      console.log('3. Debes agregar números manualmente en:');
      console.log('   https://developers.facebook.com/apps/');
      console.log('   > Tu App > WhatsApp > API Setup > "To" section');
      console.log('');
      console.log('Para modo PRODUCCIÓN:');
      console.log('1. Verifica tu Business (Business Verification)');
      console.log('2. Completa el proceso de Go Live');
      console.log('3. Envía templates para aprobación');
    } else {
      console.log('✅ Cuenta en modo PRODUCCIÓN');
    }

  } catch (error) {
    console.error('❌ Error:', error.response?.data || error.message);
  }
}

checkTestNumbers();