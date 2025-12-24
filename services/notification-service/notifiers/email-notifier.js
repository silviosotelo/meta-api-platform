const nodemailer = require('nodemailer');
const config = require('../../../shared/config');

class EmailNotifier {
  
  constructor() {
    this.transporter = null;
    this.initializeTransporter();
  }

  // Inicializar transporter
  initializeTransporter() {
    const emailConfig = {
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD
      }
    };

    if (!emailConfig.host || !emailConfig.auth.user) {
      console.warn('Email notifications not configured');
      return;
    }

    this.transporter = nodemailer.createTransport(emailConfig);

    // Verificar configuración
    this.transporter.verify((error, success) => {
      if (error) {
        console.error('Email transporter verification failed:', error);
      } else {
        console.log('✅ Email transporter ready');
      }
    });
  }

  // Enviar email genérico
  static async send({ to, subject, html, text }) {
    const instance = new EmailNotifier();
    
    if (!instance.transporter) {
      return {
        success: false,
        error: 'Email transporter not configured'
      };
    }

    try {
      const mailOptions = {
        from: `${process.env.SMTP_FROM_NAME || 'Meta Leads'} <${process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER}>`,
        to: to,
        subject: subject,
        text: text,
        html: html
      };

      console.log('Sending email', { to, subject });

      const info = await instance.transporter.sendMail(mailOptions);

      console.log('Email sent', { messageId: info.messageId, to });

      return {
        success: true,
        messageId: info.messageId,
        to,
        response: info.response
      };

    } catch (error) {
      console.error('Error sending email:', error);

      return {
        success: false,
        error: error.message,
        to
      };
    }
  }

  // Notificación de nuevo lead
  static async sendLeadNotification(lead) {
    try {
      const recipients = process.env.LEAD_NOTIFICATIONS_EMAIL;
      
      if (!recipients) {
        console.warn('LEAD_NOTIFICATIONS_EMAIL not configured');
        return { success: false, error: 'Email not configured' };
      }

      const fields = lead.field_data || {};
      
      // Generar HTML
      const html = this.generateLeadEmailHTML(lead, fields);
      
      // Generar texto plano
      const text = this.generateLeadEmailText(lead, fields);

      const subject = `Nuevo Lead: ${fields.full_name || fields.email || lead.id}`;

      return await this.send({
        to: recipients,
        subject: subject,
        html: html,
        text: text
      });

    } catch (error) {
      console.error('Error sending lead email notification:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  // Generar HTML del email
  static generateLeadEmailHTML(lead, fields) {
    const createdDate = new Date(lead.created_time).toLocaleString('es-PY', { 
      timeZone: 'America/Asuncion',
      dateStyle: 'full',
      timeStyle: 'short'
    });

    let fieldsHTML = '';
    for (const [key, value] of Object.entries(fields)) {
      fieldsHTML += `
        <tr>
          <td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold; width: 150px;">
            ${this.formatFieldName(key)}
          </td>
          <td style="padding: 8px; border-bottom: 1px solid #eee;">
            ${value}
          </td>
        </tr>
      `;
    }

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
          <h1 style="color: white; margin: 0; font-size: 28px;">🎯 Nuevo Lead Recibido</h1>
        </div>
        
        <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
          
          <div style="background: white; padding: 20px; border-radius: 8px; margin-bottom: 20px;">
            <h2 style="color: #667eea; margin-top: 0; border-bottom: 2px solid #667eea; padding-bottom: 10px;">
              Información del Lead
            </h2>
            
            <p style="margin: 10px 0;">
              <strong>📅 Fecha:</strong> ${createdDate}
            </p>
            <p style="margin: 10px 0;">
              <strong>📋 Formulario:</strong> ${lead.form_name || 'N/A'}
            </p>
            <p style="margin: 10px 0;">
              <strong>📢 Campaña:</strong> ${lead.campaign_name || 'N/A'}
            </p>
            ${lead.ad_name ? `
            <p style="margin: 10px 0;">
              <strong>📺 Anuncio:</strong> ${lead.ad_name}
            </p>
            ` : ''}
            ${lead.metadata?.score ? `
            <p style="margin: 10px 0;">
              <strong>⭐ Puntuación:</strong> ${lead.metadata.score}/100
            </p>
            ` : ''}
          </div>

          <div style="background: white; padding: 20px; border-radius: 8px; margin-bottom: 20px;">
            <h2 style="color: #667eea; margin-top: 0; border-bottom: 2px solid #667eea; padding-bottom: 10px;">
              Datos del Contacto
            </h2>
            
            <table style="width: 100%; border-collapse: collapse;">
              ${fieldsHTML}
            </table>
          </div>

          <div style="background: white; padding: 15px; border-radius: 8px; border-left: 4px solid #667eea;">
            <p style="margin: 0; font-size: 12px; color: #666;">
              <strong>ID Lead:</strong> ${lead.id}
            </p>
          </div>

        </div>

        <div style="text-align: center; padding: 20px; color: #999; font-size: 12px;">
          <p>Este es un email automático generado por Meta Leads Platform</p>
        </div>
      </body>
      </html>
    `;
  }

  // Generar texto plano del email
  static generateLeadEmailText(lead, fields) {
    const createdDate = new Date(lead.created_time).toLocaleString('es-PY', { 
      timeZone: 'America/Asuncion'
    });

    let text = '🎯 NUEVO LEAD RECIBIDO\n\n';
    text += '═══════════════════════════════════\n\n';
    text += 'INFORMACIÓN DEL LEAD\n';
    text += `Fecha: ${createdDate}\n`;
    text += `Formulario: ${lead.form_name || 'N/A'}\n`;
    text += `Campaña: ${lead.campaign_name || 'N/A'}\n`;
    
    if (lead.ad_name) {
      text += `Anuncio: ${lead.ad_name}\n`;
    }
    
    if (lead.metadata?.score) {
      text += `Puntuación: ${lead.metadata.score}/100\n`;
    }

    text += '\nDATOS DEL CONTACTO\n';
    text += '───────────────────────────────────\n';
    
    for (const [key, value] of Object.entries(fields)) {
      text += `${this.formatFieldName(key)}: ${value}\n`;
    }

    text += '\n═══════════════════════════════════\n';
    text += `ID Lead: ${lead.id}\n`;

    return text;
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

module.exports = EmailNotifier;