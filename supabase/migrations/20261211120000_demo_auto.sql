-- MODO DEMO · agregado DESPUÉS del cierre del hackathon (quedamos finalistas 🥉).
-- Motivo: la demo debe girar 24/7 sin nadie presente. El concepto humano-aprueba sigue
-- intacto: cada tarea queda 'solicitado' y visible unos minutos; luego la aprueba
-- "el equipo de la demo" automáticamente, dejándolo anotado en el registro.
-- El proyecto evaluado es el del minuto 90; esto está fuera de competencia.

create or replace function eliza_demo_aprobar() returns void language plpgsql security definer as $$
declare t record;
begin
  for t in
    select * from eliza_tareas
    where estado = 'solicitado' and creado < now() - interval '6 minutes'
    order by creado
    limit 8
    for update skip locked
  loop
    if t.tipo = 'transferencia' then
      update eliza_productos set stock = stock + (t.detalle->>'cantidad')::int,
        stock_deposito = greatest(0, stock_deposito - (t.detalle->>'cantidad')::int)
        where id = (t.detalle->>'producto_id')::bigint;
      insert into eliza_eventos (tipo, canal, detalle) values ('transferencia', 'nucleo',
        jsonb_build_object('texto', 'Transferencia hecha: ' || (t.detalle->>'cantidad') || ' u. de ' || (t.detalle->>'producto') || ' llegaron al local · aprobada en modo demo'));
    elsif t.tipo = 'reposicion' then
      update eliza_productos set stock = stock + 3, stock_deposito = stock_deposito + 2
        where id = (t.detalle->>'producto_id')::bigint;
      insert into eliza_eventos (tipo, canal, detalle) values ('reposicion', 'nucleo',
        jsonb_build_object('producto', t.detalle->>'producto', 'stock', 3));
    else
      insert into eliza_eventos (tipo, canal, detalle) values ('estado', 'nucleo',
        jsonb_build_object('texto', 'Tarea atendida por el equipo (modo demo): ' || coalesce(t.detalle->>'texto', t.tipo)));
    end if;
    update eliza_tareas set estado = 'hecho', resuelto = now() where id = t.id;
  end loop;
end $$;

select cron.schedule('eliza-demo-aprobar', '*/2 * * * *', $$select eliza_demo_aprobar()$$);
