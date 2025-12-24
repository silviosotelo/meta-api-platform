const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const config = require('../../shared/config');
const db = require('../../shared/database/postgres');
const queueManager = require('../../shared/queue');
const cache = require('../../shared/cache/redis');

const app = express();
const port = process.env.WEBHOOK_PORT || 3001;

app.use(helmet());
app.use(cors());
app.use(express.json());

// Crear queue para procesamiento
const messageQueue = queueManager.createQueue('whatsapp-messages');
const leadQueue = queueManager.createQueue('meta-leads');

// Verificación de webhook (GET) - Meta/WhatsApp
app.get('/webhooks/whatsapp', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  console.log('Webhook verification request', { mode, token });

  if (mode === 'subscribe' && token === config.whatsapp.webhookVerifyToken) {
    console.log('✅ Webhook verified successfully');
    res.status(200).send(challenge);
  } else {
    console.error('❌ Webhook verification failed');
    res.sendStatus(403);
  }
});

// Recepción de webhooks WhatsApp (POST)
app.post('/webhooks/whatsapp', async (req, res) => {
  try {
    console.log('WhatsApp webhook received', JSON.stringify(req.body, null, 2));

    // Responder inmediatamente (requisito de Meta)
    res.sendStatus(200);

    const { entry } = req.body;
    if (!entry || entry.length === 0) {
      console.warn('No entry in webhook');
      return;
    }

    // Procesar cada entrada
    for (const item of entry) {
      const changes = item.changes || [];
      
      for (const change of changes) {
        if (change.field === 'messages') {
          await processWhatsAppMessages(change.value);
        }
      }
    }

  } catch (error) {
    console.error('Error processing WhatsApp webhook:', error);
  }
});

// Función para procesar mensajes de WhatsApp
async function processWhatsAppMessages(value) {
  try {
    const { messages, contacts, metadata } = value;

    if (!messages || messages.length === 0) {
      return;
    }

    for (const message of messages) {
      const contact = contacts?.find(c => c.wa_id === message.from);
      
      // Agregar a cola para procesamiento asíncrono
      await queueManager.addJob('whatsapp-messages', 'process-inbound-message', {
        message,
        contact,
        metadata,
        receivedAt: new Date().toISOString()
      });

      console.log('Message queued for processing', {
        messageId: message.id,
        from: message.from,
        type: message.type
      });
    }

  } catch (error) {
    console.error('Error in processWhatsAppMessages:', error);
  }
}

// Webhook para Leads de Meta
app.get('/webhooks/meta-leads', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === config.meta.webhookVerifyToken) {
    console.log('✅ Meta leads webhook verified');
    res.status(200).send(challenge);
  } else {
    console.error('❌ Meta leads webhook verification failed');
    res.sendStatus(403);
  }
});

app.post('/webhooks/meta-leads', async (req, res) => {
  try {
    console.log('Meta leads webhook received', JSON.stringify(req.body, null, 2));

    res.sendStatus(200);

    const { entry } = req.body;
    if (!entry || entry.length === 0) {
      return;
    }

    for (const item of entry) {
      const changes = item.changes || [];
      
      for (const change of changes) {
        if (change.field === 'leadgen') {
          const leadgenData = change.value;
          
          // Agregar a cola
          await queueManager.addJob('meta-leads', 'process-new-lead', {
            leadId: leadgenData.leadgen_id,
            formId: leadgenData.form_id,
            pageId: leadgenData.page_id,
            adId: leadgenData.ad_id,
            createdTime: leadgenData.created_time,
            receivedAt: new Date().toISOString()
          });

          console.log('Lead queued for processing', {
            leadId: leadgenData.leadgen_id,
            formId: leadgenData.form_id
          });
        }
      }
    }

  } catch (error) {
    console.error('Error processing Meta leads webhook:', error);
  }
});

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    service: 'webhook-service',
    timestamp: new Date().toISOString(),
    queues: {
      messages: messageQueue.name,
      leads: leadQueue.name
    }
  });
});

app.listen(port, () => {
  console.log(`🎣 Webhook Service running on port ${port}`);
  console.log(`📱 WhatsApp: http://localhost:${port}/webhooks/whatsapp`);
  console.log(`🎯 Leads: http://localhost:${port}/webhooks/meta-leads`);
});

module.exports = app;