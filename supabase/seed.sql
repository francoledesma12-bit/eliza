-- Catálogo de Eliza (empresa ficticia). Stock chico a propósito: en la demo se agota en vivo.
insert into eliza_productos (nombre, categoria, descripcion, precio_lista, costo, stock, foto) values
('Pulso Run Buds', 'Auriculares', 'Auriculares inalámbricos deportivos, resistentes al sudor, gancho para la oreja, 10 h de batería. Ideales para correr y el gimnasio.', 89000, 52000, 6, '🎧'),
('Silencio Pro ANC', 'Auriculares', 'Auriculares de vincha con cancelación activa de ruido, 40 h de batería. Para viajar, estudiar o trabajar concentrado.', 189000, 118000, 3, '🎧'),
('Bajo Cero Mini', 'Parlantes', 'Parlante bluetooth chico y sumergible, cabe en la mano. Para la pileta, la playa o la bici.', 69000, 39000, 5, '🔊'),
('Bajo Cero Fiesta', 'Parlantes', 'Parlante grande con luces y 24 h de batería. El alma de la previa y las juntadas.', 249000, 160000, 1, '🔊'),
('Orbita Watch S', 'Relojes', 'Reloj inteligente con GPS, ritmo cardíaco y monitoreo de sueño. Para entrenar y cuidarse.', 159000, 98000, 4, '⌚'),
('Orbita Band', 'Relojes', 'Pulsera de actividad liviana: pasos, sueño y notificaciones. Una semana de batería.', 49000, 27000, 8, '⌚'),
('Teclado Clack 75', 'Computación', 'Teclado mecánico compacto con luces, conexión inalámbrica. Para programar y jugar.', 119000, 72000, 3, '⌨️'),
('Mouse Vuelo', 'Computación', 'Mouse inalámbrico ergonómico y silencioso, recargable. Para la oficina y el home office.', 39000, 21000, 10, '🖱️'),
('Pantalla Lumen 27', 'Computación', 'Monitor de 27 pulgadas, colores reales y 144 Hz. Para diseñar, trabajar con dos ventanas o jugar.', 389000, 260000, 2, '🖥️'),
('Cargador Rayo 65W', 'Accesorios', 'Cargador rápido de 65W con tres puertos: carga celular, tablet y notebook a la vez.', 45000, 24000, 12, '⚡'),
('Power Bank Reserva', 'Accesorios', 'Batería externa de 20.000 mAh con carga rápida. Dos cargas completas de celular para el viaje.', 59000, 33000, 7, '🔋'),
('Cámara Ojo 4K', 'Hogar', 'Cámara de seguridad wifi 4K con visión nocturna y aviso al celular. Para cuidar la casa o el local.', 99000, 61000, 4, '📷');

insert into eliza_eventos (tipo, canal, detalle) values ('inicio', 'sistema', '{"nota":"Eliza abrió sus puertas"}');
