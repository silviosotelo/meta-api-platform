const Queue = require('bull');
const config = require('../config');

class QueueManager {
  constructor() {
    this.queues = {};
    this.config = config.queue;
  }

  createQueue(name, options = {}) {
    if (this.queues[name]) {
      console.log(`ℹ️  Queue ${name} already exists, returning existing queue`);
      return this.queues[name];
    }

    console.log(`📋 Creating queue: ${name}`);

    const queue = new Queue(name, {
      redis: this.config.redis,
      defaultJobOptions: {
        ...this.config.defaultJobOptions,
        ...options
      }
    });

    // Event listeners
    queue.on('error', (error) => {
      console.error(`❌ Queue ${name} error:`, error);
    });

    queue.on('waiting', (jobId) => {
      console.log(`⏳ Job ${jobId} is waiting in queue ${name}`);
    });

    queue.on('active', (job) => {
      console.log(`⚙️  Job ${job.id} started processing in queue ${name}`);
    });

    queue.on('completed', (job, result) => {
      console.log(`✅ Job ${job.id} completed in queue ${name}`);
    });

    queue.on('failed', (job, err) => {
      console.error(`❌ Job ${job.id} failed in queue ${name}:`, err.message);
    });

    queue.on('stalled', (job) => {
      console.warn(`⚠️  Job ${job.id} stalled in queue ${name}`);
    });

    this.queues[name] = queue;
    console.log(`✅ Queue ${name} created successfully`);
    
    return queue;
  }

  getQueue(name) {
    if (!this.queues[name]) {
      console.warn(`⚠️  Queue ${name} doesn't exist, creating it now...`);
      return this.createQueue(name);
    }
    return this.queues[name];
  }

  async addJob(queueName, jobName, data, options = {}) {
    // Auto-crear cola si no existe
    let queue = this.queues[queueName];
    
    if (!queue) {
      console.warn(`⚠️  Queue ${queueName} not found, creating it...`);
      queue = this.createQueue(queueName);
    }

    try {
      const job = await queue.add(jobName, data, options);
      console.log(`📨 Job ${job.id} (${jobName}) added to queue ${queueName}`);
      return job;
    } catch (error) {
      console.error(`❌ Error adding job to queue ${queueName}:`, error);
      throw error;
    }
  }

  async getJobCounts(queueName) {
    const queue = this.getQueue(queueName);
    if (!queue) {
      return null;
    }

    return await queue.getJobCounts();
  }

  async pauseQueue(queueName) {
    const queue = this.getQueue(queueName);
    if (queue) {
      await queue.pause();
      console.log(`⏸️  Queue ${queueName} paused`);
    }
  }

  async resumeQueue(queueName) {
    const queue = this.getQueue(queueName);
    if (queue) {
      await queue.resume();
      console.log(`▶️  Queue ${queueName} resumed`);
    }
  }

  async closeAll() {
    console.log('🔒 Closing all queues...');
    const closePromises = Object.entries(this.queues).map(([name, queue]) => {
      console.log(`  Closing queue: ${name}`);
      return queue.close();
    });
    await Promise.all(closePromises);
    console.log('✅ All queues closed');
  }

  listQueues() {
    return Object.keys(this.queues);
  }
}

module.exports = new QueueManager();