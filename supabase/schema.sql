-- MassCoach database schema.
-- Run this in Supabase SQL editor after creating the project.

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  target_calories integer not null default 4000,
  target_weight_kg numeric,
  max_prep_minutes integer not null default 15,
  acne_sensitivity_notes text,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  total_kcal integer not null,
  protein_g numeric,
  carbs_g numeric,
  fat_g numeric,
  photo_url text,
  acne_risk text check (acne_risk in ('low', 'medium', 'high')),
  logged_at timestamp with time zone not null default now(),
  created_at timestamp with time zone not null default now()
);

create table if not exists public.meal_items (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid not null references public.meals(id) on delete cascade,
  name text not null,
  amount_text text,
  kcal integer,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.weight_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  weight_kg numeric not null,
  logged_at date not null,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.fridge_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  quantity_text text,
  kcal_per_100g integer,
  protein_per_100g numeric,
  carbs_per_100g numeric,
  fat_per_100g numeric,
  acne_risk text not null default 'medium' check (acne_risk in ('low', 'medium', 'high')),
  tags text[] not null default '{}',
  expires_at date,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.daily_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  wake_time time not null,
  school_start_time time,
  school_end_time time,
  gym_time time,
  sleep_time time not null,
  can_eat_at_school boolean not null default true,
  meals_per_day integer not null default 6,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.meal_timing_blocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  schedule_id uuid references public.daily_schedules(id) on delete set null,
  time time not null,
  label text not null,
  meal_type text not null,
  target_kcal integer not null,
  suggested_foods jsonb,
  reason text,
  acne_risk text check (acne_risk in ('low', 'medium', 'high')),
  prep_minutes integer,
  completed boolean not null default false,
  linked_meal_id uuid references public.meals(id) on delete set null,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null,
  content text not null,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null default 'hybrid' check (mode in ('smart', 'custom', 'hybrid')),
  meal_timing_enabled boolean not null default true,
  pre_workout_enabled boolean not null default true,
  post_workout_enabled boolean not null default true,
  kcal_behind_enabled boolean not null default true,
  evening_catchup_enabled boolean not null default true,
  weight_reminder_enabled boolean not null default true,
  breakfast_reminder_time time not null default '07:00',
  school_snack_reminder_time time not null default '10:30',
  lunch_reminder_time time not null default '13:30',
  evening_catchup_time time not null default '21:00',
  weight_reminder_time time not null default '07:15',
  pre_workout_minutes_before integer not null default 90,
  post_workout_minutes_after integer not null default 30,
  kcal_behind_check_time time not null default '15:00',
  kcal_behind_threshold integer not null default 2000,
  evening_kcal_left_threshold integer not null default 1000,
  quiet_hours_start time not null default '22:30',
  quiet_hours_end time not null default '07:00',
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

create table if not exists public.training_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  is_active boolean not null default true,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

create table if not exists public.training_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.training_plans(id) on delete cascade,
  name text not null,
  day_order integer not null default 0,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

create table if not exists public.training_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  day_id uuid not null references public.training_days(id) on delete cascade,
  name text not null,
  target_sets integer not null default 3,
  rep_min integer not null default 6,
  rep_max integer not null default 10,
  target_rir_min integer not null default 1,
  target_rir_max integer not null default 3,
  load_increment_kg numeric not null default 2.5,
  rest_seconds integer not null default 120,
  notes text,
  exercise_order integer not null default 0,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid references public.training_plans(id) on delete set null,
  day_id uuid references public.training_days(id) on delete set null,
  name text not null,
  started_at timestamp with time zone not null default now(),
  completed_at timestamp with time zone,
  readiness_score integer,
  notes text,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  exercise_id uuid references public.training_exercises(id) on delete set null,
  set_order integer not null default 0,
  weight_kg numeric,
  reps integer,
  rir numeric,
  notes text,
  created_at timestamp with time zone not null default now()
);

create table if not exists public.training_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid references public.training_plans(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null,
  payload jsonb,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'dismissed')),
  created_at timestamp with time zone not null default now()
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'meal-photos',
  'meal-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create index if not exists meals_user_logged_at_idx on public.meals(user_id, logged_at desc);
