-- Tabla de Leads
CREATE TABLE IF NOT EXISTS leads (
    id VARCHAR(255) PRIMARY KEY,
    form_id VARCHAR(255) NOT NULL,
    page_id VARCHAR(255),
    ad_id VARCHAR(255),
    campaign_name VARCHAR(500),
    adset_name VARCHAR(500),
    ad_name VARCHAR(500),
    form_name VARCHAR(500),
    created_time TIMESTAMP NOT NULL,
    field_data JSONB NOT NULL,
    raw_data JSONB,
    processed BOOLEAN DEFAULT FALSE,
    processed_at TIMESTAMP,
    synced_to_crm BOOLEAN DEFAULT FALSE,
    synced_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_leads_form_id ON leads(form_id);
CREATE INDEX idx_leads_created_time ON leads(created_time DESC);
CREATE INDEX idx_leads_processed ON leads(processed);
CREATE INDEX idx_leads_field_data ON leads USING GIN(field_data);

-- Tabla de Conversaciones WhatsApp
CREATE TABLE IF NOT EXISTS whatsapp_conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number VARCHAR(50) NOT NULL,
    contact_name VARCHAR(255),
    last_message_time TIMESTAMP,
    status VARCHAR(50) DEFAULT 'active', -- active, archived, blocked
    metadata JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_conversations_phone ON whatsapp_conversations(phone_number);
CREATE INDEX idx_conversations_status ON whatsapp_conversations(status);

-- Tabla de Mensajes WhatsApp
CREATE TABLE IF NOT EXISTS whatsapp_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID REFERENCES whatsapp_conversations(id),
    message_id VARCHAR(255) UNIQUE, -- Meta message ID
    direction VARCHAR(20) NOT NULL, -- inbound, outbound
    phone_number VARCHAR(50) NOT NULL,
    message_type VARCHAR(50) NOT NULL, -- text, image, document, template, etc
    content TEXT,
    media_url TEXT,
    media_mime_type VARCHAR(100),
    status VARCHAR(50), -- sent, delivered, read, failed
    template_name VARCHAR(255),
    template_language VARCHAR(10),
    template_params JSONB,
    metadata JSONB,
    error_code VARCHAR(50),
    error_message TEXT,
    timestamp TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_messages_conversation ON whatsapp_messages(conversation_id);
CREATE INDEX idx_messages_message_id ON whatsapp_messages(message_id);
CREATE INDEX idx_messages_phone ON whatsapp_messages(phone_number);
CREATE INDEX idx_messages_direction ON whatsapp_messages(direction);
CREATE INDEX idx_messages_timestamp ON whatsapp_messages(timestamp DESC);

-- Tabla de Formularios Meta
CREATE TABLE IF NOT EXISTS meta_forms (
    id VARCHAR(255) PRIMARY KEY,
    page_id VARCHAR(255) NOT NULL,
    name VARCHAR(500),
    status VARCHAR(50),
    leads_count INTEGER DEFAULT 0,
    webhook_subscribed BOOLEAN DEFAULT FALSE,
    last_sync_at TIMESTAMP,
    metadata JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_forms_page_id ON meta_forms(page_id);

-- Tabla de Jobs/Tasks
CREATE TABLE IF NOT EXISTS jobs_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id VARCHAR(255) NOT NULL,
    job_name VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL, -- completed, failed, active
    attempts INTEGER DEFAULT 0,
    error TEXT,
    duration_ms INTEGER,
    metadata JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    finished_at TIMESTAMP
);

CREATE INDEX idx_jobs_status ON jobs_log(status);
CREATE INDEX idx_jobs_name ON jobs_log(job_name);
CREATE INDEX idx_jobs_created ON jobs_log(created_at DESC);

-- Función para actualizar updated_at automáticamente
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Triggers para updated_at
CREATE TRIGGER update_leads_updated_at BEFORE UPDATE ON leads
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_conversations_updated_at BEFORE UPDATE ON whatsapp_conversations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_forms_updated_at BEFORE UPDATE ON meta_forms
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();