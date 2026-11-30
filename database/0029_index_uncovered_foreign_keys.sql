-- EXGARASI migration 0029: add covering indexes for uncovered foreign keys.
-- These indexes improve joins and parent-row updates/deletes without changing data.

CREATE INDEX IF NOT EXISTS auction_watchlists_user_id_idx
  ON public.auction_watchlists (user_id);

CREATE INDEX IF NOT EXISTS auctions_winner_user_id_idx
  ON public.auctions (winner_user_id);

CREATE INDEX IF NOT EXISTS auctions_winning_bid_id_idx
  ON public.auctions (winning_bid_id);

CREATE INDEX IF NOT EXISTS bids_deposit_id_idx
  ON public.bids (deposit_id);

CREATE INDEX IF NOT EXISTS payment_proofs_payment_id_idx
  ON public.payment_proofs (payment_id);

CREATE INDEX IF NOT EXISTS payment_proofs_reviewed_by_idx
  ON public.payment_proofs (reviewed_by);

CREATE INDEX IF NOT EXISTS payment_proofs_uploaded_by_idx
  ON public.payment_proofs (uploaded_by);
