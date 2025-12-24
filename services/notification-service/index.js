const queueManager = require('../../shared/queue');
const WhatsAppNotifier = require('./notifiers/whatsapp-notifier');
const EmailNotifier = require('./notifiers/email-notifier');
const db = require('../../shared/database/postgres');

console.log('🔔 Starting Notification Service...');

// Crear queue
const notificationQueue = queueManager.createQueue('notifications');

// Procesar notificaciones de WhatsApp
notificationQueue.process('whatsapp-notification', 10, async (job) => {
  const startTime = Date.now();
  
  try {
    console.log('Processing WhatsApp notification', { jobId: job.id, data: job.data });
    
    const result = await WhatsAppNotifier.send(job.data);
    
    await logNotification(job.id, 'whatsapp', 'completed', Date.now() - startTime, result);
    return result;
    
  } catch (error) {
    console.error('Error processing WhatsApp notification:', error);
    await logNotification(job.id, 'whatsapp', 'failed', Date.now() - startTime, null, error.message);
    throw error;
  }
});

// Procesar notificaciones de Email
notificationQueue.process('email-notification', 10, async (job) => {
  const startTime = Date.now();
  
  try {
    console.log('Processing email notification', { jobId: job.id, data: job.data });
    
    const result = await EmailNotifier.send(job.data);
    
    await logNotification(job.id, 'email', 'completed', Date.now() - startTime, result);
    return result;
    
  } catch (error) {
    console.error('Error processing email notification:', error);
    await logNotification(job.id, 'email', 'failed', Date.now() - startTime, null, error.message);
    throw error;
  }
});

// Notificación de nuevo lead
notificationQueue.process('notify-new-lead', 5, async (job) => {
  const startTime = Date.now();
  
  try {
    const { lead, channels = ['whatsapp'] } = job.data;
    
    console.log('Processing new lead notification', { 
      leadId: lead.id, 
      channels 
    });
    
    const results = [];
    
    // Enviar por WhatsApp
    if (channels.includes('whatsapp')) {
      const whatsappResult = await WhatsAppNotifier.sendLeadNotification(lead);
      results.push({ channel: 'whatsapp', ...whatsappResult });
    }
    
    // Enviar por Email
    if (channels.includes('email')) {
      const emailResult = await EmailNotifier.sendLeadNotification(lead);
      results.push({ channel: 'email', ...emailResult });
    }
    
    await logNotification(job.id, 'new-lead', 'completed', Date.now() - startTime, { results });
    
    return { success: true, results };
    
  } catch (error) {
    console.error('Error processing new lead notification:', error);
    await logNotification(job.id, 'new-lead', 'failed', Date.now() - startTime, null, error.message);
    throw error;
  }
});

// Logging de notificaciones
async function logNotification(jobId, type, status, duration, metadata, error) {
  try {
    await db.query(
      `INSERT INTO jobs_log (job_id, job_name, status, duration_ms, metadata, error, finished_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
      [jobId, `notification-${type}`, status, duration, metadata ? JSON.stringify(metadata) : null, error]
    );
  } catch (err) {
    console.error('Error logging notification:', err);
  }
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, closing notification service...');
  
  await notificationQueue.close();
  await db.end();
  
  console.log('Notification service closed gracefully');
  process.exit(0);
});

console.log('✅ Notification Service started');
console.log('📱 WhatsApp notifications: active');
console.log('📧 Email notifications: active');