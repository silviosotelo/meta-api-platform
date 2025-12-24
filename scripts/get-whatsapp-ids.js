require('dotenv').config();
const axios = require('axios');

async function getWhatsAppIDs() {
  console.log('🔍 Obteniendo IDs de WhatsApp Business...\n');

  const accessToken = process.env.META_ACCESS_TOKEN;
  const businessAccountId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;

  if (!accessToken) {
    console.error('❌ META_ACCESS_TOKEN no configurado en .env');
    process.exit(1);
  }

  try {
    console.log('📱 Consultando Meta Graph API...\n');

    // Si tienes el Business Account ID
    if (businessAccountId) {
      console.log('🔑 WHATSAPP_BUSINESS_ACCOUNT_ID:', businessAccountId);
      
      const url = `https://graph.facebook.com/v21.0/${businessAccountId}/phone_numbers`;
      
      const response = await axios.get(url, {
        params: {
          access_token: accessToken
        }
      });

      console.log('✅ Números de teléfono encontrados:\n');
      
      if (response.data.data && response.data.data.length > 0) {
        response.data.data.forEach((phone, index) => {
          console.log(`📞 Número ${index + 1}:`);
          console.log('   Display Name:', phone.verified_name);
          console.log('   Phone Number:', phone.display_phone_number);
          console.log('   Phone Number ID:', phone.id);
          console.log('   Quality Rating:', phone.quality_rating);
          console.log('   Status:', phone.status || 'N/A');
          console.log('');
        });

        console.log('📋 Configuración para .env:\n');
        console.log(`WHATSAPP_PHONE_NUMBER_ID=${response.data.data[0].id}`);
        console.log(`WHATSAPP_BUSINESS_ACCOUNT_ID=${businessAccountId}`);
      } else {
        console.log('⚠️  No se encontraron números de teléfono');
        console.log('Verifica que tu WhatsApp Business esté configurado correctamente');
      }

    } else {
      console.log('⚠️  WHATSAPP_BUSINESS_ACCOUNT_ID no configurado');
      console.log('');
      console.log('Para obtenerlo:');
      console.log('1. Ve a: https://business.facebook.com/');
      console.log('2. WhatsApp Manager > Settings');
      console.log('3. Copia el "WhatsApp Business Account ID"');
      console.log('');
      console.log('O usa Graph API Explorer:');
      console.log('https://developers.facebook.com/tools/explorer/');
    }

  } catch (error) {
    console.error('❌ Error:', error.response?.data || error.message);
    console.error('');
    console.error('Posibles causas:');
    console.error('1. El token de acceso no es válido');
    console.error('2. El token no tiene los permisos necesarios');
    console.error('3. El WHATSAPP_BUSINESS_ACCOUNT_ID es incorrecto');
    console.error('');
    console.error('Permisos necesarios:');
    console.error('- whatsapp_business_messaging');
    console.error('- whatsapp_business_management');
    process.exit(1);
  }
}

getWhatsAppIDs();