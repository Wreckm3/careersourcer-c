-- Private, opt-in adult profile pictures. Do not widen public.profiles access.
-- One compressed JPEG per user; no image URLs in public records.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('learner-avatars', 'learner-avatars', false, 262144, array['image/jpeg']::text[]);

create policy learner_avatars_read
on storage.objects for select to authenticated
using (
  bucket_id = 'learner-avatars'
  and (
    name = (select auth.uid())::text || '/avatar.jpg'
    or (
      (select public.get_age_eligibility() ->> 'onboarding_status') = 'adult_eligible'
      and exists (
        select 1 from public.team_members as peer
        where peer.status = 'active'
          and storage.objects.name = peer.user_id::text || '/avatar.jpg'
          and public.is_active_team_member(peer.team_id)
      )
    )
  )
);

create policy learner_avatars_insert
on storage.objects for insert to authenticated
with check (
  bucket_id = 'learner-avatars'
  and name = (select auth.uid())::text || '/avatar.jpg'
  and (select public.get_age_eligibility() ->> 'onboarding_status') = 'adult_eligible'
);

create policy learner_avatars_update
on storage.objects for update to authenticated
using (
  bucket_id = 'learner-avatars'
  and name = (select auth.uid())::text || '/avatar.jpg'
  and (select public.get_age_eligibility() ->> 'onboarding_status') = 'adult_eligible'
)
with check (
  bucket_id = 'learner-avatars'
  and name = (select auth.uid())::text || '/avatar.jpg'
  and (select public.get_age_eligibility() ->> 'onboarding_status') = 'adult_eligible'
);

-- Deleting your own picture must remain possible if eligibility changes.
create policy learner_avatars_delete
on storage.objects for delete to authenticated
using (
  bucket_id = 'learner-avatars'
  and name = (select auth.uid())::text || '/avatar.jpg'
);
