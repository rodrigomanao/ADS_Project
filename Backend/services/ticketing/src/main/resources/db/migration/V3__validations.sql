-- Feature 007, ticket validation (data-model.md). Schema "ticketing", owned and written only by ticketing (TD-02).
-- Nothing is deleted (TD-06, FR-014).

-- One row per decided attempt, accepted or refused. A malformed request is not a decision and has no row (V-03).
-- ticket_id has no foreign key: a TICKET_NOT_FOUND refusal names a ticket that may not exist.
CREATE TABLE validation_attempt (
    id UUID PRIMARY KEY,
    account_id UUID NOT NULL,
    validation_request_id UUID NOT NULL,
    ticket_id UUID NOT NULL,
    ticket_type VARCHAR(20),
    line_id VARCHAR(255) NOT NULL,
    direction_id VARCHAR(255) NOT NULL,
    trip_id VARCHAR(255) NOT NULL,
    stop_id VARCHAR(255) NOT NULL,
    service_date DATE NOT NULL,
    result VARCHAR(10) NOT NULL,
    reason VARCHAR(40),
    decided_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uq_attempt_request UNIQUE (account_id, validation_request_id),
    CONSTRAINT ck_attempt_ticket_type CHECK (ticket_type IS NULL OR ticket_type IN ('SINGLE', 'PASS_24H')),
    CONSTRAINT ck_attempt_reason CHECK (
        (result = 'ACCEPTED' AND reason IS NULL)
        OR (result = 'REFUSED' AND reason IN ('TICKET_NOT_FOUND', 'TRIP_CHECK_UNAVAILABLE', 'TRIP_NOT_SCHEDULED',
            'STOP_NOT_ON_TRIP', 'TICKET_USED', 'TICKET_EXPIRED', 'ALREADY_VALIDATED_ON_TRIP')))
);

-- A ticket is accepted at most once on a trip of a service day (Q-02, FR-007).
CREATE UNIQUE INDEX uq_accepted_on_trip ON validation_attempt (ticket_id, trip_id, service_date)
    WHERE result = 'ACCEPTED';

CREATE INDEX ix_attempt_day ON validation_attempt (service_date, line_id, decided_at DESC);
CREATE INDEX ix_attempt_ticket ON validation_attempt (ticket_id, decided_at);
