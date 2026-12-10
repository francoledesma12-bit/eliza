alter table eliza_productos add column if not exists foto_url text;
update eliza_productos set foto_url = case nombre
  when 'Pulso Run Buds' then 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=640&q=80'
  when 'Silencio Pro ANC' then 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=640&q=80'
  when 'Bajo Cero Mini' then 'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=640&q=80'
  when 'Bajo Cero Fiesta' then 'https://images.unsplash.com/photo-1545454675-3531b543be5d?w=640&q=80'
  when 'Orbita Watch S' then 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=640&q=80'
  when 'Orbita Band' then 'https://images.unsplash.com/photo-1575311373937-040b8e1fd5b6?w=640&q=80'
  when 'Teclado Clack 75' then 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=640&q=80'
  when 'Mouse Vuelo' then 'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=640&q=80'
  when 'Pantalla Lumen 27' then 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?w=640&q=80'
  when 'Cargador Rayo 65W' then 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?w=640&q=80'
  when 'Power Bank Reserva' then 'https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?w=640&q=80'
  when 'Cámara Ojo 4K' then 'https://images.unsplash.com/photo-1564466809058-bf4114d55352?w=640&q=80'
  else foto_url end;
