const express = require('express');
const router = express.Router();
const db = require('../../../shared/database/postgres');
const queueManager = require('../../../shared/queue');
const cache = require('../../../shared/cache/redis');
const { body, param, query, validationResult } = require('express-validator');

// Middleware de validación
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Validation error',
      details: errors.array()
    });
  }
  next();
};

// Obtener conversaciones
router.get('/conversations',
  query('status').optional().isIn(['active', 'archived', 'blocked']),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('offset').optional().isInt({ min: 0 }),
  validate,
  async (req, res) => {
    try {
      const { status = 'active', limit = 20, offset = 0 } = req.query;

      const query = `
        SELECT 
          c.*,
          (SELECT COUNT(*) FROM whatsapp_messages m WHERE m.conversation_id = c.id) as message_count,
          (SELECT COUNT(*) FROM whatsapp_messages m WHERE m.conversation_id = c.id AND m.direction = 'inbound' AND m.metadata->>'read' IS NULL) as unread_count
        FROM whatsapp_conversations c
        WHERE c.status = $1
        ORDER BY c.last_message_time DESC
        LIMIT $2 OFFSET $3
      `;

      const result = await db.query(query, [status, limit, offset]);

      // Count total
      const countResult = await db.query(
        'SELECT COUNT(*) FROM whatsapp_conversations WHERE status = $1',
        [status]
      );

      res.json({
        success: true,
        data: {
          conversations: result.rows,
          pagination: {
            total: parseInt(countResult.rows[0].count),
            limit: parseInt(limit),
            offset: parseInt(offset),
            has_more: parseInt(offset) + parseInt(limit) < parseInt(countResult.rows[0].count)
          }
        }
      });

    } catch (error) {
      console.error('Error fetching conversations:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
);

// Obtener mensajes de una conversación
router.get('/conversations/:conversationId/messages',
  param('conversationId').isUUID(),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('before').optional().isISO8601(),
  validate,
  async (req, res) => {
    try {
      const { conversationId } = req.params;
      const { limit = 50, before } = req.query;

      let query = `
        SELECT * FROM whatsapp_messages
        WHERE conversation_id = $1
      `;
      
      const params = [conversationId];

      if (before) {
        query += ` AND timestamp < $${params.length + 1}`;
        params.push(before);
      }

      query += ` ORDER BY timestamp DESC LIMIT $${params.length + 1}`;
      params.push(limit);

      const result = await db.query(query, params);

      res.json({
        success: true,
        data: {
          messages: result.rows.reverse(), // Orden cronológico
          conversation_id: conversationId,
          count: result.rows.length
        }
      });

    } catch (error) {
      console.error('Error fetching messages:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
);

// Enviar mensaje de texto
router.post('/send/text',
  body('to').isString().notEmpty(),
  body('text').isString().notEmpty(),
  body('preview_url').optional().isBoolean(),
  validate,
  async (req, res) => {
    try {
      const { to, text, preview_url = false } = req.body;

      // Obtener o crear conversación
      const conversationResult = await db.query(
        `INSERT INTO whatsapp_conversations (phone_number, last_message_time, status)
         VALUES ($1, NOW(), 'active')
         ON CONFLICT (phone_number) 
         DO UPDATE SET last_message_time = NOW(), updated_at = NOW()
         RETURNING *`,
        [to]
      );

      const conversation = conversationResult.rows[0];

      // Agregar a cola
      const job = await queueManager.addJob('whatsapp-messages', 'send-message', {
        to,
        conversationId: conversation.id,
        message: {
          type: 'text',
          text: {
            preview_url,
            body: text
          }
        }
      });

      res.json({
        success: true,
        data: {
          job_id: job.id,
          conversation_id: conversation.id,
          status: 'queued'
        }
      });

    } catch (error) {
      console.error('Error sending text message:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
);

// Enviar template
router.post('/send/template',
  body('to').isString().notEmpty(),
  body('template_name').isString().notEmpty(),
  body('language_code').optional().isString(),
  body('components').optional().isArray(),
  validate,
  async (req, res) => {
    try {
      const { to, template_name, language_code = 'es', components = [] } = req.body;

      // Obtener o crear conversación
      const conversationResult = await db.query(
        `INSERT INTO whatsapp_conversations (phone_number, last_message_time, status)
         VALUES ($1, NOW(), 'active')
         ON CONFLICT (phone_number) 
         DO UPDATE SET last_message_time = NOW(), updated_at = NOW()
         RETURNING *`,
        [to]
      );

      const conversation = conversationResult.rows[0];

      // Agregar a cola
      const job = await queueManager.addJob('whatsapp-messages', 'send-template', {
        to,
        conversationId: conversation.id,
        templateName: template_name,
        languageCode: language_code,
        components
      });

      res.json({
        success: true,
        data: {
          job_id: job.id,
          conversation_id: conversation.id,
          template_name,
          status: 'queued'
        }
      });

    } catch (error) {
      console.error('Error sending template:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
);

// Enviar imagen
router.post('/send/image',
  body('to').isString().notEmpty(),
  body('image_url').isURL(),
  body('caption').optional().isString(),
  validate,
  async (req, res) => {
    try {
      const { to, image_url, caption } = req.body;

      const conversationResult = await db.query(
        `INSERT INTO whatsapp_conversations (phone_number, last_message_time, status)
         VALUES ($1, NOW(), 'active')
         ON CONFLICT (phone_number) 
         DO UPDATE SET last_message_time = NOW(), updated_at = NOW()
         RETURNING *`,
        [to]
      );

      const conversation = conversationResult.rows[0];

      const job = await queueManager.addJob('whatsapp-messages', 'send-message', {
        to,
        conversationId: conversation.id,
        message: {
          type: 'image',
          image: {
            link: image_url,
            ...(caption && { caption })
          }
        }
      });

      res.json({
        success: true,
        data: {
          job_id: job.id,
          conversation_id: conversation.id,
          status: 'queued'
        }
      });

    } catch (error) {
      console.error('Error sending image:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
);

// Actualizar estado de conversación
router.patch('/conversations/:conversationId',
  param('conversationId').isUUID(),
  body('status').optional().isIn(['active', 'archived', 'blocked']),
  body('metadata').optional().isObject(),
  validate,
  async (req, res) => {
    try {
      const { conversationId } = req.params;
      const { status, metadata } = req.body;

      const updates = [];
      const values = [];
      let paramCount = 1;

      if (status) {
        updates.push(`status = $${paramCount++}`);
        values.push(status);
      }

      if (metadata) {
        updates.push(`metadata = COALESCE(metadata, '{}'::jsonb) || $${paramCount++}::jsonb`);
        values.push(JSON.stringify(metadata));
      }

      if (updates.length === 0) {
        return res.status(400).json({
          success: false,
          error: 'No updates provided'
        });
      }

      values.push(conversationId);

      const query = `
        UPDATE whatsapp_conversations
        SET ${updates.join(', ')}, updated_at = NOW()
        WHERE id = $${paramCount}
        RETURNING *
      `;

      const result = await db.query(query, values);

      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: 'Conversation not found'
        });
      }

      res.json({
        success: true,
        data: result.rows[0]
      });

    } catch (error) {
      console.error('Error updating conversation:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
);

// Estadísticas de WhatsApp
router.get('/stats', async (req, res) => {
  try {
    const stats = await db.query(`
      SELECT 
        (SELECT COUNT(*) FROM whatsapp_conversations WHERE status = 'active') as active_conversations,
        (SELECT COUNT(*) FROM whatsapp_messages WHERE direction = 'inbound' AND DATE(timestamp) = CURRENT_DATE) as messages_today_inbound,
        (SELECT COUNT(*) FROM whatsapp_messages WHERE direction = 'outbound' AND DATE(timestamp) = CURRENT_DATE) as messages_today_outbound,
        (SELECT COUNT(*) FROM whatsapp_messages WHERE direction = 'outbound' AND status = 'failed' AND DATE(timestamp) = CURRENT_DATE) as failed_messages_today
    `);

    res.json({
      success: true,
      data: stats.rows[0]
    });

  } catch (error) {
    console.error('Error fetching stats:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

module.exports = router;