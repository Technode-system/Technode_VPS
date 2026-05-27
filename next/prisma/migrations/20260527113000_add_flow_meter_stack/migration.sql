-- Create flow telemetry tables
CREATE TABLE "flow_units" (
  "id" BIGSERIAL PRIMARY KEY,
  "unit_id" VARCHAR(64) NOT NULL UNIQUE,
  "display_name" VARCHAR(120),
  "customer_id" INTEGER,
  "location_label" VARCHAR(120),
  "latitude" DECIMAL(10,6),
  "longitude" DECIMAL(10,6),
  "device_type" VARCHAR(120),
  "topic_path" VARCHAR(255),
  "last_seen_at" TIMESTAMP(3),
  "last_status" VARCHAR(16),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "flow_units_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("customer_id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "flow_units_customer_id_idx" ON "flow_units"("customer_id");
CREATE INDEX "flow_units_last_seen_at_idx" ON "flow_units"("last_seen_at");

CREATE TABLE "flow_meter_labels" (
  "id" BIGSERIAL PRIMARY KEY,
  "flow_unit_id" BIGINT NOT NULL,
  "meter_key" VARCHAR(64) NOT NULL,
  "label" VARCHAR(120) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "flow_meter_labels_flow_unit_id_fkey" FOREIGN KEY ("flow_unit_id") REFERENCES "flow_units"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "flow_meter_labels_flow_unit_id_meter_key_key" UNIQUE ("flow_unit_id", "meter_key")
);

CREATE INDEX "flow_meter_labels_flow_unit_id_idx" ON "flow_meter_labels"("flow_unit_id");

CREATE TABLE "flow_logs" (
  "id" BIGSERIAL PRIMARY KEY,
  "flow_unit_id" BIGINT NOT NULL,
  "message_type" VARCHAR(16) NOT NULL,
  "status_value" VARCHAR(16),
  "device_timestamp" TIMESTAMP(3) NOT NULL,
  "raw_payload" JSONB NOT NULL,
  "data_payload" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "flow_logs_flow_unit_id_fkey" FOREIGN KEY ("flow_unit_id") REFERENCES "flow_units"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "flow_logs_flow_unit_id_device_timestamp_idx" ON "flow_logs"("flow_unit_id", "device_timestamp" DESC);
CREATE INDEX "flow_logs_created_at_idx" ON "flow_logs"("created_at");

-- Create flow alert tables
CREATE TABLE "flow_alert_recipients" (
  "id" BIGSERIAL PRIMARY KEY,
  "customer_id" INTEGER NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "email" VARCHAR(150) NOT NULL,
  "role" VARCHAR(120),
  "phone" VARCHAR(40),
  "enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "flow_alert_recipients_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("customer_id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "flow_alert_recipients_customer_id_email_key" UNIQUE ("customer_id", "email")
);

CREATE INDEX "flow_alert_recipients_customer_id_enabled_idx" ON "flow_alert_recipients"("customer_id", "enabled");

CREATE TABLE "flow_alert_rules" (
  "id" BIGSERIAL PRIMARY KEY,
  "customer_id" INTEGER NOT NULL,
  "unit_id" VARCHAR(64) NOT NULL,
  "type" "AlertRuleType" NOT NULL,
  "severity" "AlertSeverity" NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "meter_scope" "AlertMeterScope" NOT NULL,
  "meter_keys" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "field_key" VARCHAR(120),
  "direction" "AlertDirection",
  "threshold_value" DOUBLE PRECISION,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "flow_alert_rules_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("customer_id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "flow_alert_rules_customer_id_unit_id_enabled_type_idx" ON "flow_alert_rules"("customer_id", "unit_id", "enabled", "type");
CREATE INDEX "flow_alert_rules_customer_id_enabled_idx" ON "flow_alert_rules"("customer_id", "enabled");

CREATE TABLE "flow_alert_instances" (
  "id" BIGSERIAL PRIMARY KEY,
  "customer_id" INTEGER NOT NULL,
  "rule_id" BIGINT NOT NULL,
  "unit_id" VARCHAR(64) NOT NULL,
  "meter_key" VARCHAR(64),
  "field_key" VARCHAR(120),
  "type" "AlertRuleType" NOT NULL,
  "severity" "AlertSeverity" NOT NULL,
  "status" "AlertStatus" NOT NULL,
  "title" VARCHAR(255) NOT NULL,
  "message" VARCHAR(500) NOT NULL,
  "context_json" JSONB NOT NULL,
  "trigger_value" DOUBLE PRECISION,
  "threshold_value" DOUBLE PRECISION,
  "seen_at" TIMESTAMP(3),
  "triggered_at" TIMESTAMP(3) NOT NULL,
  "resolved_at" TIMESTAMP(3),
  "last_emailed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "flow_alert_instances_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("customer_id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "flow_alert_instances_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "flow_alert_rules"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "flow_alert_instances_customer_id_status_triggered_at_idx" ON "flow_alert_instances"("customer_id", "status", "triggered_at" DESC);
CREATE INDEX "flow_alert_instances_customer_id_seen_at_status_idx" ON "flow_alert_instances"("customer_id", "seen_at", "status");
CREATE INDEX "flow_alert_instances_rule_id_unit_id_meter_key_field_key_status_idx" ON "flow_alert_instances"("rule_id", "unit_id", "meter_key", "field_key", "status");
CREATE INDEX "flow_alert_instances_unit_id_type_severity_idx" ON "flow_alert_instances"("unit_id", "type", "severity");

CREATE TABLE "flow_alert_email_logs" (
  "id" BIGSERIAL PRIMARY KEY,
  "alert_instance_id" BIGINT NOT NULL,
  "recipient_email" VARCHAR(150) NOT NULL,
  "status" "AlertEmailDeliveryStatus" NOT NULL,
  "error_message" VARCHAR(500),
  "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "flow_alert_email_logs_alert_instance_id_fkey" FOREIGN KEY ("alert_instance_id") REFERENCES "flow_alert_instances"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "flow_alert_email_logs_alert_instance_id_sent_at_idx" ON "flow_alert_email_logs"("alert_instance_id", "sent_at" DESC);
CREATE INDEX "flow_alert_email_logs_recipient_email_sent_at_idx" ON "flow_alert_email_logs"("recipient_email", "sent_at" DESC);
