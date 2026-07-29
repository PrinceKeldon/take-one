-- Run after schema.sql + seed_prompts.sql.
-- Adds a "wildcard" context for a once-a-day, Stories-native prompt —
-- unthemed, low-production, reply-bait — separate from the 6 themed contexts
-- which are aimed at Reels/longer posts.

-- Loosen the check constraints to allow the new context + new tone tags
alter table prompts drop constraint if exists prompts_context_tag_check;
alter table prompts add constraint prompts_context_tag_check
  check (context_tag in ('home','commuting','coffee','reading','music','outside','wildcard'));

alter table prompts drop constraint if exists prompts_tone_tag_check;
alter table prompts add constraint prompts_tone_tag_check
  check (tone_tag in ('reflective','funny','educational','story','hot_take','sensory','poll','reply_bait'));

-- Locks in which prompt was shown for a given calendar date, so reopening
-- the app the same day doesn't reroll it.
create table if not exists daily_wildcard (
  date date primary key,
  prompt_id uuid references prompts(id),
  created_at timestamptz not null default now()
);

alter table daily_wildcard enable row level security;
create policy "anon full access daily_wildcard" on daily_wildcard
  for all using (true) with check (true);

-- ============================
-- Wildcard prompt pool — Stories-native, low-production, reply-bait.
-- Job of these: get a reply/DM, not a view. Keep it raw, one-take, fast.
-- ============================
insert into prompts (text, context_tag, tone_tag) values

('This or that: post it as a poll sticker and let people vote before you decide for real.', 'wildcard', 'poll'),
('Ask your followers one question you actually want an honest answer to. Use the question sticker.', 'wildcard', 'reply_bait'),
('Film 10 seconds of whatever you''re doing right now, unedited, one take, no re-shoot.', 'wildcard', 'story'),
('Say one unpopular opinion out loud to camera, no cuts, no script.', 'wildcard', 'hot_take'),
('Slider sticker: how''s today going, 1 to 10. Say why before you post it.', 'wildcard', 'poll'),
('Talk to camera like you''re FaceTiming a friend about your day so far. Don''t plan it.', 'wildcard', 'story'),
('Ask "what should I do today" and actually let a poll decide something small.', 'wildcard', 'poll'),
('React on camera to whatever''s trending or being talked about today, unfiltered first take.', 'wildcard', 'reply_bait'),
('What''s something you almost didn''t post today? Post it anyway, raw.', 'wildcard', 'story'),
('Ask followers to send you one word that describes their day. Reply to a few on camera.', 'wildcard', 'reply_bait'),
('Quiz sticker: ask people to guess something true about you they wouldn''t expect.', 'wildcard', 'poll'),
('Show one thing that went wrong today, no polish, no lesson attached — just the moment.', 'wildcard', 'story'),
('Say the most honest sentence you can about how you''re feeling right now. One take.', 'wildcard', 'reflective'),
('Ask "am I overthinking this" about something small and let people weigh in.', 'wildcard', 'reply_bait'),
('Film your actual reaction to opening your phone this morning, no re-take.', 'wildcard', 'funny'),
('Post the most boring five seconds of your day completely straight-faced.', 'wildcard', 'funny'),
('Ask followers what they''d do in your exact situation today. Be specific.', 'wildcard', 'reply_bait'),
('Do a rapid-fire this-or-that about small daily decisions, three rounds, no overthinking.', 'wildcard', 'poll'),
('Say something you''re nervous to post, then post it before you can talk yourself out of it.', 'wildcard', 'story'),
('Ask "what am I missing" about something you''re currently stuck on. Real question, real stakes.', 'wildcard', 'reply_bait'),
('Show your actual workspace or surroundings right now, no tidying up first.', 'wildcard', 'story'),
('Countdown sticker: what are you looking forward to this week? One take, no script.', 'wildcard', 'poll'),
('Confess one small thing you''ve been putting off. No context needed, just say it.', 'wildcard', 'reflective');
