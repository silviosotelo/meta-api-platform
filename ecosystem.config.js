module.exports = {
  apps: [
    {
      name: 'meta-api-gateway',
      script: 'services/api-gateway/index.js',
      instances: 2,
      exec_mode: 'cluster',
      env: {
        NODE_ENV: 'production',
        PORT: 3000
      },
      error_file: './logs/api-gateway-error.log',
      out_file: './logs/api-gateway-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z'
    },
    {
      name: 'meta-webhook',
      script: 'services/webhook-service/index.js',
      instances: 1,
      env: {
        NODE_ENV: 'production',
        WEBHOOK_PORT: 3001
      },
      error_file: './logs/webhook-error.log',
      out_file: './logs/webhook-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z'
    },
    {
      name: 'meta-worker',
      script: 'services/worker-service/index.js',
      instances: 3,
      env: {
        NODE_ENV: 'production'
      },
      error_file: './logs/worker-error.log',
      out_file: './logs/worker-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z'
    },
    {
      name: 'meta-notification',
      script: 'services/notification-service/index.js',
      instances: 2,
      env: {
        NODE_ENV: 'production'
      },
      error_file: './logs/notification-error.log',
      out_file: './logs/notification-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z'
    }
  ]
};