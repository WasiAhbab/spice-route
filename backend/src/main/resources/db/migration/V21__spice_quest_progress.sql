create table spice_quest_progress (
    user_id uuid primary key references users(id) on delete cascade,
    generation integer not null default 0 check (generation >= 0),
    completed text[] not null default '{}' check (cardinality(completed) <= 256),
    current_lesson varchar(60)
);
