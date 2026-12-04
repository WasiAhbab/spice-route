create table registration_links (
    token_hash text primary key,
    email text not null,
    plan text check (plan in ('FREE', 'PRO', 'ENTERPRISE')),
    expires_at timestamptz not null
);

create index registration_links_expiry_idx on registration_links (expires_at);
