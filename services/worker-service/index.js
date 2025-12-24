const queueManager = require('../../shared/queue');
const WhatsAppProcessor = require('./processors/whatsapp-processor');
const LeadProcessor = require('./processors/lead-processor');
const db = require('../../shared/database/postgres');

console.log('🔧 Starting Worker Service...');

// Crear queues
const whatsappQueue = queueManager.createQueue('whatsapp-messages');
const leadQueue = queueManager.createQueue('meta-leads');
const crmQueue = queueManager.createQueue('crm-sync');

// Procesar mensajes de WhatsApp
whatsappQueue.process('process-inbound-message', 5, async (job) => {
  const startTime = Date.now();
  
  try {
    const result = await WhatsAppProcessor.processInboundMessage(job);
    
    await logJob(job.id, 'process-inbound-message', 'completed', Date.now() - startTime, result);
    return result;
    
  } catch (error) {
    await logJob(job.id, 'process-inbound-message', 'failed', Date.now() - startTime, null, error.message);
    throw error;
  }
});

whatsappQueue.process('send-message', 10, async (job) => {
  const startTime = Date.now();
  
  try {
    const result = await WhatsAppProcessor.sendMessage(job);
    
    await logJob(job.id, 'send-message', 'completed', Date.now() - startTime, result);
    return result;
    
  } catch (error) {
    await logJob(job.id, 'send-message', 'failed', Date.now() - startTime, null, error.message);
    throw error;
  }
});

whatsappQueue.process('send-template', 10, async (job) => {
  const startTime = Date.now();
  
  try {
    const result = await WhatsAppProcessor.sendTemplate(job);
    
    await logJob(job.id, 'send-template', 'completed', Date.now() - startTime, result);
    return result;
    
  } catch (error) {
    await logJob(job.id, 'send-template', 'failed', Date.now() - startTime, null, error.message);
    throw error;
  }
});

// Procesar leads
leadQueue.process('process-new-lead', 5, async (job) => {
  const startTime = Date.now();
  
  try {
    const result = await LeadProcessor.processNewLead(job);
    
    await logJob(job.id, 'process-new-lead', 'completed', Date.now() - startTime, result);
    return result;
    
  } catch (error) {
    await logJob(job.id, 'process-new-lead', 'failed', Date.now() - startTime, null, error.message);
    throw error;
  }
});

leadQueue.process('sync-historical-leads', 1, async (job) => {
  const startTime = Date.now();
  
  try {
    const result = await LeadProcessor.syncHistoricalLeads(job);
    
    await logJob(job.id, 'sync-historical-leads', 'completed', Date.now() - startTime, result);
    return result;
    
  } catch (error) {
    await logJob(job.id, 'sync-historical-leads', 'failed', Date.now() - startTime, null, error.message);
    throw error;
  }
});

// Logging de jobs en DB
async function logJob(jobId, jobName, status, duration, metadata, error) {
  try {
    await db.query(
      `INSERT INTO jobs_log (job_id, job_name, status, duration_ms, metadata, error, finished_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
      [jobId, jobName, status, duration, metadata ? JSON.stringify(metadata) : null, error]
    );
  } catch (err) {
    console.error('Error logging job:', err);
  }
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, closing workers...');
  
  await whatsappQueue.close();
  await leadQueue.close();
  await crmQueue.close();
  
  await db.end();
  
  console.log('Workers closed gracefully');
  process.exit(0);
});

console.log('✅ Worker Service started');
console.log('📱 WhatsApp queue: active');
console.log('🎯 Leads queue: active');
console.log('🔄 CRM sync queue: active');