create index if not exists meal_items_meal_id_idx on public.meal_items(meal_id);
create index if not exists weight_logs_user_logged_at_idx on public.weight_logs(user_id, logged_at desc);
create index if not exists fridge_items_user_name_idx on public.fridge_items(user_id, name);
create index if not exists daily_schedules_user_created_at_idx on public.daily_schedules(user_id, created_at desc);
create index if not exists meal_timing_blocks_user_time_idx on public.meal_timing_blocks(user_id, time);
create index if not exists chat_messages_user_created_at_idx on public.chat_messages(user_id, created_at asc);
create index if not exists notification_preferences_user_created_at_idx on public.notification_preferences(user_id, created_at desc);
create index if not exists training_plans_user_created_at_idx on public.training_plans(user_id, created_at desc);
create index if not exists training_days_plan_order_idx on public.training_days(plan_id, day_order);
create index if not exists training_exercises_day_order_idx on public.training_exercises(day_id, exercise_order);
create index if not exists workout_sessions_user_started_at_idx on public.workout_sessions(user_id, started_at desc);
create index if not exists workout_sets_session_order_idx on public.workout_sets(session_id, set_order);
create index if not exists training_suggestions_user_created_at_idx on public.training_suggestions(user_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.meals enable row level security;
alter table public.meal_items enable row level security;
alter table public.weight_logs enable row level security;
alter table public.fridge_items enable row level security;
alter table public.daily_schedules enable row level security;
alter table public.meal_timing_blocks enable row level security;
alter table public.chat_messages enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.training_plans enable row level security;
alter table public.training_days enable row level security;
alter table public.training_exercises enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.workout_sets enable row level security;
alter table public.training_suggestions enable row level security;

create policy "profiles_select_own"
  on public.profiles for select
  using (id = auth.uid());

create policy "profiles_insert_own"
  on public.profiles for insert
  with check (id = auth.uid());

create policy "profiles_update_own"
  on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "profiles_delete_own"
  on public.profiles for delete
  using (id = auth.uid());

create policy "meals_select_own"
  on public.meals for select
  using (user_id = auth.uid());

create policy "meals_insert_own"
  on public.meals for insert
  with check (user_id = auth.uid());

create policy "meals_update_own"
  on public.meals for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "meals_delete_own"
  on public.meals for delete
  using (user_id = auth.uid());

create policy "meal_items_select_own"
  on public.meal_items for select
  using (
    exists (
      select 1 from public.meals
      where meals.id = meal_items.meal_id
        and meals.user_id = auth.uid()
    )
  );

create policy "meal_items_insert_own"
  on public.meal_items for insert
  with check (
    exists (
      select 1 from public.meals
      where meals.id = meal_items.meal_id
        and meals.user_id = auth.uid()
    )
  );

create policy "meal_items_update_own"
  on public.meal_items for update
  using (
    exists (
      select 1 from public.meals
      where meals.id = meal_items.meal_id
        and meals.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.meals
      where meals.id = meal_items.meal_id
        and meals.user_id = auth.uid()
    )
  );

create policy "meal_items_delete_own"
  on public.meal_items for delete
  using (
    exists (
      select 1 from public.meals
      where meals.id = meal_items.meal_id
        and meals.user_id = auth.uid()
    )
  );

create policy "weight_logs_select_own"
  on public.weight_logs for select
  using (user_id = auth.uid());

create policy "weight_logs_insert_own"
  on public.weight_logs for insert
  with check (user_id = auth.uid());

create policy "weight_logs_update_own"
  on public.weight_logs for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "weight_logs_delete_own"
  on public.weight_logs for delete
  using (user_id = auth.uid());

create policy "fridge_items_select_own"
  on public.fridge_items for select
  using (user_id = auth.uid());

create policy "fridge_items_insert_own"
  on public.fridge_items for insert
  with check (user_id = auth.uid());

create policy "fridge_items_update_own"
  on public.fridge_items for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "fridge_items_delete_own"
  on public.fridge_items for delete
  using (user_id = auth.uid());

create policy "daily_schedules_select_own"
  on public.daily_schedules for select
  using (user_id = auth.uid());

create policy "daily_schedules_insert_own"
  on public.daily_schedules for insert
  with check (user_id = auth.uid());

create policy "daily_schedules_update_own"
  on public.daily_schedules for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "daily_schedules_delete_own"
  on public.daily_schedules for delete
  using (user_id = auth.uid());

create policy "meal_timing_blocks_select_own"
  on public.meal_timing_blocks for select
  using (user_id = auth.uid());

create policy "meal_timing_blocks_insert_own"
  on public.meal_timing_blocks for insert
  with check (user_id = auth.uid());

create policy "meal_timing_blocks_update_own"
  on public.meal_timing_blocks for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "meal_timing_blocks_delete_own"
  on public.meal_timing_blocks for delete
  using (user_id = auth.uid());

create policy "chat_messages_select_own"
  on public.chat_messages for select
  using (user_id = auth.uid());

create policy "chat_messages_insert_own"
  on public.chat_messages for insert
  with check (user_id = auth.uid());

create policy "chat_messages_update_own"
  on public.chat_messages for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "chat_messages_delete_own"
  on public.chat_messages for delete
  using (user_id = auth.uid());

create policy "notification_preferences_select_own"
  on public.notification_preferences for select
  using (user_id = auth.uid());

create policy "notification_preferences_insert_own"
  on public.notification_preferences for insert
  with check (user_id = auth.uid());

create policy "notification_preferences_update_own"
  on public.notification_preferences for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "notification_preferences_delete_own"
  on public.notification_preferences for delete
  using (user_id = auth.uid());

create policy "training_plans_select_own"
  on public.training_plans for select
  using (user_id = auth.uid());

create policy "training_plans_insert_own"
  on public.training_plans for insert
  with check (user_id = auth.uid());

create policy "training_plans_update_own"
  on public.training_plans for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "training_plans_delete_own"
  on public.training_plans for delete
  using (user_id = auth.uid());

create policy "training_days_select_own"
  on public.training_days for select
  using (user_id = auth.uid());

create policy "training_days_insert_own"
  on public.training_days for insert
  with check (user_id = auth.uid());

create policy "training_days_update_own"
  on public.training_days for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "training_days_delete_own"
  on public.training_days for delete
  using (user_id = auth.uid());

create policy "training_exercises_select_own"
  on public.training_exercises for select
  using (user_id = auth.uid());

create policy "training_exercises_insert_own"
  on public.training_exercises for insert
  with check (user_id = auth.uid());

create policy "training_exercises_update_own"
  on public.training_exercises for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "training_exercises_delete_own"
  on public.training_exercises for delete
  using (user_id = auth.uid());

create policy "workout_sessions_select_own"
  on public.workout_sessions for select
  using (user_id = auth.uid());

create policy "workout_sessions_insert_own"
  on public.workout_sessions for insert
  with check (user_id = auth.uid());

create policy "workout_sessions_update_own"
  on public.workout_sessions for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "workout_sessions_delete_own"
  on public.workout_sessions for delete
  using (user_id = auth.uid());

create policy "workout_sets_select_own"
  on public.workout_sets for select
  using (user_id = auth.uid());

create policy "workout_sets_insert_own"
  on public.workout_sets for insert
  with check (user_id = auth.uid());

create policy "workout_sets_update_own"
  on public.workout_sets for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "workout_sets_delete_own"
  on public.workout_sets for delete
  using (user_id = auth.uid());

create policy "training_suggestions_select_own"
  on public.training_suggestions for select
  using (user_id = auth.uid());

create policy "training_suggestions_insert_own"
  on public.training_suggestions for insert
  with check (user_id = auth.uid());

create policy "training_suggestions_update_own"
  on public.training_suggestions for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "training_suggestions_delete_own"
  on public.training_suggestions for delete
  using (user_id = auth.uid());

create policy "meal_photos_select_own"
  on storage.objects for select
  using (
    bucket_id = 'meal-photos'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "meal_photos_insert_own"
  on storage.objects for insert
  with check (
    bucket_id = 'meal-photos'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "meal_photos_update_own"
  on storage.objects for update
  using (
    bucket_id = 'meal-photos'
    and auth.uid()::text = (storage.foldername(name))[1]
  )
  with check (
    bucket_id = 'meal-photos'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "meal_photos_delete_own"
  on storage.objects for delete
  using (
    bucket_id = 'meal-photos'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create table if not exists public.money_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  title text not null,
  target_amount numeric not null,
  current_amount numeric default 0,
  currency text default 'PLN',
  deadline date,
  status text default 'active' check (status in ('active', 'completed', 'paused')),
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

create table if not exists public.money_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  title text not null,
  action_type text not null,
  expected_value numeric,
  actual_value numeric,
  status text default 'done' check (status in ('planned', 'done', 'paid', 'cancelled')),
  effort_rating integer check (effort_rating between 1 and 5),
  impact_rating integer check (impact_rating between 1 and 5),
  done_at timestamp with time zone default now(),
  notes text,
  created_at timestamp with time zone default now()
);

create table if not exists public.money_incomes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  amount numeric not null,
  currency text default 'PLN',
  source text not null,
  title text not null,
  earned_at timestamp with time zone default now(),
  notes text,
  linked_action_id uuid references public.money_actions(id) on delete set null,
  created_at timestamp with time zone default now()
);

create table if not exists public.money_milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  goal_id uuid references public.money_goals(id) on delete cascade,
  title text not null,
  amount numeric,
  percent numeric,
  reached_at timestamp with time zone,
  created_at timestamp with time zone default now()
);

create table if not exists public.money_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  amount numeric not null,
  currency text default 'PLN',
  category text not null,
  title text not null,
  spent_at timestamp with time zone default now(),
  is_impulse boolean default false,
  notes text,
  created_at timestamp with time zone default now()
);

alter table public.money_goals enable row level security;
alter table public.money_incomes enable row level security;
alter table public.money_actions enable row level security;
alter table public.money_milestones enable row level security;
alter table public.money_expenses enable row level security;

create policy "money_goals_own"
  on public.money_goals for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "money_incomes_own"
  on public.money_incomes for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "money_actions_own"
  on public.money_actions for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "money_milestones_own"
  on public.money_milestones for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "money_expenses_own"
  on public.money_expenses for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create table if not exists public.life_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  goal_type text not null check (goal_type in ('bodyweight', 'strength', 'money', 'habit', 'custom')),
  title text not null,
  target_value numeric not null,
  current_value numeric,
  unit text not null check (unit in ('kg', 'reps', 'PLN', 'days', 'kcal', 'custom')),
  deadline date,
  status text default 'active' check (status in ('active', 'completed', 'paused')),
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

create table if not exists public.weekly_review_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  week_start date not null,
  title text not null,
  category text not null check (category in ('nutrition', 'training', 'money', 'sleep', 'bodyweight', 'custom')),
  target_value numeric,
  status text default 'todo' check (status in ('todo', 'done', 'skipped')),
  created_at timestamp with time zone default now()
);

