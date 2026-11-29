-- EXGARASI migration 0032: public listing image delivery; uploads remain server-authorized.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('listing-images','listing-images',true,8388608,ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public=true,
  file_size_limit=8388608,
  allowed_mime_types=ARRAY['image/jpeg','image/png','image/webp'];
