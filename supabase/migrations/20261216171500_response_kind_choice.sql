-- Customers can pick a favorite design option.
alter table public.preview_responses drop constraint preview_responses_kind_check;
alter table public.preview_responses add constraint preview_responses_kind_check check (kind in ('view','form','feedback','approval','changes','prize','package','quote','chat','screenshot','comment','choice'));
