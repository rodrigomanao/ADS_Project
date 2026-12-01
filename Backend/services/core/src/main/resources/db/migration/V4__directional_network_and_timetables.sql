CREATE TABLE network_direction (
    line_id VARCHAR(255) NOT NULL,
    direction_id VARCHAR(255) NOT NULL,
    origin_label TEXT NOT NULL,
    destination_label TEXT NOT NULL,
    CONSTRAINT pk_network_direction PRIMARY KEY (line_id, direction_id),
    CONSTRAINT fk_network_direction_line FOREIGN KEY (line_id)
        REFERENCES network_line (id)
);

CREATE TABLE stop_on_direction (
    line_id VARCHAR(255) NOT NULL,
    direction_id VARCHAR(255) NOT NULL,
    position INTEGER NOT NULL,
    stop_id VARCHAR(255) NOT NULL,
    CONSTRAINT pk_stop_on_direction PRIMARY KEY (line_id, direction_id, position),
    CONSTRAINT uq_stop_on_direction_position_stop UNIQUE (line_id, direction_id, position, stop_id),
    CONSTRAINT ck_stop_on_direction_position CHECK (position > 0),
    CONSTRAINT fk_stop_on_direction_direction FOREIGN KEY (line_id, direction_id)
        REFERENCES network_direction (line_id, direction_id),
    CONSTRAINT fk_stop_on_direction_stop FOREIGN KEY (stop_id)
        REFERENCES network_stop (id)
);

CREATE TABLE timetable_version (
    timetable_version_id VARCHAR(255) PRIMARY KEY,
    line_id VARCHAR(255) NOT NULL,
    direction_id VARCHAR(255) NOT NULL,
    service_day_type VARCHAR(32) NOT NULL,
    source_url TEXT NOT NULL,
    source_document_name TEXT NOT NULL,
    source_document_created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    retrieved_at TIMESTAMP WITH TIME ZONE NOT NULL,
    effective_from DATE NOT NULL,
    effective_to DATE,
    CONSTRAINT uq_timetable_version_identity UNIQUE (timetable_version_id, line_id, direction_id),
    CONSTRAINT uq_timetable_version_start UNIQUE (
        line_id, direction_id, service_day_type, effective_from
    ),
    CONSTRAINT ck_timetable_version_service_day CHECK (
        service_day_type IN ('WEEKDAY', 'SATURDAY', 'SUNDAY_OR_HOLIDAY')
    ),
    CONSTRAINT ck_timetable_version_effective_range CHECK (
        effective_to IS NULL OR effective_to >= effective_from
    ),
    CONSTRAINT fk_timetable_version_direction FOREIGN KEY (line_id, direction_id)
        REFERENCES network_direction (line_id, direction_id)
);

CREATE TABLE scheduled_trip (
    trip_id VARCHAR(255) PRIMARY KEY,
    timetable_version_id VARCHAR(255) NOT NULL,
    line_id VARCHAR(255) NOT NULL,
    direction_id VARCHAR(255) NOT NULL,
    sequence INTEGER NOT NULL,
    CONSTRAINT uq_scheduled_trip_sequence UNIQUE (timetable_version_id, sequence),
    CONSTRAINT uq_scheduled_trip_identity UNIQUE (trip_id, line_id, direction_id),
    CONSTRAINT ck_scheduled_trip_sequence CHECK (sequence > 0),
    CONSTRAINT fk_scheduled_trip_version FOREIGN KEY (
        timetable_version_id, line_id, direction_id
    ) REFERENCES timetable_version (timetable_version_id, line_id, direction_id)
);

CREATE TABLE scheduled_stop_time (
    trip_id VARCHAR(255) NOT NULL,
    line_id VARCHAR(255) NOT NULL,
    direction_id VARCHAR(255) NOT NULL,
    position INTEGER NOT NULL,
    stop_id VARCHAR(255) NOT NULL,
    local_time TIME NOT NULL,
    day_offset INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT pk_scheduled_stop_time PRIMARY KEY (trip_id, position),
    CONSTRAINT ck_scheduled_stop_time_position CHECK (position > 0),
    CONSTRAINT ck_scheduled_stop_time_day_offset CHECK (day_offset >= 0),
    CONSTRAINT fk_scheduled_stop_time_trip FOREIGN KEY (trip_id, line_id, direction_id)
        REFERENCES scheduled_trip (trip_id, line_id, direction_id),
    CONSTRAINT fk_scheduled_stop_time_direction_stop FOREIGN KEY (
        line_id, direction_id, position, stop_id
    ) REFERENCES stop_on_direction (line_id, direction_id, position, stop_id)
);