alter table public.life_goals enable row level security;
alter table public.weekly_review_goals enable row level security;

create policy "life_goals_own"
  on public.life_goals for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "weekly_review_goals_own"
  on public.weekly_review_goals for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create table if not exists public.digital_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  log_date date not null,
  total_screen_time_minutes integer,
  social_scroll_minutes integer,
  tiktok_minutes integer,
  instagram_minutes integer,
  youtube_minutes integer,
  other_scroll_minutes integer,
  night_scroll boolean default false,
  morning_scroll boolean default false,
  urge_rating integer check (urge_rating between 1 and 5),
  mood_before text,
  main_trigger text check (
    main_trigger in (
      'boredom',
      'stress',
      'tired',
      'procrastination',
      'habit',
      'before_sleep',
      'after_school',
      'after_training',
      'after_eating',
      'low_energy',
      'other'
    )
  ),
  replacement_action text,
  recovered_minutes integer default 0,
  notes text,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

create table if not exists public.digital_scroll_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  started_at timestamp with time zone default now(),
  duration_minutes integer,
  app_name text check (app_name in ('tiktok', 'instagram', 'youtube', 'browser', 'other')),
  trigger text check (
    trigger in (
      'boredom',
      'stress',
      'tired',
      'procrastination',
      'habit',
      'before_sleep',
      'after_school',
      'after_training',
      'after_eating',
      'low_energy',
      'other'
    )
  ),
  urge_rating integer check (urge_rating between 1 and 5),
  was_replaced boolean default false,
  replacement_action text,
  notes text,
  created_at timestamp with time zone default now()
);

create table if not exists public.digital_replacement_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  title text not null,
  category text not null check (category in ('mass', 'training', 'money', 'sleep', 'energy', 'life', 'custom')),
  estimated_minutes integer,
  difficulty integer check (difficulty between 1 and 5),
  is_default boolean default false,
  created_at timestamp with time zone default now()
);

create table if not exists public.digital_daily_quests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  quest_date date not null,
  title text not null,
  category text not null check (
    category in (
      'no_night_scroll',
      'no_morning_scroll',
      'replacement',
      'under_limit',
      'money_before_scroll',
      'meal_before_scroll',
      'custom'
    )
  ),
  status text default 'todo' check (status in ('todo', 'done', 'skipped')),
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

alter table public.digital_logs enable row level security;
alter table public.digital_scroll_sessions enable row level security;
alter table public.digital_replacement_actions enable row level security;
alter table public.digital_daily_quests enable row level security;

create policy "digital_logs_own"
  on public.digital_logs for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "digital_scroll_sessions_own"
  on public.digital_scroll_sessions for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "digital_replacement_actions_own"
  on public.digital_replacement_actions for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "digital_daily_quests_own"
  on public.digital_daily_quests for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
