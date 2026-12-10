-- Eliza: el núcleo de datos de la demo. Una sola fuente de verdad para tienda, Ariana, depósito y tablero.
create extension if not exists vector;

create table if not exists eliza_productos (
  id bigint generated always as identity primary key,
  nombre text not null,
  categoria text not null,
  descripcion text not null,
  precio_lista numeric not null,
  costo numeric not null,
  stock int not null default 0,
  foto text,
  embedding vector(384)
);

create table if not exists eliza_eventos (
  id bigint generated always as identity primary key,
  creado timestamptz not null default now(),
  tipo text not null,            -- campana | visita | mensaje | respuesta | derivacion | venta | pedido
  canal text,                    -- web | chat | whatsapp
  cliente text,
  detalle jsonb not null default '{}'::jsonb
);

create table if not exists eliza_pedidos (
  id bigint generated always as identity primary key,
  creado timestamptz not null default now(),
  producto_id bigint references eliza_productos(id),
  producto text not null,
  cantidad int not null default 1,
  total numeric not null,
  forma_pago text not null,
  cliente text,
  canal text not null,
  estado text not null default 'preparar'   -- preparar | listo | entregado
);

create table if not exists eliza_mensajes (
  id bigint generated always as identity primary key,
  creado timestamptz not null default now(),
  conversacion text not null,
  rol text not null,             -- cliente | ariana | vendedor
  texto text not null,
  meta jsonb not null default '{}'::jsonb
);

-- Comprar es atómico: descuenta stock y crea el pedido en un solo paso. Si no hay stock, no vende.
create or replace function eliza_comprar(p_producto bigint, p_forma_pago text, p_cliente text, p_canal text)
returns eliza_pedidos language plpgsql security definer set search_path = public as $$
declare pr eliza_productos; ped eliza_pedidos; monto numeric;
begin
  update eliza_productos set stock = stock - 1 where id = p_producto and stock > 0 returning * into pr;
  if pr.id is null then raise exception 'sin_stock'; end if;
  monto := case p_forma_pago when 'contado' then ceil(pr.precio_lista * 0.95 / 100) * 100
                             else ceil(pr.precio_lista * 1.4493 / 12 / 100) * 100 * 12 end;
  insert into eliza_pedidos(producto_id, producto, total, forma_pago, cliente, canal)
    values (pr.id, pr.nombre, monto, p_forma_pago, p_cliente, p_canal) returning * into ped;
  insert into eliza_eventos(tipo, canal, cliente, detalle)
    values ('venta', p_canal, p_cliente, jsonb_build_object('producto', pr.nombre, 'total', monto, 'quedan', pr.stock));
  return ped;
end $$;

-- Búsqueda por significado (la usa Ariana).
create or replace function eliza_buscar(p_embedding vector(384), p_limite int default 5)
returns table(id bigint, nombre text, categoria text, descripcion text, precio_lista numeric, stock int, similitud float)
language sql stable as $$
  select id, nombre, categoria, descripcion, precio_lista, stock, 1 - (embedding <=> p_embedding)
  from eliza_productos where embedding is not null
  order by embedding <=> p_embedding limit p_limite
$$;

-- Lectura pública (es una demo), escritura solo por las funciones.
alter table eliza_productos enable row level security;
alter table eliza_eventos enable row level security;
alter table eliza_pedidos enable row level security;
alter table eliza_mensajes enable row level security;
create policy "leer productos" on eliza_productos for select using (true);
create policy "leer eventos" on eliza_eventos for select using (true);
create policy "leer pedidos" on eliza_pedidos for select using (true);
create policy "leer mensajes" on eliza_mensajes for select using (true);
create policy "registrar visita" on eliza_eventos for insert with check (tipo in ('visita'));
grant execute on function eliza_comprar(bigint, text, text, text) to anon, authenticated;

-- Tiempo real: todas las pantallas se enteran al instante.
alter publication supabase_realtime add table eliza_productos, eliza_eventos, eliza_pedidos, eliza_mensajes;
