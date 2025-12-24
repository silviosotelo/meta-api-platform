const express = require('express');
const router = express.Router();
const db = require('../../../shared/database/postgres');
const cache = require('../../../shared/cache/redis');
const axios = require('axios');
const config = require('../../../shared/config');
const { param, query, validationResult } = require('express-validator');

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

// Obtener formularios de una página
router.get('/page/:pageId',
  param('pageId').isString().notEmpty(),
  validate,
  async (req, res) => {
    try {
      const { pageId } = req.params;
      
      // Verificar cache
      const cacheKey = `forms:page:${pageId}`;
      const cached = await cache.get(cacheKey);
      
      if (cached) {
        return res.json({
          success: true,
          data: cached,
          from_cache: true
        });
      }

      // Obtener de Meta API
      const url = `${config.meta.baseUrl}/${pageId}/leadgen_forms`;
      
      const response = await axios.get(url, {
        params: {
          access_token: config.meta.accessToken,
          fields: 'id,name,status,leads_count,created_time,page_id',
          limit: 100
        },
        timeout: 30000
      });

      const forms = response.data.data || [];

      // Guardar/actualizar en DB
      for (const form of forms) {
        await db.query(
          `INSERT INTO meta_forms (id, page_id, name, status, leads_count, metadata)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name,
             status = EXCLUDED.status,
             leads_count = EXCLUDED.leads_count,
             updated_at = NOW()`,
          [form.id, pageId, form.name, form.status, form.leads_count, { raw: form }]
        );
      }

      const result = {
        page_id: pageId,
        forms,
        count: forms.length
      };

      // Guardar en cache (10 minutos)
      await cache.set(cacheKey, result, 600);

      res.json({
        success: true,
        data: result,
        from_cache: false
      });

    } catch (error) {
      console.error('Error fetching forms:', error);
      res.status(500).json({
        success: false,
        error: error.response?.data?.error?.message || 'Internal server error'
      });
    }
  }
);

// Obtener formulario individual
router.get('/:formId',
  param('formId').isString().notEmpty(),
  validate,
  async (req, res) => {
    try {
      const { formId } = req.params;

      // Buscar en DB primero
      const dbResult = await db.query('SELECT * FROM meta_forms WHERE id = $1', [formId]);

      if (dbResult.rows.length > 0) {
        return res.json({
          success: true,
          data: dbResult.rows[0],
          source: 'database'
        });
      }

      // Si no está en DB, obtener de Meta API
      const url = `${config.meta.baseUrl}/${formId}`;
      
      const response = await axios.get(url, {
        params: {
          access_token: config.meta.accessToken,
          fields: 'id,name,status,leads_count,created_time,page_id,questions'
        },
        timeout: 30000
      });

      const form = response.data;

      // Guardar en DB
      await db.query(
        `INSERT INTO meta_forms (id, page_id, name, status, leads_count, metadata)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           status = EXCLUDED.status,
           leads_count = EXCLUDED.leads_count,
           metadata = EXCLUDED.metadata,
           updated_at = NOW()
         RETURNING *`,
        [form.id, form.page_id, form.name, form.status, form.leads_count, { raw: form }]
      );

      res.json({
        success: true,
        data: form,
        source: 'meta_api'
      });

    } catch (error) {
      console.error('Error fetching form:', error);
      res.status(500).json({
        success: false,
        error: error.response?.data?.error?.message || 'Internal server error'
      });
    }
  }
);

// Obtener leads de un formulario (desde DB)
router.get('/:formId/leads',
  param('formId').isString().notEmpty(),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('offset').optional().isInt({ min: 0 }),
  validate,
  async (req, res) => {
    try {
      const { formId } = req.params;
      const { limit = 20, offset = 0 } = req.query;

      const result = await db.query(
        `SELECT * FROM leads 
         WHERE form_id = $1 
         ORDER BY created_time DESC 
         LIMIT $2 OFFSET $3`,
        [formId, limit, offset]
      );

      const countResult = await db.query(
        'SELECT COUNT(*) FROM leads WHERE form_id = $1',
        [formId]
      );

      res.json({
        success: true,
        data: {
          form_id: formId,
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
      console.error('Error fetching form leads:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
    }
  }
);

module.exports = router;