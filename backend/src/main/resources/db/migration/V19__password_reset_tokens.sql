create table password_reset_tokens (
    token_hash text primary key,
    user_id uuid not null references users(id) on delete cascade,
    expires_at timestamptz not null
);
create index password_reset_tokens_user on password_reset_tokens(user_id);
create index password_reset_tokens_expiry on password_reset_tokens(expires_at);
