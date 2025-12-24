const axios = require('axios');
const db = require('../../../shared/database/postgres');
const cache = require('../../../shared/cache/redis');
const config = require('../../../shared/config');
const queueManager = require('../../../shared/queue');

class LeadProcessor {
  
  // Procesar nuevo lead
  static async processNewLead(job) {
    const { leadId, formId, pageId, adId } = job.data;

    try {
      console.log('Processing new lead', { leadId, formId });

      // 1. Verificar si ya existe en DB
      const existing = await db.query(
        'SELECT id FROM leads WHERE id = $1',
        [leadId]
      );

      if (existing.rows.length > 0) {
        console.log('Lead already processed', { leadId });
        return { success: true, duplicate: true };
      }

      // 2. Obtener datos completos del lead desde Meta API
      const leadData = await this.fetchLeadFromMeta(leadId);

      if (!leadData) {
        throw new Error('Failed to fetch lead data from Meta');
      }

      // 3. Guardar en base de datos
      const savedLead = await this.saveLead(leadData, formId, pageId, adId);

      // 4. Publicar evento para notificaciones en tiempo real
      await cache.publish('leads:new', {
        leadId: savedLead.id,
        formId: savedLead.form_id,
        fields: savedLead.field_data,
        createdTime: savedLead.created_time
      });

      // 5. Procesar acciones automáticas
      await this.processAutomations(savedLead);

      // 6. Notificar por WhatsApp si está configurado
      await this.notifyNewLead(savedLead);

      console.log('Lead processed successfully', { leadId });

      return {
        success: true,
        leadId: savedLead.id,
        duplicate: false
      };

    } catch (error) {
      console.error('Error processing lead:', error);
      throw error;
    }
  }

  // Obtener datos del lead desde Meta API
  static async fetchLeadFromMeta(leadId) {
    try {
      const url = `https://graph.facebook.com/${config.meta.apiVersion}/${leadId}`;
      
      const response = await axios.get(url, {
        params: {
          access_token: config.meta.accessToken,
          fields: 'id,created_time,ad_id,form_id,field_data,campaign_name,adset_name,ad_name'
        },
        timeout: 30000
      });

      return response.data;

    } catch (error) {
      console.error('Error fetching lead from Meta:', error.response?.data || error.message);
      return null;
    }
  }

  // Guardar lead en base de datos
  static async saveLead(leadData, formId, pageId, adId) {
    const query = `
      INSERT INTO leads (
        id,
        form_id,
        page_id,
        ad_id,
        campaign_name,
        adset_name,
        ad_name,
        created_time,
        field_data,
        raw_data
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      ON CONFLICT (id) DO UPDATE SET
        updated_at = NOW()
      RETURNING *
    `;

    // Formatear field_data
    const fieldData = leadData.field_data?.reduce((acc, field) => {
      acc[field.name] = field.values[0];
      return acc;
    }, {}) || {};

    const values = [
      leadData.id,
      formId || leadData.form_id,
      pageId,
      adId || leadData.ad_id,
      leadData.campaign_name,
      leadData.adset_name,
      leadData.ad_name,
      new Date(leadData.created_time),
      fieldData,
      leadData
    ];

    const result = await db.query(query, values);
    return result.rows[0];
  }

  // Procesar automaciones
  static async processAutomations(lead) {
    try {
      // 1. Auto-asignación a equipo de ventas
      const assignedTo = await this.autoAssignLead(lead);
      
      if (assignedTo) {
        await db.query(
          `UPDATE leads SET 
           metadata = COALESCE(metadata, '{}'::jsonb) || $1,
           updated_at = NOW()
           WHERE id = $2`,
          [JSON.stringify({ assigned_to: assignedTo }), lead.id]
        );
      }

      // 2. Puntuación de lead (lead scoring)
      const score = await this.calculateLeadScore(lead);
      
      await db.query(
        `UPDATE leads SET 
         metadata = COALESCE(metadata, '{}'::jsonb) || $1,
         updated_at = NOW()
         WHERE id = $2`,
        [JSON.stringify({ score }), lead.id]
      );

      // 3. Enviar a CRM externo si está configurado
      if (process.env.CRM_SYNC_ENABLED === 'true') {
        await queueManager.addJob('crm-sync', 'sync-lead', {
          leadId: lead.id,
          leadData: lead
        });
      }

      console.log('Automations processed', { leadId: lead.id, assignedTo, score });

    } catch (error) {
      console.error('Error processing automations:', error);
    }
  }

