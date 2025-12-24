# Meta Leads Platform

Plataforma escalable para gestión de leads de Meta Business y mensajería WhatsApp Cloud API.

## Características

- ✅ Recepción automática de leads desde Meta Business
- ✅ Envío y recepción de mensajes de WhatsApp Cloud API
- ✅ Procesamiento asíncrono con colas (Bull)
- ✅ Cache distribuido con Redis
- ✅ Base de datos PostgreSQL
- ✅ Notificaciones por WhatsApp y Email
- ✅ API REST completa
- ✅ Arquitectura de microservicios escalable

## Arquitectura
```
├── services/
│   ├── api-gateway/          # API REST principal
│   ├── webhook-service/      # Recepción de webhooks Meta/WhatsApp
│   ├── worker-service/       # Procesamiento asíncrono
│   └── notification-service/ # Notificaciones WhatsApp + Email
├── shared/
│   ├── config/              # Configuración compartida
│   ├── database/            # PostgreSQL client + schema
│   ├── cache/               # Redis client
│   └── queue/               # Bull queue manager
```

## Requisitos

- Node.js >= 18.x
- PostgreSQL >= 12.x
- Redis >= 6.x
- Cuenta de Meta Business con acceso a WhatsApp Cloud API

## Instalación

1. **Clonar repositorio**
```bash
git clone <repo-url>
cd meta-leads-platform
```

2. **Ejecutar setup**
```bash
chmod +x scripts/setup.sh
./scripts/setup.sh
```

3. **Configurar credenciales**
Editar `.env` con tus credenciales de Meta y WhatsApp

4. **Iniciar servicios**

Desarrollo:
```bash
npm run dev:all
```

Producción (con PM2):
```bash
npm install -g pm2
./scripts/start-prod.sh
```

## Endpoints Principales

### API Gateway (Puerto 3000)

#### WhatsApp
- `GET /api/v1/whatsapp/conversations` - Listar conversaciones
- `GET /api/v1/whatsapp/conversations/:id/messages` - Mensajes
- `POST /api/v1/whatsapp/send/text` - Enviar mensaje texto
- `POST /api/v1/whatsapp/send/template` - Enviar template
- `POST /api/v1/whatsapp/send/image` - Enviar imagen

#### Leads
- `GET /api/v1/leads` - Listar leads
- `GET /api/v1/leads/:id` - Obtener lead
- `PATCH /api/v1/leads/:id` - Actualizar lead
- `POST /api/v1/leads/sync/:formId` - Sincronizar históricos

#### Formularios
- `GET /api/v1/forms/page/:pageId` - Formularios de una página
- `GET /api/v1/forms/:formId` - Detalle de formulario
- `GET /api/v1/forms/:formId/leads` - Leads del formulario

#### Analytics
- `GET /api/v1/analytics/dashboard` - Dashboard general
- `GET /api/v1/analytics/leads/timeline` - Timeline de leads
- `GET /api/v1/analytics/campaigns/performance` - Performance de campañas

### Webhook Service (Puerto 3001)

- `GET/POST /webhooks/whatsapp` - Webhook WhatsApp Cloud API
- `GET/POST /webhooks/meta-leads` - Webhook Meta Leads

## Configuración de Webhooks en Meta

1. **WhatsApp Cloud API**
   - URL: `https://your-domain.com/webhooks/whatsapp`
   - Verify Token: (tu `WHATSAPP_WEBHOOK_VERIFY_TOKEN`)
   - Subscribir a: `messages`

2. **Meta Leadgen**
   - URL: `https://your-domain.com/webhooks/meta-leads`
   - Verify Token: (tu `META_WEBHOOK_VERIFY_TOKEN`)
   - Subscribir a: `leadgen`

## Monitoreo
```bash
# Logs con PM2
pm2 logs

# Logs específicos
pm2 logs meta-api-gateway
pm2 logs meta-worker

# Status
pm2 status

# Monit
pm2 monit
```

## Desarrollo
```bash
# Instalar dependencias
npm install

# Modo desarrollo (todos los servicios)
npm run dev:all

# Servicios individuales
npm run dev:api
npm run dev:webhook
npm run dev:worker
npm run dev:notification
```

## Testing
```bash
# Ejecutar tests
npm test

# Coverage
npm run test:coverage
```

## License

MIT