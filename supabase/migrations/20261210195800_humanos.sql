-- Lo que pide humano queda SOLICITADO: nada se hace solo si requiere una persona
alter table eliza_productos add column if not exists stock_deposito int not null default 4;

create table if not exists eliza_tareas (
  id bigint generated always as identity primary key,
  tipo text not null,
  detalle jsonb default '{}'::jsonb,
  estado text not null default 'solicitado',
  creado timestamptz default now(),
  resuelto timestamptz
);
alter table eliza_tareas enable row level security;
create policy "tareas lee todos" on eliza_tareas for select using (true);
alter publication supabase_realtime add table eliza_tareas;

-- La reposición YA NO repone sola: solicita transferencia desde el depósito central o compra
select cron.unschedule('eliza-reponer');
create or replace function eliza_reponer() returns void language plpgsql security definer as $$
declare p record; c int;
begin
  for p in select * from eliza_productos where stock = 0 loop
    if not exists (select 1 from eliza_tareas t where t.estado = 'solicitado' and t.detalle->>'producto_id' = p.id::text) then
      if p.stock_deposito > 0 then
        c := least(3, p.stock_deposito);
        insert into eliza_tareas (tipo, detalle) values ('transferencia', jsonb_build_object(
          'producto_id', p.id, 'producto', p.nombre, 'cantidad', c,
          'texto', 'Transferir ' || c || ' u. de ' || p.nombre || ' del depósito central al local'));
        insert into eliza_eventos (tipo, canal, detalle) values ('solicitud', 'nucleo',
          jsonb_build_object('texto', 'Ariana pidió transferencia de ' || p.nombre || ' · espera OK humano'));
      else
        insert into eliza_tareas (tipo, detalle) values ('reposicion', jsonb_build_object(
          'producto_id', p.id, 'producto', p.nombre,
          'texto', 'Comprar más ' || p.nombre || ': sin stock en local ni depósito'));
        insert into eliza_eventos (tipo, canal, detalle) values ('solicitud', 'nucleo',
          jsonb_build_object('texto', 'Ariana pidió comprar ' || p.nombre || ' · espera OK humano'));
      end if;
    end if;
  end loop;
end $$;
select cron.schedule('eliza-reponer', '* * * * *', 'select eliza_reponer()');

-- Seña tomada: queda solicitado cobrar el saldo (eso es de humanos)
create or replace function eliza_tarea_pedido() returns trigger language plpgsql security definer as $$
begin
  if new.forma_pago like 'seña%' then
    insert into eliza_tareas (tipo, detalle) values ('cobro_saldo', jsonb_build_object(
      'pedido', new.id, 'producto', new.producto,
      'texto', 'Cobrar el saldo del pedido #' || new.id || ' (' || new.producto || ') de ' || coalesce(new.cliente, 'cliente')));
    insert into eliza_eventos (tipo, canal, detalle) values ('solicitud', 'nucleo',
      jsonb_build_object('texto', 'Seña tomada en pedido #' || new.id || ': falta cobrar el saldo · humano'));
  end if;
  return new;
end $$;
drop trigger if exists eliza_tarea_pedido on eliza_pedidos;
create trigger eliza_tarea_pedido after insert on eliza_pedidos for each row execute function eliza_tarea_pedido();

-- Cliente derivado: queda solicitado atenderlo
create or replace function eliza_tarea_derivacion() returns trigger language plpgsql security definer as $$
begin
  if new.tipo = 'derivacion' then
    insert into eliza_tareas (tipo, detalle) values ('atencion', jsonb_build_object(
      'texto', 'Atender a ' || coalesce(new.cliente, 'un cliente') || ': ' || coalesce(new.detalle->>'motivo', 'pidió hablar con una persona')));
  end if;
  return new;
end $$;
drop trigger if exists eliza_tarea_derivacion on eliza_eventos;
create trigger eliza_tarea_derivacion after insert on eliza_eventos for each row execute function eliza_tarea_derivacion();

-- Solo el equipo con sesión puede dar el OK; recién ahí se mueve el stock
create or replace function eliza_resolver_tarea(p_tarea bigint) returns void language plpgsql security definer as $$
declare t record;
begin
  if auth.uid() is null then raise exception 'solo_equipo'; end if;
  select * into t from eliza_tareas where id = p_tarea and estado = 'solicitado' for update;
  if not found then return; end if;
  if t.tipo = 'transferencia' then
    update eliza_productos set stock = stock + (t.detalle->>'cantidad')::int,
      stock_deposito = greatest(0, stock_deposito - (t.detalle->>'cantidad')::int)
      where id = (t.detalle->>'producto_id')::bigint;
    insert into eliza_eventos (tipo, canal, detalle) values ('transferencia', 'nucleo',
      jsonb_build_object('texto', 'Transferencia hecha: ' || (t.detalle->>'cantidad') || ' u. de ' || (t.detalle->>'producto') || ' llegaron al local'));
  elsif t.tipo = 'reposicion' then
    update eliza_productos set stock = stock + 3, stock_deposito = stock_deposito + 2
      where id = (t.detalle->>'producto_id')::bigint;
    insert into eliza_eventos (tipo, canal, detalle) values ('reposicion', 'nucleo',
      jsonb_build_object('producto', t.detalle->>'producto', 'stock', 3));
  end if;
  update eliza_tareas set estado = 'hecho', resuelto = now() where id = p_tarea;
end $$;
grant execute on function eliza_resolver_tarea(bigint) to authenticated;
revoke execute on function eliza_resolver_tarea(bigint) from anon;
