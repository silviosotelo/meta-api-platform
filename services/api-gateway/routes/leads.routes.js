const express = require('express');
const router = express.Router();
const db = require('../../../shared/database/postgres');
const cache = require('../../../shared/cache/redis');
const queueManager = require('../../../shared/queue');
const { param, query, body, validationResult } = require('express-validator');
const axios = require('axios');
const config = require('../../../shared/config');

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

// Obtener leads con filtros
router.get('/',
  query('form_id').optional().isString(),
  query('processed').optional().isBoolean(),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('offset').optional().isInt({ min: 0 }),
  query('date_from').optional().isISO8601(),
  query('date_to').optional().isISO8601(),
  query('search').optional().isString(),
  validate,
  async (req, res) => {
    try {
      const { 
        form_id, 
        processed, 
        limit = 20, 
        offset = 0,
        date_from,
        date_to,
        search
      } = req.query;

      let queryStr = 'SELECT * FROM leads WHERE 1=1';
      const params = [];
      let paramCount = 1;

      if (form_id) {
        queryStr += ` AND form_id = $${paramCount++}`;
        params.push(form_id);
      }

      if (processed !== undefined) {
        queryStr += ` AND processed = $${paramCount++}`;
        params.push(processed === 'true');
      }

      if (date_from) {
        queryStr += ` AND created_time >= $${paramCount++}`;
        params.push(date_from);
      }

      if (date_to) {
        queryStr += ` AND created_time <= $${paramCount++}`;
        params.push(date_to);
      }

      if (search) {
        queryStr += ` AND (
          field_data::text ILIKE $${paramCount} OR
          campaign_name ILIKE $${paramCount} OR
          form_name ILIKE $${paramCount}
        )`;
        params.push(`%${search}%`);
        paramCount++;
      }

      // Count total
      const countQuery = queryStr.replace('SELECT *', 'SELECT COUNT(*)');
      const countResult = await db.query(countQuery, params);

      queryStr += ` ORDER BY created_time DESC LIMIT $${paramCount++} OFFSET $${paramCount}`;
      params.push(limit, offset);

      const result = await db.query(queryStr, params);

      res.json({
        success: true,
        data: {
          leads: result.rows,
          pagination: {
            total: parseInt(countResult.rows[0].count),
            limit: parseInt(limit),
            offset: parseInt(offset),
            has_more: parseInt(offset) + parseInt(limit) < parseInt(countResult.rows[0].count)
          }
        }
      });

    } catch (error) {
      console.error('Error fetching leads:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
);

// Obtener lead individual
router.get('/:leadId',
  param('leadId').isString().notEmpty(),
  validate,
  async (req, res) => {
    try {
      const { leadId } = req.params;

      // Verificar cache
      const cacheKey = `lead:${leadId}`;
      const cached = await cache.get(cacheKey);
      
      if (cached) {
        return res.json({
          success: true,
          data: cached,
          from_cache: true
        });
      }

      // Buscar en DB
      const result = await db.query('SELECT * FROM leads WHERE id = $1', [leadId]);

      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: 'Lead not found'
        });
      }

      const lead = result.rows[0];

      // Guardar en cache
      await cache.set(cacheKey, lead, 300);

      res.json({
        success: true,
        data: lead,
        from_cache: false
      });

    } catch (error) {
      console.error('Error fetching lead:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
);

// Actualizar lead
router.patch('/:leadId',
  param('leadId').isString().notEmpty(),
  body('processed').optional().isBoolean(),
  body('metadata').optional().isObject(),
  validate,
  async (req, res) => {
    try {
      const { leadId } = req.params;
      const { processed, metadata } = req.body;

      const updates = [];
      const values = [];
      let paramCount = 1;

      if (processed !== undefined) {
        updates.push(`processed = $${paramCount++}`);
        values.push(processed);
        
        if (processed) {
          updates.push(`processed_at = NOW()`);
        }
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

      values.push(leadId);

      const query = `
        UPDATE leads
        SET ${updates.join(', ')}, updated_at = NOW()
        WHERE id = $${paramCount}
        RETURNING *
      `;

      const result = await db.query(query, values);

      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: 'Lead not found'
        });
      }

      // Invalidar cache
      await cache.del(`lead:${leadId}`);

      res.json({
        success: true,
        data: result.rows[0]
      });

    } catch (error) {
      console.error('Error updating lead:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
);

// Sincronizar leads históricos
router.post('/sync/:formId',
  param('formId').isString().notEmpty(),
  body('limit').optional().isInt({ min: 1, max: 500 }),
  validate,
  async (req, res) => {
    try {
      const { formId } = req.params;
      const { limit = 100 } = req.body;

      // Agregar a cola
      const job = await queueManager.addJob('meta-leads', 'sync-historical-leads', {
        formId,
        limit
      });

      res.json({
        success: true,
        data: {
          job_id: job.id,
          form_id: formId,
          status: 'queued',
          message: 'Sincronización iniciada, verifica el estado del job'
        }
      });

    } catch (error) {
      console.error('Error syncing leads:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
);

// Estadísticas de leads
router.get('/stats/summary', async (req, res) => {
  try {
    const stats = await db.query(`
      SELECT 
        COUNT(*) as total_leads,
        COUNT(*) FILTER (WHERE DATE(created_time) = CURRENT_DATE) as today_leads,
        COUNT(*) FILTER (WHERE DATE(created_time) >= CURRENT_DATE - INTERVAL '7 days') as week_leads,
        COUNT(*) FILTER (WHERE DATE(created_time) >= CURRENT_DATE - INTERVAL '30 days') as month_leads,
        COUNT(*) FILTER (WHERE processed = true) as processed_leads,
        COUNT(*) FILTER (WHERE processed = false) as pending_leads,
        COUNT(DISTINCT form_id) as active_forms
      FROM leads
    `);

    res.json({
      success: true,
      data: stats.rows[0]
    });

  } catch (error) {
    console.error('Error fetching lead stats:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

// Leads por formulario
router.get('/stats/by-form', async (req, res) => {
  try {
    const stats = await db.query(`
      SELECT 
        form_id,
        form_name,
        COUNT(*) as lead_count,
        COUNT(*) FILTER (WHERE DATE(created_time) = CURRENT_DATE) as today_count,
        MAX(created_time) as last_lead_time
      FROM leads
      GROUP BY form_id, form_name
      ORDER BY lead_count DESC
    `);

    res.json({
      success: true,
      data: stats.rows
    });

  } catch (error) {
    console.error('Error fetching form stats:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

module.exports = router;