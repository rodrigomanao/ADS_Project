-- Feature 006, ticket types and purchase (data-model.md). Schema "ticketing", owned and written only by ticketing
-- (TD-02). Nothing is deleted (TD-06).

-- The two types of Q-01. Validity and permitted trips follow from the code; staff change the other columns.
CREATE TABLE ticket_type (
    code VARCHAR(20) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    price_cents INTEGER NOT NULL,
    conditions VARCHAR(1000) NOT NULL,
    on_sale BOOLEAN NOT NULL,
    version INTEGER NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT ck_ticket_type_code CHECK (code IN ('SINGLE', 'PASS_24H')),
    CONSTRAINT ck_ticket_type_name CHECK (BTRIM(name) <> ''),
    CONSTRAINT ck_ticket_type_price CHECK (price_cents BETWEEN 1 AND 100000),
    CONSTRAINT ck_ticket_type_conditions CHECK (BTRIM(conditions) <> ''),
    CONSTRAINT ck_ticket_type_version CHECK (version >= 1)
);

-- Fictitious demonstration prices (O-01).
INSERT INTO ticket_type (code, name, price_cents, conditions, on_sale, version, updated_at) VALUES
    ('SINGLE', 'Single ticket', 150,
     'One journey. Expires 30 days after purchase if unused. No transfers.', TRUE, 1, CURRENT_TIMESTAMP),
    ('PASS_24H', '24-hour pass', 450,
     'Unlimited journeys for 24 hours from the first validation.', TRUE, 1, CURRENT_TIMESTAMP);

-- One row per purchase. account_id is the "sub" of the buyer's token; accounts belong to core, so no foreign key.
-- EXPIRED is not stored: an ACTIVE ticket is expired from expires_at on (P-06).
CREATE TABLE ticket (
    id UUID PRIMARY KEY,
    account_id UUID NOT NULL,
    purchase_request_id UUID NOT NULL,
    type_code VARCHAR(20) NOT NULL,
    type_name VARCHAR(100) NOT NULL,
    conditions VARCHAR(1000) NOT NULL,
    price_paid_cents INTEGER NOT NULL,
    status VARCHAR(10) NOT NULL,
    purchased_at TIMESTAMP WITH TIME ZONE NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT uq_ticket_purchase_request UNIQUE (account_id, purchase_request_id),
    CONSTRAINT fk_ticket_type FOREIGN KEY (type_code) REFERENCES ticket_type (code),
    CONSTRAINT ck_ticket_price CHECK (price_paid_cents > 0),
    CONSTRAINT ck_ticket_status CHECK (status IN ('ACTIVE', 'USED'))
);

CREATE INDEX ix_ticket_account ON ticket (account_id, purchased_at DESC);

-- History of the stored states (TD-06): a purchase writes ACTIVE, feature 007 writes USED.
CREATE TABLE ticket_state_change (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ticket_id UUID NOT NULL,
    status VARCHAR(10) NOT NULL,
    changed_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT fk_ticket_state_change_ticket FOREIGN KEY (ticket_id) REFERENCES ticket (id),
    CONSTRAINT ck_ticket_state_change_status CHECK (status IN ('ACTIVE', 'USED'))
);

CREATE INDEX ix_ticket_state_change_ticket ON ticket_state_change (ticket_id);
