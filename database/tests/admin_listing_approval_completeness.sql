-- Isolated database regression for database/0052_admin_listing_approval_completeness.sql.
-- Run after 0051 and 0052 on a disposable, schema-compatible non-production database.
-- The transaction is rolled back; never use this as a Production smoke test.
begin;

do $test$
declare
  admin_id uuid := gen_random_uuid();
  actor_id uuid := gen_random_uuid();
  buyer_id uuid := gen_random_uuid();
  store_id uuid := gen_random_uuid();
  active_category_id uuid := gen_random_uuid();
  inactive_category_id uuid := gen_random_uuid();
  invalid_slug_category_id uuid := gen_random_uuid();
  invalid_slug_child_category_id uuid := gen_random_uuid();
  admin_product_id uuid := gen_random_uuid();
  complete_product_id uuid := gen_random_uuid();
  incomplete_product_id uuid := gen_random_uuid();
  hidden_product_id uuid := gen_random_uuid();
  invalid_slug_product_id uuid := gen_random_uuid();
  invalid_slug_child_product_id uuid := gen_random_uuid();
  no_photo_product_id uuid := gen_random_uuid();
  blank_photo_product_id uuid := gen_random_uuid();
  bad_fields_product_id uuid := gen_random_uuid();
  invalid_sku_product_id uuid := gen_random_uuid();
  long_sku_product_id uuid := gen_random_uuid();
  excessive_stock_product_id uuid := gen_random_uuid();
  rejected_product_id uuid := gen_random_uuid();
  admin_listing_id uuid := gen_random_uuid();
  complete_listing_id uuid := gen_random_uuid();
  incomplete_listing_id uuid := gen_random_uuid();
  hidden_listing_id uuid := gen_random_uuid();
  invalid_slug_listing_id uuid := gen_random_uuid();
  invalid_slug_child_listing_id uuid := gen_random_uuid();
  no_photo_listing_id uuid := gen_random_uuid();
  blank_photo_listing_id uuid := gen_random_uuid();
  bad_fields_listing_id uuid := gen_random_uuid();
  invalid_sku_listing_id uuid := gen_random_uuid();
  long_sku_listing_id uuid := gen_random_uuid();
  excessive_stock_listing_id uuid := gen_random_uuid();
  rejected_listing_id uuid := gen_random_uuid();
  result_decision text;
  audit_count integer;
