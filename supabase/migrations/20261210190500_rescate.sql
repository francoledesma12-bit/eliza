-- Rescate de clientes que preguntaron y no compraron (como la campaña real de recontacto)
create or replace function eliza_rescatar() returns void language plpgsql security definer as $$
declare c record; n int := 0;
begin
  for c in
    select m.conversacion, max(m.creado) as ultimo
    from eliza_mensajes m
    group by m.conversacion
    having max(m.creado) < now() - interval '3 minutes'
       and max(m.creado) > now() - interval '30 minutes'
       and not exists (select 1 from eliza_mensajes x where x.conversacion = m.conversacion and x.rol = 'ariana' and x.meta->>'rescate' = '1')
       and exists (select 1 from eliza_mensajes x where x.conversacion = m.conversacion and x.rol = 'cliente')
    limit 5
  loop
    insert into eliza_mensajes (conversacion, rol, texto, meta)
    values (c.conversacion, 'ariana', '¡Hola de nuevo! 👋 Quedé pensando en lo que buscabas. Si querés te reservo una unidad antes de que se agote, avisame 😊', jsonb_build_object('rescate', '1'));
    insert into eliza_eventos (tipo, canal, cliente, detalle)
    values ('rescate', 'web', left(c.conversacion, 8), jsonb_build_object('texto', 'Ariana salió a buscar a un cliente que no compró'));
    n := n + 1;
  end loop;
end $$;
select cron.schedule('eliza-rescate', '* * * * *', 'select eliza_rescatar()');
