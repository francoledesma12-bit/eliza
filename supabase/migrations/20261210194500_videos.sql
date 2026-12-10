alter table eliza_productos add column if not exists video_url text;
update eliza_productos set video_url = case nombre
  when 'Silencio Pro ANC' then 'https://assets.mixkit.co/active_storage/video_items/99899/1717706085/99899-video-720.mp4'
  when 'Bajo Cero Fiesta' then 'https://assets.mixkit.co/videos/51772/51772-720.mp4'
  when 'Pulso Run Buds' then 'https://assets.mixkit.co/videos/51134/51134-720.mp4'
  else video_url end;
