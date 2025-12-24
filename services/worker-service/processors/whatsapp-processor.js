const axios = require('axios');
const db = require('../../../shared/database/postgres');
const cache = require('../../../shared/cache/redis');
const config = require('../../../shared/config');

class WhatsAppProcessor {
  
  // Procesar mensaje entrante
  static async processInboundMessage(job) {
    const { message, contact, metadata } = job.data;
    
    try {
      console.log('Processing inbound message', {
        messageId: message.id,
        from: message.from,
        type: message.type
      });

      // 1. Obtener o crear conversación
      const conversation = await this.getOrCreateConversation(
        message.from,
        contact?.profile?.name
      );

      // 2. Guardar mensaje en DB
      const savedMessage = await this.saveInboundMessage(
        conversation.id,
        message,
        metadata
      );

      // 3. Publicar evento para procesamiento en tiempo real
      await cache.publish('whatsapp:message:received', {
        conversationId: conversation.id,
        messageId: savedMessage.id,
        from: message.from,
        type: message.type,
        content: this.extractMessageContent(message)
      });

      // 4. Marcar mensaje como leído (opcional)
      if (process.env.AUTO_READ_MESSAGES === 'true') {
        await this.markAsRead(message.id);
      }

      // 5. Procesamiento inteligente basado en contenido
      await this.processMessageContent(conversation, message);

      return {
        success: true,
        messageId: savedMessage.id,
        conversationId: conversation.id
      };

    } catch (error) {
      console.error('Error processing inbound message:', error);
      throw error;
    }
  }

  // Obtener o crear conversación
  static async getOrCreateConversation(phoneNumber, contactName) {
    const query = `
      INSERT INTO whatsapp_conversations (phone_number, contact_name, last_message_time, status)
      VALUES ($1, $2, NOW(), 'active')
      ON CONFLICT (phone_number) 
      DO UPDATE SET 
        last_message_time = NOW(),
        contact_name = COALESCE(EXCLUDED.contact_name, whatsapp_conversations.contact_name),
        updated_at = NOW()
      RETURNING *
    `;

    const result = await db.query(query, [phoneNumber, contactName]);
    return result.rows[0];
  }

  // Guardar mensaje entrante
  static async saveInboundMessage(conversationId, message, metadata) {
    const content = this.extractMessageContent(message);
    
    const query = `
      INSERT INTO whatsapp_messages (
        conversation_id,
        message_id,
        direction,
        phone_number,
        message_type,
        content,
        media_url,
        media_mime_type,
        timestamp,
        metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *
    `;

    const values = [
      conversationId,
      message.id,
      'inbound',
      message.from,
      message.type,
      content,
      message[message.type]?.link || null,
      message[message.type]?.mime_type || null,
      new Date(message.timestamp * 1000),
      { metadata, raw: message }
    ];

    const result = await db.query(query, values);
    return result.rows[0];
  }

  // Extraer contenido del mensaje
  static extractMessageContent(message) {
    switch (message.type) {
      case 'text':
        return message.text?.body;
      case 'image':
        return message.image?.caption || '[Image]';
      case 'document':
        return message.document?.filename || '[Document]';
      case 'audio':
        return '[Audio]';
      case 'video':
        return message.video?.caption || '[Video]';
      case 'location':
        return `[Location: ${message.location?.latitude}, ${message.location?.longitude}]`;
      case 'contacts':
        return '[Contact Card]';
      case 'button':
        return message.button?.text || '[Button Response]';
      case 'interactive':
        return message.interactive?.button_reply?.title || 
               message.interactive?.list_reply?.title || '[Interactive Response]';
      default:
        return `[${message.type}]`;
    }
  }

  // Marcar mensaje como leído
  static async markAsRead(messageId) {
    try {
      const url = `${config.whatsapp.baseUrl}/${config.whatsapp.phoneNumberId}/messages`;
      
      await axios.post(url, {
        messaging_product: 'whatsapp',
        status: 'read',
        message_id: messageId
      }, {
        headers: {
          'Authorization': `Bearer ${config.whatsapp.accessToken}`,
          'Content-Type': 'application/json'
        }
      });

      console.log('Message marked as read', { messageId });
    } catch (error) {
      console.error('Error marking message as read:', error.response?.data || error.message);
    }
  }

