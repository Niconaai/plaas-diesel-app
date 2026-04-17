create extension if not exists "pgcrypto";

create type public.user_role as enum ('operator', 'manager');
create type public.tipe_meet_eenheid as enum ('ure', 'km');

create table if not exists public.gebruikers (
  id uuid primary key default gen_random_uuid(),
  volle_naam text not null,
  rol public.user_role not null,
  pin_kode text not null unique,
  is_aktief boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.voertuie (
  id uuid primary key default gen_random_uuid(),
  naam text not null unique,
  tipe text not null,
  tipe_meet_eenheid public.tipe_meet_eenheid not null,
  is_aktief boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.take (
  id uuid primary key default gen_random_uuid(),
  beskrywing text not null unique,
  is_sars_toelaatbaar boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.transaksies (
  id uuid primary key default gen_random_uuid(),
  client_ref uuid not null unique,
  voertuig_id uuid not null references public.voertuie(id),
  taak_id uuid not null references public.take(id),
  gebruiker_id uuid not null references public.gebruikers(id),
  datum_tyd timestamptz not null,
  liters_in numeric(12,3) not null check (liters_in > 0),
  odometer_lesing numeric(14,2) not null check (odometer_lesing >= 0),
  is_gesinkroniseer boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_transaksies_voertuig_datum
  on public.transaksies(voertuig_id, datum_tyd desc);

create table if not exists public.hoof_tenk_besendings (
  id uuid primary key default gen_random_uuid(),
  datum date not null,
  liters_ontvang numeric(12,3) not null check (liters_ontvang > 0),
  rand_per_liter numeric(12,4) not null check (rand_per_liter > 0),
  created_by uuid not null references public.gebruikers(id),
  created_at timestamptz not null default now()
);

create table if not exists public.hoof_tenk_lesings (
  id uuid primary key default gen_random_uuid(),
  maand_jaar date not null unique,
  pomp_begin_lesing numeric(14,2) not null,
  pomp_eind_lesing numeric(14,2) not null,
  created_by uuid not null references public.gebruikers(id),
  created_at timestamptz not null default now(),
  constraint chk_lesing_orde check (pomp_eind_lesing >= pomp_begin_lesing)
);

create or replace function public.validate_monotonic_reading()
returns trigger
language plpgsql
as $$
declare
  previous_reading numeric(14,2);
begin
  select t.odometer_lesing
    into previous_reading
  from public.transaksies t
  where t.voertuig_id = new.voertuig_id
  order by t.datum_tyd desc
  limit 1;

  if previous_reading is not null and new.odometer_lesing <= previous_reading then
    raise exception 'Nuwe lesing (%) moet groter wees as vorige lesing (%) vir voertuig %',
      new.odometer_lesing, previous_reading, new.voertuig_id;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_monotonic_reading on public.transaksies;
create trigger trg_validate_monotonic_reading
before insert on public.transaksies
for each row
execute function public.validate_monotonic_reading();
