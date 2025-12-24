const axios = require('axios');
const config = require('../../../shared/config');

class WhatsAppNotifier {
  
  // Enviar notificación genérica
  static async send({ to, message, templateName, templateParams }) {
    try {
      const url = `https://graph.facebook.com/${config.whatsapp.apiVersion}/${config.whatsapp.phoneNumberId}/messages`;
      
      let payload = {
        messaging_product: 'whatsapp',
        to: to
      };

      // Si es template
      if (templateName) {
        payload.type = 'template';
        payload.template = {
          name: templateName,
          language: { code: templateParams?.language || 'es' },
          components: templateParams?.components || []
        };
      } 
      // Si es mensaje de texto
      else if (message) {
        payload.type = 'text';
        payload.text = { body: message };
      }

      console.log('Sending WhatsApp notification', { to, type: payload.type });

      const response = await axios.post(url, payload, {
        headers: {
          'Authorization': `Bearer ${config.whatsapp.accessToken}`,
          'Content-Type': 'application/json'
        },
        timeout: 30000
      });

      const messageId = response.data.messages[0].id;

      console.log('WhatsApp notification sent', { messageId, to });

      return {
        success: true,
        messageId,
        to,
        response: response.data
      };

    } catch (error) {
      console.error('Error sending WhatsApp notification:', {
        error: error.message,
        response: error.response?.data
      });

      return {
        success: false,
        error: error.response?.data?.error?.message || error.message,
        to
      };
    }
  }

  // Notificación de nuevo lead
  static async sendLeadNotification(lead) {
    try {
      const phone = process.env.LEAD_NOTIFICATIONS_PHONE;
      
      if (!phone) {
        console.warn('LEAD_NOTIFICATIONS_PHONE not configured');
        return { success: false, error: 'Phone not configured' };
      }

      const fields = lead.field_data || {};
      
      // Formatear mensaje
      let message = '🎯 *Nuevo Lead Recibido*\n\n';
      message += `📅 *Fecha:* ${new Date(lead.created_time).toLocaleString('es-PY', { timeZone: 'America/Asuncion' })}\n`;
      message += `📋 *Formulario:* ${lead.form_name || 'N/A'}\n`;
      message += `📢 *Campaña:* ${lead.campaign_name || 'N/A'}\n`;
      
      if (lead.ad_name) {
        message += `📺 *Anuncio:* ${lead.ad_name}\n`;
      }
      
      message += `\n*Datos del contacto:*\n`;

      // Campos principales
      const priorityFields = ['full_name', 'first_name', 'last_name', 'email', 'phone_number'];
      const otherFields = [];

      for (const [key, value] of Object.entries(fields)) {
        if (priorityFields.includes(key)) {
          message += `• *${this.formatFieldName(key)}:* ${value}\n`;
        } else {
          otherFields.push({ key, value });
        }
      }

      // Otros campos
      if (otherFields.length > 0) {
        message += `\n*Información adicional:*\n`;
        for (const { key, value } of otherFields) {
          message += `• *${this.formatFieldName(key)}:* ${value}\n`;
        }
      }

      // Score si existe
      if (lead.metadata?.score) {
        message += `\n⭐ *Puntuación:* ${lead.metadata.score}/100`;
      }

      message += `\n🔗 *ID Lead:* ${lead.id}`;

      return await this.send({
        to: phone,
        message: message
      });

    } catch (error) {
      console.error('Error sending lead notification:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  // Notificación de error crítico
  static async sendErrorNotification({ title, error, details = {} }) {
    try {
      const phone = process.env.ERROR_NOTIFICATIONS_PHONE || process.env.LEAD_NOTIFICATIONS_PHONE;
      
      if (!phone) {
        console.warn('Error notifications phone not configured');
        return { success: false, error: 'Phone not configured' };
      }

      const timestamp = new Date().toLocaleString('es-PY', { timeZone: 'America/Asuncion' });
      
      let message = `🚨 *ERROR - ${title}*\n\n`;
      message += `📅 *Fecha:* ${timestamp}\n`;
      message += `❌ *Error:* ${error}\n`;
      
      if (details.endpoint) {
        message += `🔗 *Endpoint:* ${details.endpoint}\n`;
      }
      
      if (details.service) {
        message += `⚙️ *Servicio:* ${details.service}\n`;
      }
      
      if (details.stack) {
        message += `\n📋 *Stack:*\n\`\`\`${details.stack.substring(0, 200)}\`\`\``;
      }

      return await this.send({
        to: phone,
        message: message
      });

    } catch (err) {
      console.error('Error sending error notification:', err);
      return {
        success: false,
        error: err.message
      };
    }
  }

  // Formatear nombre de campo
  static formatFieldName(fieldName) {
    const fieldMap = {
      full_name: 'Nombre Completo',
      first_name: 'Nombre',
      last_name: 'Apellido',
      email: 'Email',
      phone_number: 'Teléfono',
      company_name: 'Empresa',
      job_title: 'Cargo',
      city: 'Ciudad',
      state: 'Estado/Provincia',
      country: 'País',
      street_address: 'Dirección',
      zip_code: 'Código Postal'
    };

    return fieldMap[fieldName] || fieldName.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  }
}

module.exports = WhatsAppNotifier;