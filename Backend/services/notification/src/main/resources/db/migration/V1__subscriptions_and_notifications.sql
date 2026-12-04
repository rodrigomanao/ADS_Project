-- Feature 009, subscriptions and notifications (data-model.md). Schema "notification", owned and written only by
-- notification (TD-02). Accounts and the network belong to core, so there are no foreign keys to them. Nothing is
-- deleted (TD-06).

-- What a passenger follows, with a copy of the network made when subscribing (C-04, C-10). account_id is the "sub" of
-- the token. A cancelled row stays; subscribing again is a new row.
CREATE TABLE subscription (
    id UUID PRIMARY KEY,
    account_id UUID NOT NULL,
    kind VARCHAR(8) NOT NULL,
    target_id VARCHAR(255) NOT NULL,
    label VARCHAR(500) NOT NULL,
    line_ids TEXT[] NOT NULL,
    stop_ids TEXT[] NOT NULL,
    trip_ids TEXT[] NOT NULL,
    copy JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    cancelled_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT ck_subscription_kind CHECK (kind IN ('LINE', 'STOP', 'TRIP')),
    CONSTRAINT ck_subscription_target CHECK (BTRIM(target_id) <> ''),
    CONSTRAINT ck_subscription_label CHECK (BTRIM(label) <> ''),
    CONSTRAINT ck_subscription_cancelled CHECK (cancelled_at >= created_at)
);

CREATE UNIQUE INDEX uq_subscription_active ON subscription (account_id, kind, target_id)
    WHERE cancelled_at IS NULL;
CREATE INDEX ix_subscription_account ON subscription (account_id);
CREATE INDEX ix_subscription_lines ON subscription USING GIN (line_ids) WHERE cancelled_at IS NULL;
CREATE INDEX ix_subscription_stops ON subscription USING GIN (stop_ids) WHERE cancelled_at IS NULL;

-- Which changes a passenger wants to hear about; no row means on (FR-007).
CREATE TABLE preference (
    account_id UUID NOT NULL,
    change_type VARCHAR(16) NOT NULL,
    enabled BOOLEAN NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT pk_preference PRIMARY KEY (account_id, change_type),
    CONSTRAINT ck_preference_type CHECK (change_type IN ('DELAY', 'CANCELLATION', 'DIVERSION', 'STOP'))
);

-- Changes already processed: the claim that gives each one a single effect (P-05).
CREATE TABLE processed_change (
    change_id UUID PRIMARY KEY,
    event_id UUID NOT NULL,
    processed_at TIMESTAMP WITH TIME ZONE NOT NULL
);

-- The inbox; id gives its order.
CREATE TABLE notification (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    account_id UUID NOT NULL,
    change_id UUID NOT NULL,
    content JSONB NOT NULL,
    received_at TIMESTAMP WITH TIME ZONE NOT NULL,
    read_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT uq_notification_change UNIQUE (account_id, change_id),
    CONSTRAINT fk_notification_change FOREIGN KEY (change_id) REFERENCES processed_change (change_id)
);

CREATE INDEX ix_notification_account ON notification (account_id, id DESC);
CREATE INDEX ix_notification_unread ON notification (account_id, id DESC) WHERE read_at IS NULL;
