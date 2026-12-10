-- El núcleo reacciona solo: alertas de stock, reposición automática, equipo con permisos y archivos.
create extension if not exists pg_cron;

-- 1) Disparador: cuando un producto llega a 1 o a 0, el núcleo lo anota y todas las pantallas se enteran.
create or replace function eliza_alerta_stock() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.stock < old.stock and new.stock in (0, 1) then
    insert into eliza_eventos(tipo, canal, detalle)
      values ('alerta', 'nucleo', jsonb_build_object('producto', new.nombre, 'stock', new.stock,
        'texto', case new.stock when 0 then 'Se agotó: Ariana ya ofrece alternativas y se pidió reposición'
                                  else 'Queda 1 unidad' end));
  end if;
  return new;
end $$;
drop trigger if exists eliza_alerta_stock on eliza_productos;
create trigger eliza_alerta_stock after update of stock on eliza_productos for each row execute function eliza_alerta_stock();

-- 2) Tarea programada (pg_cron): cada minuto el "proveedor" repone lo agotado hace más de 2 minutos.
create or replace function eliza_reponer() returns void language plpgsql security definer set search_path = public as $$
declare p record;
begin
  for p in select pr.id, pr.nombre from eliza_productos pr
           where pr.stock = 0 and not exists (
             select 1 from eliza_eventos e where e.tipo = 'venta' and e.detalle->>'producto' = pr.nombre and e.creado > now() - interval '2 minutes')
  loop
    update eliza_productos set stock = 3 where id = p.id;
    insert into eliza_eventos(tipo, canal, detalle) values ('reposicion', 'nucleo', jsonb_build_object('producto', p.nombre, 'stock', 3));
  end loop;
end $$;
select cron.unschedule('eliza-reponer') where exists (select 1 from cron.job where jobname = 'eliza-reponer');
select cron.schedule('eliza-reponer', '* * * * *', 'select eliza_reponer()');

-- 3) Equipo: quien inicia sesión puede marcar pedidos (Auth + reglas por fila).
create table if not exists eliza_equipo (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text, rol text not null default 'deposito', creado timestamptz default now()
);
alter table eliza_equipo enable row level security;
create policy "ver mi ficha" on eliza_equipo for select using (auth.uid() = user_id);
create or replace function eliza_alta_equipo() returns trigger language plpgsql security definer set search_path = public as $$
begin insert into eliza_equipo(user_id, email) values (new.id, new.email) on conflict do nothing; return new; end $$;
drop trigger if exists eliza_alta_equipo on auth.users;
create trigger eliza_alta_equipo after insert on auth.users for each row execute function eliza_alta_equipo();

create policy "equipo marca pedidos" on eliza_pedidos for update to authenticated
  using (exists (select 1 from eliza_equipo e where e.user_id = auth.uid()))
  with check (estado in ('preparar', 'listo', 'entregado'));
create or replace function eliza_pedido_estado() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.estado <> old.estado then
    insert into eliza_eventos(tipo, canal, cliente, detalle)
      values ('estado', 'deposito', new.cliente, jsonb_build_object('pedido', new.id, 'producto', new.producto, 'estado', new.estado));
  end if;
  return new;
end $$;
drop trigger if exists eliza_pedido_estado on eliza_pedidos;
create trigger eliza_pedido_estado after update of estado on eliza_pedidos for each row execute function eliza_pedido_estado();

-- 4) Storage: fotos de productos (públicas) y comprobantes (privados, solo el equipo).
insert into storage.buckets (id, name, public) values ('productos', 'productos', true) on conflict do nothing;
insert into storage.buckets (id, name, public) values ('comprobantes', 'comprobantes', false) on conflict do nothing;
create policy "fotos publicas" on storage.objects for select using (bucket_id = 'productos');
create policy "equipo sube comprobantes" on storage.objects for insert to authenticated with check (bucket_id = 'comprobantes');
create policy "equipo ve comprobantes" on storage.objects for select to authenticated using (bucket_id = 'comprobantes');

alter publication supabase_realtime add table eliza_equipo;
