-- Kraak de kluis: de 16 getallen van de kluis verder uit elkaar.
-- Regel: elk getal ligt op het wiel (0 tot 99, rond) minstens 25 stappen van het vorige getal
-- (level 1: van 0), en geen getal komt twee keer voor. Al gekraakte getallen blijven zoals ze zijn.
-- Eén keer uitvoeren in Supabase: SQL Editor › New query › plakken › Run.

-- 1. Voor nieuwe accounts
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

-- 2. Bestaande codes: de getallen die nog niet gekraakt zijn, opnieuw trekken
do $$
declare
  sp uuid; r record; vorige int; g int; d int;
begin
  for sp in select distinct speler from public.code loop
    vorige := 0;
    for r in select level, getal, gekraakt from public.code where speler = sp order by level loop
      if r.gekraakt then
        vorige := r.getal;
      else
        loop
          g := floor(random() * 90 + 10)::int;
          d := abs(g - vorige) % 100;
          exit when least(d, 100 - d) >= 25
            and not exists (select 1 from public.code where speler = sp and level < r.level and getal = g);
        end loop;
        update public.code set getal = g where speler = sp and level = r.level;
        vorige := g;
      end if;
    end loop;
  end loop;
end $$;

-- 3. Controle (toont geen getallen): moet 0 zijn
select count(*) as te_dicht_bij_elkaar
from (
  select gekraakt, getal, coalesce(lag(getal) over (partition by speler order by level), 0) as vorige
  from public.code
) t
where not gekraakt and least(abs(getal - vorige) % 100, 100 - abs(getal - vorige) % 100) < 25;
