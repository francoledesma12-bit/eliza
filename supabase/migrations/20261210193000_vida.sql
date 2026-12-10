-- La vida del negocio: la campaña gasta su presupuesto, caen clientes, pedidos avanzan con seguimiento
create or replace function eliza_vida() returns void language plpgsql security definer as $$
declare
  gastado int; gasto int; p record; ped record; n text;
  nombres text[] := array['Vale','Rama','Pato','Flor','Gon','Mica','Santi','Agus','Belu','Maxi','Cami','Lean'];
begin
  -- Si hay campaña activa (última hora) y queda presupuesto, se gasta y caen visitas
  if exists (select 1 from eliza_eventos where tipo = 'campana' and creado > now() - interval '60 minutes') then
    gastado := coalesce((select sum((detalle->>'gasto')::int) from eliza_eventos where tipo = 'gasto' and creado > now() - interval '60 minutes'), 0);
    if gastado < 5000 then
      gasto := least(40 + floor(random() * 140)::int, 5000 - gastado);
      insert into eliza_eventos (tipo, canal, detalle)
      values ('gasto', 'publicidad', jsonb_build_object('gasto', gasto, 'restante', 5000 - gastado - gasto));
      for i in 1..(2 + floor(random() * 5)::int) loop
        insert into eliza_eventos (tipo, canal, detalle) values ('visita', 'publicidad', '{"origen":"publicidad"}');
      end loop;
      -- A veces, una compra: contado, cuotas o seña del 10%
      if random() < 0.65 then
        select * into p from eliza_productos where stock > 0 order by random() limit 1;
        if found then
          n := nombres[1 + floor(random() * array_length(nombres, 1))::int];
          perform eliza_comprar(p.id, (array['contado','cuotas','seña 10%'])[1 + floor(random() * 3)::int], n, (array['web','whatsapp'])[1 + floor(random() * 2)::int]);
        end if;
      end if;
    end if;
  end if;
  -- Seguimiento: los pedidos avanzan solos como en un depósito real
  select * into ped from eliza_pedidos where estado = 'preparar' and creado < now() - interval '2 minutes' order by id limit 1;
  if found then update eliza_pedidos set estado = 'listo' where id = ped.id; end if;
  select * into ped from eliza_pedidos where estado = 'listo' and creado < now() - interval '4 minutes' order by id limit 1;
  if found then update eliza_pedidos set estado = 'entregado' where id = ped.id; end if;
end $$;
select cron.schedule('eliza-vida', '* * * * *', 'select eliza_vida()');
