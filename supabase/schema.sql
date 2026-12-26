-- Kraak de kluis: database
-- Plak dit volledige bestand één keer in Supabase › SQL Editor › New query en klik op Run.
-- Het mag gerust opnieuw uitgevoerd worden: bestaande gegevens blijven staan.

-- ---------------------------------------------------------------------------
-- Profielen: één rij per account (wordt automatisch gemaakt bij een nieuw account)
-- ---------------------------------------------------------------------------
create table if not exists public.profielen (
  id uuid primary key references auth.users (id) on delete cascade,
  rol text not null default 'speler' check (rol in ('speler', 'beheerder')),
  weergavenaam text,
  niveau text not null default 'basis' check (niveau in ('basis', 'verdieping')),
  thema text not null default 'goud',
  begeleider text not null default 'vrouw' check (begeleider in ('vrouw', 'man')),
  begeleider_naam text,
  onboarding_klaar boolean not null default false,
  aangemaakt timestamptz not null default now()
);

-- Voortgang per level
create table if not exists public.voortgang (
  speler uuid not null references public.profielen (id) on delete cascade,
  level int not null check (level between 0 and 17),
  sterren int not null default 0 check (sterren between 0 and 3),
  basis_juist int not null default 0,
  basis_totaal int not null default 0,
  extra_juist int not null default 0,
  extra_totaal int not null default 0,
  herhalingen int not null default 0,
  afgewerkt boolean not null default false,
  afgewerkt_op timestamptz,
  bijgewerkt timestamptz not null default now(),
  primary key (speler, level)
);

-- Elk gegeven antwoord (voor de beheerder en de terugblik)
create table if not exists public.antwoorden (
  id bigint generated always as identity primary key,
  speler uuid not null references public.profielen (id) on delete cascade,
  level int not null,
  vraag text not null,
  soort text not null check (soort in ('basis', 'extra', 'herkansing', 'opwarmer', 'terugblik')),
  gekozen text,
  juist boolean,
  tijd timestamptz not null default now()
);

-- De geheime code: 16 getallen per speler
create table if not exists public.code (
  speler uuid not null references public.profielen (id) on delete cascade,
  level int not null check (level between 1 and 16),
  getal int not null check (getal between 0 and 99),
  gekraakt boolean not null default false,
  primary key (speler, level)
);

-- ---------------------------------------------------------------------------
-- Automatisch: profiel en code bij een nieuw account
-- ---------------------------------------------------------------------------
-- Een nieuwe code: 16 getallen van 10 tot 99, elk minstens 25 stappen op het wiel (rond, 0 tot 99)
-- van het vorige getal (level 1: van 0), en geen getal twee keer.
create or replace function public.maak_code(p_speler uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  vorige int := 0; g int; d int; n int;
begin
  for n in 1..16 loop
    loop
      g := floor(random() * 90 + 10)::int;
      d := abs(g - vorige) % 100;
      exit when least(d, 100 - d) >= 25
        and not exists (select 1 from public.code where speler = p_speler and getal = g);
    end loop;
    insert into public.code (speler, level, getal) values (p_speler, n, g) on conflict do nothing;
    vorige := g;
  end loop;
end $$;

create or replace function public.nieuw_account()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profielen (id) values (new.id) on conflict do nothing;
  if not exists (select 1 from public.code where speler = new.id) then
    perform public.maak_code(new.id);
  end if;
  return new;
end $$;

drop trigger if exists bij_nieuw_account on auth.users;
create trigger bij_nieuw_account after insert on auth.users
  for each row execute function public.nieuw_account();

-- Accounts die al bestonden voor dit script, krijgen ook een profiel en een code
insert into public.profielen (id) select id from auth.users on conflict do nothing;
select public.maak_code(u.id) from auth.users u
  where not exists (select 1 from public.code c where c.speler = u.id);

-- ---------------------------------------------------------------------------
-- Rechten
-- ---------------------------------------------------------------------------
create or replace function public.is_beheerder()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profielen where id = auth.uid() and rol = 'beheerder');
$$;

alter table public.profielen enable row level security;
alter table public.voortgang enable row level security;
alter table public.antwoorden enable row level security;
alter table public.code enable row level security;

drop policy if exists profiel_lezen on public.profielen;
create policy profiel_lezen on public.profielen for select
  using (id = auth.uid() or public.is_beheerder());
drop policy if exists profiel_wijzigen on public.profielen;
create policy profiel_wijzigen on public.profielen for update
  using (id = auth.uid()) with check (id = auth.uid());

-- Een speler kan zijn eigen rol en niveau niet wijzigen
revoke update on public.profielen from authenticated, anon;
grant select on public.profielen to authenticated;
grant update (thema, begeleider, begeleider_naam, onboarding_klaar) on public.profielen to authenticated;

drop policy if exists voortgang_lezen on public.voortgang;
create policy voortgang_lezen on public.voortgang for select
  using (speler = auth.uid() or public.is_beheerder());
drop policy if exists voortgang_schrijven on public.voortgang;
create policy voortgang_schrijven on public.voortgang for insert with check (speler = auth.uid());
drop policy if exists voortgang_bijwerken on public.voortgang;
create policy voortgang_bijwerken on public.voortgang for update
  using (speler = auth.uid()) with check (speler = auth.uid());
grant select, insert, update on public.voortgang to authenticated;

drop policy if exists antwoord_lezen on public.antwoorden;
create policy antwoord_lezen on public.antwoorden for select
  using (speler = auth.uid() or public.is_beheerder());
drop policy if exists antwoord_schrijven on public.antwoorden;
create policy antwoord_schrijven on public.antwoorden for insert with check (speler = auth.uid());
grant select, insert on public.antwoorden to authenticated;

-- Een getal is pas zichtbaar als het level afgewerkt is (de beheerder ziet alles)
drop policy if exists code_lezen on public.code;
create policy code_lezen on public.code for select using (
  public.is_beheerder() or (
    speler = auth.uid() and exists (
      select 1 from public.voortgang v
      where v.speler = code.speler and v.level = code.level and v.afgewerkt
    )
  )
);
drop policy if exists code_kraken on public.code;
create policy code_kraken on public.code for update using (
  speler = auth.uid() and exists (
    select 1 from public.voortgang v
    where v.speler = code.speler and v.level = code.level and v.afgewerkt
  )
) with check (speler = auth.uid());
revoke update on public.code from authenticated, anon;
grant select on public.code to authenticated;
grant update (gekraakt) on public.code to authenticated;

-- De beheerder zet het niveau van een speler
create or replace function public.zet_niveau(p_speler uuid, p_niveau text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_beheerder() then raise exception 'Alleen voor de beheerder'; end if;
  if p_niveau not in ('basis', 'verdieping') then raise exception 'Onbekend niveau'; end if;
  update public.profielen set niveau = p_niveau where id = p_speler;
end $$;

-- De beheerder geeft een speler een herkenbare naam (bv. Dochter)
create or replace function public.zet_weergavenaam(p_speler uuid, p_naam text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_beheerder() then raise exception 'Alleen voor de beheerder'; end if;
  update public.profielen set weergavenaam = left(p_naam, 40) where id = p_speler;
end $$;

revoke execute on function public.zet_niveau(uuid, text) from anon;
revoke execute on function public.zet_weergavenaam(uuid, text) from anon;
grant execute on function public.zet_niveau(uuid, text) to authenticated;
grant execute on function public.zet_weergavenaam(uuid, text) to authenticated;
