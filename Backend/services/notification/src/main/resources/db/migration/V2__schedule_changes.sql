-- Feature 009, US4, timetable changes (data-model.md; research P-11). Of V1, only the preferences allowed change.

ALTER TABLE preference DROP CONSTRAINT ck_preference_type;
ALTER TABLE preference ADD CONSTRAINT ck_preference_type
    CHECK (change_type IN ('DELAY', 'CANCELLATION', 'DIVERSION', 'STOP', 'SCHEDULE'));

-- The first service day of each timetable announced by core. Kept (TD-06).
CREATE TABLE schedule_change (
    change_id UUID PRIMARY KEY,
    timetable_version_id VARCHAR(255) NOT NULL,
    line_id VARCHAR(255) NOT NULL,
    direction_id VARCHAR(255) NOT NULL,
    service_day_type VARCHAR(32) NOT NULL,
    effective_from DATE NOT NULL,
    CONSTRAINT uq_schedule_change_version UNIQUE (timetable_version_id),
    CONSTRAINT ck_schedule_change_day CHECK (service_day_type IN ('WEEKDAY', 'SATURDAY', 'SUNDAY_OR_HOLIDAY')),
    CONSTRAINT fk_schedule_change_change FOREIGN KEY (change_id) REFERENCES processed_change (change_id)
);

CREATE INDEX ix_schedule_change_target
    ON schedule_change (line_id, direction_id, service_day_type, effective_from);

-- The subscriptions not cancelled, with the day on which a trip stops being one: the first service day, after the day
-- it was subscribed (Lisbon), of the next timetable of its line, direction and kind of day. Empty for the others.
CREATE VIEW active_subscription AS
SELECT s.id, s.account_id, s.kind, s.target_id, s.label, s.line_ids, s.stop_ids, s.trip_ids, s.copy, s.created_at,
    CASE WHEN s.kind = 'TRIP' THEN (
        SELECT MIN(c.effective_from) FROM schedule_change c
        WHERE c.line_id = s.copy ->> 'lineId' AND c.direction_id = s.copy ->> 'directionId'
            AND c.service_day_type = s.copy ->> 'serviceDayType'
            AND c.effective_from > CAST(s.created_at AT TIME ZONE 'Europe/Lisbon' AS date)
    ) END AS ends_on
FROM subscription s
WHERE s.cancelled_at IS NULL;
