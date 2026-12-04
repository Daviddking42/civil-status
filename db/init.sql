CREATE TABLE IF NOT EXISTS births (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    given_name VARCHAR(200) NOT NULL,
    family_name VARCHAR(200) NOT NULL,
    date_of_birth DATE NOT NULL,
    place_of_birth VARCHAR(200) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
