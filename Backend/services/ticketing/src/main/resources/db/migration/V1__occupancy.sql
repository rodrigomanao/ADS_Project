-- Feature 008, occupancy (data-model.md). Schema "ticketing", owned and written only by ticketing (TD-02).

-- One row per scheduled trip and service day with at least one counted validation; a trip without a row has
-- 0 boardings. Boardings only increase (TD-04: boardings only, no alighting data).
CREATE TABLE trip_occupancy (
    trip_id VARCHAR(255) NOT NULL,
    service_date DATE NOT NULL,
    line_id VARCHAR(255) NOT NULL,
    direction_id VARCHAR(255) NOT NULL,
    boardings INTEGER NOT NULL,
    capacity INTEGER NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT pk_trip_occupancy PRIMARY KEY (trip_id, service_date),
    CONSTRAINT ck_trip_occupancy_boardings CHECK (boardings >= 1),
    CONSTRAINT ck_trip_occupancy_capacity CHECK (capacity > 0)
);

CREATE INDEX ix_trip_occupancy_day_line ON trip_occupancy (service_date, line_id, direction_id);

-- Validations already counted: the idempotency key of FR-003. Kept without deletion (TD-06).
CREATE TABLE counted_validation (
    validation_id UUID PRIMARY KEY,
    trip_id VARCHAR(255) NOT NULL,
    service_date DATE NOT NULL,
    counted_at TIMESTAMP WITH TIME ZONE NOT NULL
);

-- Events written with the change they announce and published afterwards (research R-03).
CREATE TABLE outbox_event (
    event_id UUID PRIMARY KEY,
    routing_key VARCHAR(100) NOT NULL,
    payload JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    published_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX ix_outbox_event_unpublished ON outbox_event (created_at) WHERE published_at IS NULL;
