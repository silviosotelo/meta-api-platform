const express = require('express');
const router = express.Router();
const db = require('../../../shared/database/postgres');
const { query, validationResult } = require('express-validator');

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

// Dashboard general
router.get('/dashboard', async (req, res) => {
  try {
    const [leadsStats, whatsappStats, formsStats] = await Promise.all([
      // Leads stats
      db.query(`
        SELECT 
          COUNT(*) as total,
          COUNT(*) FILTER (WHERE DATE(created_time) = CURRENT_DATE) as today,
          COUNT(*) FILTER (WHERE DATE(created_time) >= CURRENT_DATE - INTERVAL '7 days') as week,
          COUNT(*) FILTER (WHERE processed = false) as pending
        FROM leads
      `),
      
      // WhatsApp stats
      db.query(`
        SELECT 
          COUNT(*) FILTER (WHERE status = 'active') as active_conversations,
          COUNT(*) FILTER (WHERE direction = 'inbound' AND DATE(timestamp) = CURRENT_DATE) as inbound_today,
          COUNT(*) FILTER (WHERE direction = 'outbound' AND DATE(timestamp) = CURRENT_DATE) as outbound_today
        FROM whatsapp_conversations c
        LEFT JOIN whatsapp_messages m ON c.id = m.conversation_id
      `),
      
      // Forms stats
      db.query(`
        SELECT COUNT(*) as total_forms
        FROM meta_forms
        WHERE status = 'ACTIVE'
      `)
    ]);

    res.json({
      success: true,
      data: {
        leads: leadsStats.rows[0],
        whatsapp: whatsappStats.rows[0],
        forms: formsStats.rows[0],
        generated_at: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error('Error fetching dashboard:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

// Leads por día (últimos 30 días)
router.get('/leads/timeline',
  query('days').optional().isInt({ min: 1, max: 90 }),
  validate,
  async (req, res) => {
    try {
      const { days = 30 } = req.query;

      const result = await db.query(`
        SELECT 
          DATE(created_time) as date,
          COUNT(*) as count,
          COUNT(*) FILTER (WHERE processed = true) as processed_count
        FROM leads
        WHERE created_time >= CURRENT_DATE - INTERVAL '${days} days'
        GROUP BY DATE(created_time)
        ORDER BY date DESC
      `);

      res.json({
        success: true,
        data: {
          timeline: result.rows,
          period_days: parseInt(days)
        }
      });

    } catch (error) {
      console.error('Error fetching timeline:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
);

// Performance de campañas
router.get('/campaigns/performance', async (req, res) => {
  try {
    const result = await db.query(`
      SELECT 
        campaign_name,
        COUNT(*) as lead_count,
        COUNT(DISTINCT form_id) as forms_count,
        MIN(created_time) as first_lead,
        MAX(created_time) as last_lead,
        COUNT(*) FILTER (WHERE processed = true) as processed_count,
        AVG((metadata->>'score')::int) FILTER (WHERE metadata->>'score' IS NOT NULL) as avg_score
      FROM leads
      WHERE campaign_name IS NOT NULL
      GROUP BY campaign_name
      ORDER BY lead_count DESC
      LIMIT 20
    `);

    res.json({
      success: true,
      data: result.rows
    });

  } catch (error) {
    console.error('Error fetching campaign performance:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

// Conversaciones más activas
router.get('/whatsapp/top-conversations', 
  query('limit').optional().isInt({ min: 1, max: 50 }),
  validate,
  async (req, res) => {
    try {
      const { limit = 10 } = req.query;

      const result = await db.query(`
        SELECT 
          c.id,
          c.phone_number,
          c.contact_name,
          COUNT(m.id) as message_count,
          MAX(m.timestamp) as last_message_time,
          COUNT(*) FILTER (WHERE m.direction = 'inbound') as inbound_count,
          COUNT(*) FILTER (WHERE m.direction = 'outbound') as outbound_count
        FROM whatsapp_conversations c
        JOIN whatsapp_messages m ON c.id = m.conversation_id
        WHERE c.status = 'active'
        GROUP BY c.id, c.phone_number, c.contact_name
        ORDER BY message_count DESC
        LIMIT $1
      `, [limit]);

      res.json({
        success: true,
        data: result.rows
      });

    } catch (error) {
      console.error('Error fetching top conversations:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
);

// Jobs statistics
router.get('/jobs/stats', async (req, res) => {
  try {
    const result = await db.query(`
      SELECT 
        job_name,
        COUNT(*) as total_executions,
        COUNT(*) FILTER (WHERE status = 'completed') as completed,
        COUNT(*) FILTER (WHERE status = 'failed') as failed,
        AVG(duration_ms) as avg_duration_ms,
        MAX(created_at) as last_execution
      FROM jobs_log
      WHERE created_at >= CURRENT_DATE - INTERVAL '7 days'
      GROUP BY job_name
      ORDER BY total_executions DESC
    `);

    res.json({
      success: true,
      data: result.rows
    });

  } catch (error) {
    console.error('Error fetching job stats:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

module.exports = router;