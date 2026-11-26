-- Feature 005, accounts and access (data-model.md). Owner: core (TD-01). Runs in schema core (TD-02).
-- Kept compatible with H2 in PostgreSQL mode, which the V1 test uses.
CREATE TABLE account (
    id UUID PRIMARY KEY,
    email VARCHAR(254) NOT NULL,
    name VARCHAR(100) NOT NULL,
    password_hash VARCHAR(100) NOT NULL,
    profile VARCHAR(16) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uq_account_email UNIQUE (email),
    CONSTRAINT ck_account_email_lower_case CHECK (email = LOWER(email)),
    CONSTRAINT ck_account_name_length CHECK (CHAR_LENGTH(name) BETWEEN 1 AND 100),
    CONSTRAINT ck_account_profile CHECK (profile IN ('PASSENGER', 'STAFF'))
);
