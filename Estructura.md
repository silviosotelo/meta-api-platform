meta-leads-platform/
├── services/
│   ├── api-gateway/          # API principal
│   ├── webhook-service/      # Recepción de webhooks
│   ├── worker-service/       # Procesamiento async
│   └── notification-service/ # WhatsApp + Email
├── shared/
│   ├── config/
│   ├── database/
│   ├── queue/
│   ├── cache/
│   └── utils/
├── docker/
├── k8s/
└── docker-compose.yml