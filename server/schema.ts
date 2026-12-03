/**
 * PostgreSQL schema. Every statement is idempotent (IF NOT EXISTS), so it is safe to run on every cold start.
 * Money is bigint paise. Foreign keys + CHECK constraints enforce in the database what the Mongo version enforced in code.
 * Member references are deliberately strict (no cascade): a member who has history can never be deleted by accident, only archived.
 * Groups are deleted through the API, which removes children first in one transaction.
 */
export const SCHEMA: string[] = [
  `create table if not exists groups (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    description text, emoji text, colour text,
    archived boolean not null default false,
    is_default boolean not null default false,
    me_member_id uuid,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,
  `create table if not exists members (
    id uuid primary key default gen_random_uuid(),
    group_id uuid not null references groups(id) on delete cascade,
    name text not null,
    contact text, notes text,
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,
  `create index if not exists members_group_active on members (group_id, is_active)`,
  `create table if not exists expenses (
    id uuid primary key default gen_random_uuid(),
    group_id uuid not null references groups(id) on delete cascade,
    title text not null,
    amount_paise bigint not null check (amount_paise > 0),
    category text not null default 'Other',
    date timestamptz not null,
    paid_by text not null check (paid_by in ('member', 'pool')),
    paid_by_member_id uuid references members(id),
    split_type text not null default 'equal' check (split_type in ('equal', 'custom', 'percent')),
    description text,
    idempotency_key text unique,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check (paid_by = 'pool' or paid_by_member_id is not null)
  )`,
  `create index if not exists expenses_group_date on expenses (group_id, date desc)`,
  `create table if not exists expense_shares (
    expense_id uuid not null references expenses(id) on delete cascade,
    member_id uuid not null references members(id),
    share_paise bigint not null check (share_paise >= 0),
    primary key (expense_id, member_id)
  )`,
  `create index if not exists expense_shares_member on expense_shares (member_id)`,
  `create table if not exists advances (
    id uuid primary key default gen_random_uuid(),
    group_id uuid not null references groups(id) on delete cascade,
    member_id uuid not null references members(id),
    to_member_id uuid references members(id),
    amount_paise bigint not null check (amount_paise > 0),
    date timestamptz not null default now(),
    note text,
    idempotency_key text unique,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check (to_member_id is null or to_member_id <> member_id)
  )`,
  `create index if not exists advances_group_member on advances (group_id, member_id)`,
  `create index if not exists advances_group_to on advances (group_id, to_member_id)`,
  `create table if not exists settlements (
    id uuid primary key default gen_random_uuid(),
    group_id uuid not null references groups(id) on delete cascade,
    from_member_id uuid not null references members(id),
    to_member_id uuid not null references members(id),
    amount_paise bigint not null check (amount_paise > 0),
    date timestamptz not null default now(),
    note text,
    idempotency_key text unique,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check (from_member_id <> to_member_id)
  )`,
  `create index if not exists settlements_group_date on settlements (group_id, date desc)`,
  `create table if not exists settings (
    key text primary key,
    passcode_hash text,
    session_secret text,
    updated_at timestamptz not null default now()
  )`,
];
