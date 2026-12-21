-- Forhåndsvisningsbilde for oppskriften (hentes av appen fra oppskriftssidens og:image).
-- Kolonnen arver tabellens eksisterende GRANT-er og RLS-regler.
alter table public.meals
  add column image_url text
  constraint meals_image_url_check check (image_url ~ '^https?://\S+$' and length(image_url) <= 2000);