  // Auto-asignación de lead
  static async autoAssignLead(lead) {
    // Lógica de asignación (round-robin, por campaña, etc.)
    // Implementar según reglas de negocio
    
    // Ejemplo: asignar por campaña
    const campaignRules = {
      'Inmobiliaria': 'team_inmobiliaria',
      'Automotriz': 'team_automotriz',
      'default': 'team_general'
    };

    for (const [keyword, team] of Object.entries(campaignRules)) {
      if (lead.campaign_name?.includes(keyword)) {
        return team;
      }
    }

    return campaignRules.default;
  }

  // Calcular puntuación del lead
  static calculateLeadScore(lead) {
    let score = 50; // Base score

    // Scoring basado en campos completados
    const fields = lead.field_data;
    const completedFields = Object.keys(fields).length;
    
    score += completedFields * 5;

    // Scoring por campo de email
    if (fields.email && this.isValidEmail(fields.email)) {
      score += 10;
    }

    // Scoring por teléfono
    if (fields.phone_number || fields.phone) {
      score += 10;
    }

    // Scoring por nombre completo
    if (fields.full_name || (fields.first_name && fields.last_name)) {
      score += 5;
    }

    // Cap score at 100
    return Math.min(score, 100);
  }

  // Validar email
  static isValidEmail(email) {
    const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return regex.test(email);
  }

  // Notificar nuevo lead por WhatsApp
  static async notifyNewLead(lead) {
    try {
      if (!process.env.LEAD_NOTIFICATIONS_PHONE) {
        return;
      }

      const phone = process.env.LEAD_NOTIFICATIONS_PHONE;
      const fields = lead.field_data;

      // Formatear mensaje
      let message = '🎯 *Nuevo Lead Recibido*\n\n';
      message += `📅 *Fecha:* ${new Date(lead.created_time).toLocaleString('es-ES')}\n`;
      message += `📋 *Formulario:* ${lead.form_name || lead.form_id}\n`;
      message += `📢 *Campaña:* ${lead.campaign_name || 'N/A'}\n\n`;
      message += '*Datos del contacto:*\n';

      for (const [key, value] of Object.entries(fields)) {
        message += `• *${this.formatFieldName(key)}:* ${value}\n`;
      }

      // Enviar mensaje
      await queueManager.addJob('whatsapp-messages', 'send-message', {
        to: phone,
        message: {
          type: 'text',
          text: { body: message }
        }
      });

      console.log('Lead notification sent', { leadId: lead.id, to: phone });

    } catch (error) {
      console.error('Error notifying new lead:', error);
    }
  }

  // Formatear nombre de campo
  static formatFieldName(fieldName) {
    const fieldMap = {
      full_name: 'Nombre Completo',
      email: 'Email',
      phone_number: 'Teléfono',
      first_name: 'Nombre',
      last_name: 'Apellido',
      company_name: 'Empresa',
      job_title: 'Cargo',
      city: 'Ciudad',
      state: 'Estado/Provincia',
      country: 'País'
    };

    return fieldMap[fieldName] || fieldName.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  }

  // Sincronizar leads históricos
  static async syncHistoricalLeads(job) {
    const { formId, limit = 100 } = job.data;

    try {
      console.log('Syncing historical leads', { formId, limit });

      const url = `https://graph.facebook.com/${config.meta.apiVersion}/${formId}/leads`;
      
      const response = await axios.get(url, {
        params: {
          access_token: config.meta.accessToken,
          limit: Math.min(limit, 100),
          fields: 'id,created_time,ad_id,form_id,field_data'
        },
        timeout: 60000
      });

      const leads = response.data.data || [];
      let synced = 0;
      let skipped = 0;

      for (const leadData of leads) {
        // Verificar si ya existe
        const existing = await db.query(
          'SELECT id FROM leads WHERE id = $1',
          [leadData.id]
        );

        if (existing.rows.length > 0) {
          skipped++;
          continue;
        }

        // Guardar lead
        await this.saveLead(leadData, formId, null, null);
        synced++;
      }

      console.log('Historical sync completed', { formId, synced, skipped, total: leads.length });

      return {
        success: true,
        formId,
        synced,
        skipped,
        total: leads.length
      };

    } catch (error) {
      console.error('Error syncing historical leads:', error);
      throw error;
    }
  }
}

module.exports = LeadProcessor;