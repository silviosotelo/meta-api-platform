const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const config = require('../../shared/config');
const db = require('../../shared/database/postgres');
const cache = require('../../shared/cache/redis');

// Routes
const whatsappRoutes = require('./routes/whatsapp.routes');
const leadsRoutes = require('./routes/leads.routes');
const formsRoutes = require('./routes/forms.routes');
const analyticsRoutes = require('./routes/analytics.routes');

const app = express();
const port = config.server.port;

// Middlewares
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false
}));

app.use(cors({
  origin: process.env.CORS_ORIGIN?.split(',') || '*',
  credentials: true
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Rate limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 200,
  message: {
    success: false,
    error: 'Too many requests, please try again later'
  },
  standardHeaders: true,
  legacyHeaders: false
});

app.use(`${config.server.apiPrefix}/`, apiLimiter);

// Request logging middleware
app.use((req, res, next) => {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`${req.method} ${req.path} ${res.statusCode} ${duration}ms`);
  });
  
  next();
});

// Health check
app.get('/health', async (req, res) => {
  try {
    // Check database
    await db.query('SELECT 1');
    
    // Check Redis
    await cache.get('health_check');
    
    res.json({
      status: 'OK',
      service: 'api-gateway',
      timestamp: new Date().toISOString(),
      version: process.env.APP_VERSION || '1.0.0',
      uptime: process.uptime(),
      checks: {
        database: 'OK',
        cache: 'OK'
      }
    });
  } catch (error) {
    console.error('Health check failed:', error);
    res.status(503).json({
      status: 'ERROR',
      service: 'api-gateway',
      timestamp: new Date().toISOString(),
      error: error.message
    });
  }
});

// Readiness check (para Kubernetes)
app.get('/ready', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.status(200).send('Ready');
  } catch (error) {
    res.status(503).send('Not ready');
  }
});

// Liveness check (para Kubernetes)
app.get('/live', (req, res) => {
  res.status(200).send('Alive');
});

// Routes
app.use(`${config.server.apiPrefix}/whatsapp`, whatsappRoutes);
app.use(`${config.server.apiPrefix}/leads`, leadsRoutes);
app.use(`${config.server.apiPrefix}/forms`, formsRoutes);
app.use(`${config.server.apiPrefix}/analytics`, analyticsRoutes);

// Cache management routes
app.post(`${config.server.apiPrefix}/cache/clear`, async (req, res) => {
  try {
    const { pattern } = req.body;
    
    if (pattern) {
      const keys = await cache.keys(pattern);
      for (const key of keys) {
        await cache.del(key);
      }
      
      res.json({
        success: true,
        message: `Cleared ${keys.length} keys matching pattern: ${pattern}`
      });
    } else {
      await cache.flushAll();
      res.json({
        success: true,
        message: 'All cache cleared'
      });
    }
  } catch (error) {
    console.error('Error clearing cache:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

// Jobs status
app.get(`${config.server.apiPrefix}/jobs/:jobId`, async (req, res) => {
  try {
    const { jobId } = req.params;
    
    const result = await db.query(
      'SELECT * FROM jobs_log WHERE job_id = $1 ORDER BY created_at DESC LIMIT 1',
      [jobId]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Job not found'
      });
    }
    
    res.json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    console.error('Error fetching job:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found',
    path: req.originalUrl
  });
});

// Error handler
app.use((error, req, res, next) => {
  console.error('Unhandled error:', error);
  
  res.status(500).json({
    success: false,
    error: 'Internal server error',
    ...(config.server.nodeEnv === 'development' && { details: error.message })
  });
});

// Start server
const server = app.listen(port, () => {
  console.log('🚀 API Gateway started');
  console.log(`📡 Port: ${port}`);
  console.log(`🌍 Environment: ${config.server.nodeEnv}`);
  console.log(`🔗 Base URL: http://localhost:${port}${config.server.apiPrefix}`);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down gracefully...');
  
  server.close(async () => {
    await db.end();
    await cache.disconnect();
    console.log('Server closed');
    process.exit(0);
  });
});

module.exports = app;