  // Procesamiento inteligente basado en contenido
  static async processMessageContent(conversation, message) {
    if (message.type !== 'text') return;

    const text = message.text?.body?.toLowerCase();
    
    // Auto-respuestas simples
    if (text.includes('hola') || text.includes('hello')) {
      // Enviar respuesta automática
      await this.sendAutoResponse(conversation.phone_number, {
        type: 'text',
        text: '¡Hola! Gracias por tu mensaje. Un asesor te responderá pronto.'
      });
    }

    // Detección de keywords para categorización
    const keywords = {
      info: ['información', 'info', 'detalle'],
      precio: ['precio', 'costo', 'cuanto'],
      contacto: ['contacto', 'llamar', 'teléfono']
    };

    for (const [category, words] of Object.entries(keywords)) {
      if (words.some(word => text.includes(word))) {
        await db.query(
          'UPDATE whatsapp_conversations SET metadata = metadata || $1 WHERE id = $2',
          [JSON.stringify({ category }), conversation.id]
        );
        break;
      }
    }
  }

  // Enviar respuesta automática
  static async sendAutoResponse(to, message) {
    try {
      const url = `https://graph.facebook.com/${config.whatsapp.apiVersion}/${config.whatsapp.phoneNumberId}/messages`;
      
      const payload = {
        messaging_product: 'whatsapp',
        to: to,
        ...message
      };

      const response = await axios.post(url, payload, {
        headers: {
          'Authorization': `Bearer ${config.whatsapp.accessToken}`,
          'Content-Type': 'application/json'
        }
      });

      console.log('Auto-response sent', { to, messageId: response.data.messages[0].id });
      return response.data;

    } catch (error) {
      console.error('Error sending auto-response:', error.response?.data || error.message);
    }
  }

  // Enviar mensaje de WhatsApp
  static async sendMessage(job) {
    const { to, message, conversationId } = job.data;

    try {
      const url = `https://graph.facebook.com/${config.whatsapp.apiVersion}/${config.whatsapp.phoneNumberId}/messages`;
      
      const payload = {
        messaging_product: 'whatsapp',
        to: to,
        ...message
      };

      console.log('Sending WhatsApp message', { to, type: message.type });

      const response = await axios.post(url, payload, {
        headers: {
          'Authorization': `Bearer ${config.whatsapp.accessToken}`,
          'Content-Type': 'application/json'
        },
        timeout: 30000
      });

      const messageId = response.data.messages[0].id;

      // Guardar mensaje saliente en DB
      await this.saveOutboundMessage(conversationId, to, message, messageId, 'sent');

      console.log('Message sent successfully', { messageId, to });

      return {
        success: true,
        messageId,
        response: response.data
      };

    } catch (error) {
      console.error('Error sending message:', error.response?.data || error.message);

      // Guardar mensaje fallido
      await this.saveOutboundMessage(
        conversationId,
        to,
        message,
        null,
        'failed',
        error.response?.data?.error
      );

      throw error;
    }
  }

  // Guardar mensaje saliente
  static async saveOutboundMessage(conversationId, phoneNumber, message, messageId, status, error = null) {
    const content = message.text?.body || 
                   message.template?.name || 
                   `[${message.type}]`;

    const query = `
      INSERT INTO whatsapp_messages (
        conversation_id,
        message_id,
        direction,
        phone_number,
        message_type,
        content,
        template_name,
        template_language,
        template_params,
        status,
        error_code,
        error_message,
        timestamp,
        metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW(), $13)
      RETURNING *
    `;

    const values = [
      conversationId,
      messageId,
      'outbound',
      phoneNumber,
      message.type,
      content,
      message.template?.name || null,
      message.template?.language?.code || null,
      message.template?.components ? JSON.stringify(message.template.components) : null,
      status,
      error?.code || null,
      error?.message || null,
      { raw: message }
    ];

    const result = await db.query(query, values);
    return result.rows[0];
  }

  // Enviar template de WhatsApp
  static async sendTemplate(job) {
    const { to, templateName, languageCode, components } = job.data;

    const message = {
      type: 'template',
      template: {
        name: templateName,
        language: { code: languageCode || 'es' },
        components: components || []
      }
    };

    return await this.sendMessage({ 
      data: { 
        ...job.data, 
        message 
      } 
    });
  }
}

module.exports = WhatsAppProcessor;