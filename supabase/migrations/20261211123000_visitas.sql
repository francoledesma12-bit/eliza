-- CONTADOR DE VISITAS · agregado DESPUÉS del cierre del hackathon (fuera de competencia).
-- Solo anota que alguien abrió la página y cuándo. No guarda IP, nombre ni nada personal.

create table if not exists eliza_visitas (
  id bigserial primary key,
  creado timestamptz not null default now(),
  nuevo boolean not null default true,
  idioma text
);

alter table eliza_visitas enable row level security;

drop policy if exists "cualquiera anota su visita" on eliza_visitas;
create policy "cualquiera anota su visita" on eliza_visitas
  for insert to anon, authenticated with check (true);

create or replace function eliza_contar_visitas() returns json
language sql security definer stable as $$
  select json_build_object(
    'visitas', count(*),
    'personas', count(*) filter (where nuevo),
    'ultimas_24h', count(*) filter (where creado > now() - interval '24 hours'),
    'ultima', max(creado)
  ) from eliza_visitas;
$$;

grant execute on function eliza_contar_visitas() to anon, authenticated;