begin
  insert into public.users (id, email, full_name, status)
  values
    (admin_id, admin_id::text || '@admin-approval-test.invalid', 'Admin QA', 'active'),
    (actor_id, actor_id::text || '@admin-approval-test.invalid', 'Approval QA', 'active'),
    (buyer_id, buyer_id::text || '@admin-approval-test.invalid', 'Unauthorized QA', 'active');
  insert into public.user_roles (user_id, role)
  values (admin_id, 'admin'), (actor_id, 'moderator'), (buyer_id, 'buyer');
  insert into public.stores (id, owner_user_id, slug, name, status)
  values (store_id, buyer_id, 'approval-test-' || replace(store_id::text, '-', ''), 'Approval QA Store', 'active');
  insert into public.categories (id, name, slug, vertical, is_active)
  values
    (active_category_id, 'Approval QA category', 'catalog-approval-' || replace(active_category_id::text, '-', ''), 'automotive', true),
    (inactive_category_id, 'Inactive QA category', 'catalog-inactive-' || replace(inactive_category_id::text, '-', ''), 'automotive', false),
    (invalid_slug_category_id, 'Invalid slug QA category', 'approval-invalid-' || replace(invalid_slug_category_id::text, '-', ''), 'automotive', true);
  insert into public.categories (id, name, slug, vertical, is_active, parent_id)
  values (invalid_slug_child_category_id, 'Invalid slug child QA category', 'child-' || replace(invalid_slug_child_category_id::text, '-', ''), 'automotive', true, invalid_slug_category_id);

  insert into public.products (id, category_id, title, slug, product_type, moderation_status)
  values
    (admin_product_id, active_category_id, 'Admin QA product', 'qa-admin-' || replace(admin_product_id::text, '-', ''), 'other', 'pending'),
    (complete_product_id, active_category_id, 'Complete QA product', 'qa-complete-' || replace(complete_product_id::text, '-', ''), 'other', 'pending'),
    (incomplete_product_id, null, 'Incomplete QA product', 'qa-incomplete-' || replace(incomplete_product_id::text, '-', ''), 'other', 'pending'),
    (hidden_product_id, inactive_category_id, 'Hidden QA product', 'qa-hidden-' || replace(hidden_product_id::text, '-', ''), 'other', 'pending'),
    (invalid_slug_product_id, invalid_slug_category_id, 'Invalid slug QA product', 'qa-invalid-root-' || replace(invalid_slug_product_id::text, '-', ''), 'other', 'pending'),
    (invalid_slug_child_product_id, invalid_slug_child_category_id, 'Invalid slug child QA product', 'qa-invalid-child-root-' || replace(invalid_slug_child_product_id::text, '-', ''), 'other', 'pending'),
    (no_photo_product_id, active_category_id, 'No photo QA product', 'qa-no-photo-' || replace(no_photo_product_id::text, '-', ''), 'other', 'pending'),
    (blank_photo_product_id, active_category_id, 'Blank photo QA product', 'qa-blank-photo-' || replace(blank_photo_product_id::text, '-', ''), 'other', 'pending'),
    (bad_fields_product_id, active_category_id, 'Bad fields QA product', 'qa-bad-fields-' || replace(bad_fields_product_id::text, '-', ''), 'other', 'pending'),
    (invalid_sku_product_id, active_category_id, 'Invalid SKU QA product', 'qa-invalid-sku-' || replace(invalid_sku_product_id::text, '-', ''), 'other', 'pending'),
    (long_sku_product_id, active_category_id, 'Long SKU QA product', 'qa-long-sku-' || replace(long_sku_product_id::text, '-', ''), 'other', 'pending'),
    (excessive_stock_product_id, active_category_id, 'Excessive stock QA product', 'qa-excess-stock-' || replace(excessive_stock_product_id::text, '-', ''), 'other', 'pending'),
    (rejected_product_id, null, 'Rejected QA product', 'qa-rejected-' || replace(rejected_product_id::text, '-', ''), 'other', 'pending');

  insert into public.listings (id, store_id, product_id, seller_sku, condition, price_amount, currency, status)
  values
    (admin_listing_id, store_id, admin_product_id, 'QA-ADMIN', 'used', 100, 'IDR', 'draft'),
    (complete_listing_id, store_id, complete_product_id, 'QA-COMPLETE', 'used', 100, 'IDR', 'draft'),
    (incomplete_listing_id, store_id, incomplete_product_id, 'QA-INCOMPLETE', 'used', 100, 'IDR', 'draft'),
    (hidden_listing_id, store_id, hidden_product_id, 'QA-HIDDEN', 'used', 100, 'IDR', 'draft'),
    (invalid_slug_listing_id, store_id, invalid_slug_product_id, 'QA-INVALID-ROOT-SLUG', 'used', 100, 'IDR', 'draft'),
    (invalid_slug_child_listing_id, store_id, invalid_slug_child_product_id, 'QA-INVALID-CHILD-ROOT-SLUG', 'used', 100, 'IDR', 'draft'),
    (no_photo_listing_id, store_id, no_photo_product_id, 'QA-NO-PHOTO', 'used', 100, 'IDR', 'draft'),
    (blank_photo_listing_id, store_id, blank_photo_product_id, 'QA-BLANK-PHOTO', 'used', 100, 'IDR', 'draft'),
    (bad_fields_listing_id, store_id, bad_fields_product_id, 'QA-BAD-FIELDS', 'used', 0, 'IDR', 'draft'),
    (invalid_sku_listing_id, store_id, invalid_sku_product_id, 'QA BAD SKU', 'used', 100, 'IDR', 'draft'),
    (long_sku_listing_id, store_id, long_sku_product_id, pg_catalog.repeat('A', 65), 'used', 100, 'IDR', 'draft'),
    (excessive_stock_listing_id, store_id, excessive_stock_product_id, 'QA-EXCESS-STOCK', 'used', 100, 'IDR', 'draft'),
    (rejected_listing_id, store_id, rejected_product_id, 'QA-REJECTED', 'used', 100, 'IDR', 'draft');
  update public.listings set title_override = '' where id = bad_fields_listing_id;
  update public.inventories set physical_stock = 0
  where listing_id in (admin_listing_id, complete_listing_id, incomplete_listing_id, hidden_listing_id, invalid_slug_listing_id, invalid_slug_child_listing_id, no_photo_listing_id, blank_photo_listing_id, bad_fields_listing_id, invalid_sku_listing_id, long_sku_listing_id, excessive_stock_listing_id, rejected_listing_id);
  update public.inventories set physical_stock = 100001
  where listing_id = excessive_stock_listing_id;
  insert into public.listing_images (listing_id, object_key)
  values
    (admin_listing_id, 'qa/admin.webp'),
    (complete_listing_id, 'qa/complete.webp'),
    (incomplete_listing_id, 'qa/incomplete.webp'),
    (hidden_listing_id, 'qa/hidden.webp'),
    (invalid_slug_listing_id, 'qa/invalid-root-slug.webp'),
    (invalid_slug_child_listing_id, 'qa/invalid-child-root-slug.webp'),
    (bad_fields_listing_id, 'qa/bad-fields.webp'),
    (invalid_sku_listing_id, 'qa/invalid-sku.webp'),
    (long_sku_listing_id, 'qa/long-sku.webp'),
    (excessive_stock_listing_id, 'qa/excess-stock.webp'),
    (rejected_listing_id, 'qa/rejected.webp'),
    (blank_photo_listing_id, '   ');

  perform pg_catalog.set_config('app.user_id', actor_id::text, true);

  select decision into result_decision
  from public.app_admin_approve_complete_listing(complete_listing_id);
  if result_decision <> 'approved' then
    raise exception 'TEST_MODERATOR_APPROVAL_FAILED';
  end if;
  if not exists (
    select 1 from public.listings
    where id = complete_listing_id and status = 'active'
  ) or not exists (
    select 1 from public.products
    where id = complete_product_id and moderation_status = 'approved'
  ) then
    raise exception 'TEST_MODERATOR_APPROVAL_STATE_MISMATCH';
  end if;
  select count(*)::integer into audit_count from public.audit_logs
  where actor_user_id = actor_id and resource_id = complete_listing_id
    and action = 'catalog.listing_approved';
  if audit_count <> 1 then raise exception 'TEST_MODERATOR_APPROVAL_AUDIT_MISSING'; end if;

  perform pg_catalog.set_config('app.user_id', admin_id::text, true);
  select decision into result_decision
  from public.app_admin_approve_complete_listing(admin_listing_id);
  if result_decision <> 'approved' then
    raise exception 'TEST_ADMIN_APPROVAL_FAILED';
  end if;
  if not exists (
    select 1 from public.listings where id = admin_listing_id and status = 'active'
  ) or not exists (
    select 1 from public.products where id = admin_product_id and moderation_status = 'approved'
  ) then
    raise exception 'TEST_ADMIN_APPROVAL_STATE_MISMATCH';
  end if;
  select count(*)::integer into audit_count from public.audit_logs
  where actor_user_id = admin_id and resource_id = admin_listing_id
    and action = 'catalog.listing_approved';
  if audit_count <> 1 then raise exception 'TEST_ADMIN_APPROVAL_AUDIT_MISSING'; end if;
  perform pg_catalog.set_config('app.user_id', actor_id::text, true);

  begin
    perform * from public.app_admin_approve_complete_listing(incomplete_listing_id);
    raise exception 'TEST_EXPECTED_INCOMPLETE_REJECTION' using errcode = 'P0002';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'LISTING_APPROVAL_INCOMPLETE' then raise; end if;
  end;

  begin
    perform * from public.app_admin_approve_complete_listing(hidden_listing_id);
    raise exception 'TEST_EXPECTED_HIDDEN_CATEGORY_REJECTION' using errcode = 'P0002';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'LISTING_APPROVAL_INCOMPLETE' then raise; end if;
  end;

  begin
    perform * from public.app_admin_approve_complete_listing(invalid_slug_listing_id);
    raise exception 'TEST_EXPECTED_INVALID_ROOT_SLUG_REJECTION' using errcode = 'P0002';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'LISTING_APPROVAL_INCOMPLETE' then raise; end if;
  end;

  begin
    perform * from public.app_admin_approve_complete_listing(invalid_slug_child_listing_id);
    raise exception 'TEST_EXPECTED_CHILD_WITH_INVALID_ROOT_SLUG_REJECTION' using errcode = 'P0002';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'LISTING_APPROVAL_INCOMPLETE' then raise; end if;
  end;

  begin
    perform * from public.app_admin_approve_complete_listing(no_photo_listing_id);
    raise exception 'TEST_EXPECTED_NO_PHOTO_REJECTION' using errcode = 'P0002';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'LISTING_IMAGE_REQUIRED' then raise; end if;
  end;

  begin
    perform * from public.app_admin_approve_complete_listing(blank_photo_listing_id);
    raise exception 'TEST_EXPECTED_BLANK_PHOTO_REJECTION' using errcode = 'P0002';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'LISTING_IMAGE_REQUIRED' then raise; end if;
  end;

  begin
    perform * from public.app_admin_approve_complete_listing(bad_fields_listing_id);
    raise exception 'TEST_EXPECTED_BAD_FIELDS_REJECTION' using errcode = 'P0002';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'LISTING_APPROVAL_INCOMPLETE' then raise; end if;
  end;

  begin
    perform * from public.app_admin_approve_complete_listing(invalid_sku_listing_id);
    raise exception 'TEST_EXPECTED_INVALID_SKU_REJECTION' using errcode = 'P0002';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'LISTING_APPROVAL_INCOMPLETE' then raise; end if;
  end;

  begin
    perform * from public.app_admin_approve_complete_listing(long_sku_listing_id);
    raise exception 'TEST_EXPECTED_LONG_SKU_REJECTION' using errcode = 'P0002';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'LISTING_APPROVAL_INCOMPLETE' then raise; end if;
  end;

  begin
    perform * from public.app_admin_approve_complete_listing(excessive_stock_listing_id);
    raise exception 'TEST_EXPECTED_EXCESSIVE_STOCK_REJECTION' using errcode = 'P0002';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'LISTING_APPROVAL_INCOMPLETE' then raise; end if;
  end;
  if not exists (
    select 1 from public.listings where id = excessive_stock_listing_id and status = 'draft'
  ) or not exists (
    select 1 from public.products where id = excessive_stock_product_id and moderation_status = 'pending'
  ) or exists (
    select 1 from public.audit_logs where resource_id = excessive_stock_listing_id
  ) then
    raise exception 'TEST_EXCESSIVE_STOCK_MUTATED_STATE';
  end if;

  -- Rejection keeps the existing moderation behavior and does not require
  -- complete catalog fields or an image.
  perform pg_catalog.set_config('app.user_id', actor_id::text, true);
  select decision into result_decision
  from public.app_admin_review_listing(rejected_listing_id, 'rejected', 'Incomplete listing');
  if result_decision <> 'rejected' or not exists (
    select 1 from public.listings where id = rejected_listing_id and status = 'rejected'
  ) then
    raise exception 'TEST_INCOMPLETE_REJECTION_FAILED';
  end if;
  select count(*)::integer into audit_count from public.audit_logs
  where actor_user_id = actor_id and resource_id = rejected_listing_id
    and action = 'catalog.listing_rejected';
  if audit_count <> 1 then raise exception 'TEST_REJECTION_AUDIT_MISSING'; end if;

  perform pg_catalog.set_config('app.user_id', buyer_id::text, true);
  begin
    perform * from public.app_admin_approve_complete_listing(complete_listing_id);
    raise exception 'TEST_EXPECTED_UNAUTHORIZED_REJECTION' using errcode = 'P0002';
  exception when insufficient_privilege then
    if sqlerrm <> 'FORBIDDEN' then raise; end if;
  end;
end;
$test$;

rollback;

