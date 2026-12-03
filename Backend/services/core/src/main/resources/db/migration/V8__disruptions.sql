-- Feature 004, disruptions (data-model.md). Owner: core (TD-02). Nothing is deleted (TD-06).
-- Kept compatible with H2 in PostgreSQL mode, which several tests use: no JSONB, no partial index.
CREATE TABLE disruption (
    id UUID PRIMARY KEY,
    type VARCHAR(16) NOT NULL,
    scope VARCHAR(8) NOT NULL,
    line_id VARCHAR(255),
    trip_id VARCHAR(255),
    service_date DATE,
    stop_id VARCHAR(255),
    -- Lisbon time as staff wrote it; a trip has none, its period follows from its times.
    local_start TIMESTAMP,
    local_end TIMESTAMP,
    -- Start included, end excluded.
    period_start TIMESTAMP WITH TIME ZONE NOT NULL,
    period_end TIMESTAMP WITH TIME ZONE NOT NULL,
    delay_minutes INTEGER,
    notice VARCHAR(500),
    created_by UUID NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    closed_by UUID,
    closed_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT ck_disruption_type CHECK (type IN ('DELAY', 'CANCELLATION', 'DIVERSION', 'STOP')),
    CONSTRAINT ck_disruption_scope CHECK (scope IN ('LINE', 'TRIP', 'STOP')),
    CONSTRAINT ck_disruption_type_scope CHECK ((type = 'STOP') = (scope = 'STOP')),
    CONSTRAINT ck_disruption_line CHECK ((line_id IS NOT NULL) = (scope IN ('LINE', 'TRIP'))),
    CONSTRAINT ck_disruption_trip CHECK ((trip_id IS NOT NULL) = (scope = 'TRIP')),
    CONSTRAINT ck_disruption_service_date CHECK ((service_date IS NOT NULL) = (scope = 'TRIP')),
    CONSTRAINT ck_disruption_stop CHECK ((stop_id IS NOT NULL) = (scope = 'STOP')),
    CONSTRAINT ck_disruption_local_start CHECK ((local_start IS NULL) = (scope = 'TRIP')),
    CONSTRAINT ck_disruption_local_end CHECK ((local_end IS NULL) = (scope = 'TRIP')),
    CONSTRAINT ck_disruption_period CHECK (period_end > period_start),
    CONSTRAINT ck_disruption_delay CHECK ((delay_minutes IS NOT NULL) = (type = 'DELAY')),
    CONSTRAINT ck_disruption_delay_minutes CHECK (delay_minutes IS NULL OR delay_minutes BETWEEN 1 AND 180),
    CONSTRAINT ck_disruption_notice CHECK (
        notice IS NULL OR (CHAR_LENGTH(notice) BETWEEN 1 AND 500 AND notice = TRIM(notice))
    ),
    CONSTRAINT ck_disruption_diversion_notice CHECK (type <> 'DIVERSION' OR notice IS NOT NULL),
    CONSTRAINT ck_disruption_closure CHECK ((closed_by IS NULL) = (closed_at IS NULL)),
    CONSTRAINT fk_disruption_line FOREIGN KEY (line_id) REFERENCES network_line (id),
    CONSTRAINT fk_disruption_trip FOREIGN KEY (trip_id) REFERENCES scheduled_trip (trip_id),
    CONSTRAINT fk_disruption_stop FOREIGN KEY (stop_id) REFERENCES network_stop (id),
    CONSTRAINT fk_disruption_author FOREIGN KEY (created_by) REFERENCES account (id),
    CONSTRAINT fk_disruption_closer FOREIGN KEY (closed_by) REFERENCES account (id)
);

CREATE INDEX ix_disruption_period_end ON disruption (period_end);

-- Stops a diversion does not serve.
CREATE TABLE disruption_stop (
    disruption_id UUID NOT NULL,
    stop_id VARCHAR(255) NOT NULL,
    CONSTRAINT pk_disruption_stop PRIMARY KEY (disruption_id, stop_id),
    CONSTRAINT fk_disruption_stop_disruption FOREIGN KEY (disruption_id) REFERENCES disruption (id),
    CONSTRAINT fk_disruption_stop_stop FOREIGN KEY (stop_id) REFERENCES network_stop (id)
);

-- The claim of a request key (research P-05); disruption_id is set in the same transaction.
CREATE TABLE disruption_request (
    account_id UUID NOT NULL,
    request_id UUID NOT NULL,
    disruption_id UUID,
    CONSTRAINT pk_disruption_request PRIMARY KEY (account_id, request_id),
    CONSTRAINT fk_disruption_request_disruption FOREIGN KEY (disruption_id) REFERENCES disruption (id)
);

-- Events waiting to be published (008 contracts/events.md, section 3).
CREATE TABLE outbox_event (
    event_id UUID PRIMARY KEY,
    routing_key VARCHAR(100) NOT NULL,
    payload TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    published_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX ix_outbox_event_pending ON outbox_event (published_at, created_at);
