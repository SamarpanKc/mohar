-- Payments, accounts, people and notes stay on the phone (asked 2026-12-22). Builds before that
-- still try to upload; without these two functions they can't. Nothing is deleted here, and
-- signed-in phones can still read their old copy back.
revoke execute on function public.sync_apply(text, jsonb, bigint) from public, anon, authenticated;
revoke execute on function public.sync_open_dataset(text) from public, anon, authenticated;
