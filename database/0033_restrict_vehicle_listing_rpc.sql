-- EXGARASI migration 0033: close default Supabase Data API grants on vehicle listing RPC.
REVOKE ALL ON FUNCTION public.create_seller_vehicle_listing(uuid,text,text,text,text,text,bigint,text,integer,jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_seller_vehicle_listing(uuid,text,text,text,text,text,bigint,text,integer,jsonb)
  TO exgarasi_app;
