-- 0048: mandatory Seller WhatsApp verification.
-- Source-only until migration history is reconciled and explicitly approved.
alter table public.users
  add column if not exists whatsapp_verified_at timestamptz,
  add column if not exists whatsapp_verified_phone text;

create table if not exists public.seller_whatsapp_otps (
  user_id uuid primary key references public.users(id) on delete cascade,
  phone_e164 text not null,
  otp_hash text not null,
  expires_at timestamptz not null,
  sent_at timestamptz not null default now(),
  hourly_window_started_at timestamptz not null default now(),
  hourly_send_count integer not null default 1 check (hourly_send_count between 1 and 5),
  attempts integer not null default 0 check (attempts between 0 and 5),
  created_at timestamptz not null default now()
);

alter table public.seller_whatsapp_otps enable row level security;
revoke all on public.seller_whatsapp_otps from public, anon, authenticated;
grant select, insert, update, delete on public.seller_whatsapp_otps to exgarasi_app;


-- The runtime role does not bypass RLS. OTP records must be private to the
-- authenticated owner even though the application server performs the queries.
drop policy if exists seller_whatsapp_otps_owner_select on public.seller_whatsapp_otps;
create policy seller_whatsapp_otps_owner_select
  on public.seller_whatsapp_otps for select to exgarasi_app
  using (user_id = public.app_current_user_id());
drop policy if exists seller_whatsapp_otps_owner_insert on public.seller_whatsapp_otps;
create policy seller_whatsapp_otps_owner_insert
  on public.seller_whatsapp_otps for insert to exgarasi_app
  with check (user_id = public.app_current_user_id());
drop policy if exists seller_whatsapp_otps_owner_update on public.seller_whatsapp_otps;
create policy seller_whatsapp_otps_owner_update
  on public.seller_whatsapp_otps for update to exgarasi_app
  using (user_id = public.app_current_user_id())
  with check (user_id = public.app_current_user_id());
drop policy if exists seller_whatsapp_otps_owner_delete on public.seller_whatsapp_otps;
create policy seller_whatsapp_otps_owner_delete
  on public.seller_whatsapp_otps for delete to exgarasi_app
  using (user_id = public.app_current_user_id());

create or replace function public.enforce_seller_whatsapp_before_approval()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  owner_phone text;
  verified_at timestamptz;
  verified_phone text;
  normalized_owner_phone text;
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    select u.phone, u.whatsapp_verified_at, u.whatsapp_verified_phone
      into owner_phone, verified_at, verified_phone
    from public.stores s
    join public.users u on u.id = s.owner_user_id
    where s.id = new.store_id
    for update of u;
    if not found then raise exception 'SELLER_OWNER_NOT_FOUND'; end if;
    if owner_phone is not null then
      normalized_owner_phone := case
        when regexp_replace(owner_phone, '[^0-9]', '', 'g') ~ '^08[0-9]{8,11}
  end if;
  return new;
end;
$$;

drop trigger if exists seller_whatsapp_required_before_approval on public.seller_verifications;
create trigger seller_whatsapp_required_before_approval
before update of status on public.seller_verifications
for each row execute function public.enforce_seller_whatsapp_before_approval();

          then '+62' || substr(regexp_replace(owner_phone, '[^0-9]', '', 'g'), 2)
        when regexp_replace(owner_phone, '[^0-9]', '', 'g') ~ '^628[0-9]{8,11}
  end if;
  return new;
end;
$$;

drop trigger if exists seller_whatsapp_required_before_approval on public.seller_verifications;
create trigger seller_whatsapp_required_before_approval
before update of status on public.seller_verifications
for each row execute function public.enforce_seller_whatsapp_before_approval();

          then '+' || regexp_replace(owner_phone, '[^0-9]', '', 'g')
        when regexp_replace(owner_phone, '[^0-9]', '', 'g') ~ '^8[0-9]{8,11}
  end if;
  return new;
end;
$$;

drop trigger if exists seller_whatsapp_required_before_approval on public.seller_verifications;
create trigger seller_whatsapp_required_before_approval
before update of status on public.seller_verifications
for each row execute function public.enforce_seller_whatsapp_before_approval();

          then '+62' || regexp_replace(owner_phone, '[^0-9]', '', 'g')
        else null
      end;
    end if;
    if verified_at is null or normalized_owner_phone is null
      or verified_phone is distinct from normalized_owner_phone then
      raise exception 'SELLER_WHATSAPP_NOT_VERIFIED';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists seller_whatsapp_required_before_approval on public.seller_verifications;
create trigger seller_whatsapp_required_before_approval
before update of status on public.seller_verifications
for each row execute function public.enforce_seller_whatsapp_before_approval();
