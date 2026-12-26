-- TARANA TALKS: the words of the achievement section on the homepage, editable under Pages. Run once.
insert into public.pages (id, slug, title, details) values ('5a3c0f1e-6d0b-4c55-9a51-0c1d5b7e1a05', 'achievement', 'Students Taught in the Last 2 Years',
  '{"on":true,"number":"1,000+","text":"Helping aspiring musicians find their rhythm, build their skills and grow through the joy of music.","stats":[]}') on conflict (slug) do nothing;
