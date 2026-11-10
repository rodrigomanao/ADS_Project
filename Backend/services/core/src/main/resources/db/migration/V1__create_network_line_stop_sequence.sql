CREATE TABLE network_line (
    id VARCHAR(255) PRIMARY KEY,
    designation VARCHAR(255) NOT NULL
);

CREATE TABLE network_stop (
    id VARCHAR(255) PRIMARY KEY,
    name VARCHAR(255) NOT NULL
);

CREATE TABLE stop_on_line (
    line_id VARCHAR(255) NOT NULL,
    position INTEGER NOT NULL,
    stop_id VARCHAR(255) NOT NULL,
    CONSTRAINT pk_stop_on_line PRIMARY KEY (line_id, position),
    CONSTRAINT fk_stop_on_line_line FOREIGN KEY (line_id)
        REFERENCES network_line (id),
    CONSTRAINT fk_stop_on_line_stop FOREIGN KEY (stop_id)
        REFERENCES network_stop (id)
);
