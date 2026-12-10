-- 24/7: aun sin campaña el negocio respira (menos seguido, como la vida real)
create or replace function eliza_organico() returns void language plpgsql security definer as $$
declare p record; n text;
  nombres text[] := array['Vale','Rama','Pato','Flor','Gon','Mica','Santi','Agus','Belu','Maxi','Cami','Lean'];
begin
  if exists (select 1 from eliza_eventos where tipo = 'campana' and creado > now() - interval '60 minutes') then return; end if;
  if random() < 0.5 then
    insert into eliza_eventos (tipo, canal, detalle) values ('visita', 'web', '{"origen":"organico"}');
  end if;
  if random() < 0.18 then
    select * into p from eliza_productos where stock > 0 order by random() limit 1;
    if found then
      n := nombres[1 + floor(random() * array_length(nombres, 1))::int];
      perform eliza_comprar(p.id, (array['contado','cuotas','seña 10%'])[1 + floor(random() * 3)::int], n, 'web');
    end if;
  end if;
end $$;
select cron.schedule('eliza-organico', '* * * * *', 'select eliza_organico()');
