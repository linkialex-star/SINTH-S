CREATE TABLE account_sessions (
  token_hash text PRIMARY KEY NOT NULL,
  account_id integer NOT NULL,
  created_at integer NOT NULL
);
