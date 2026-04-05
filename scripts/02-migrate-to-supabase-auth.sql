-- ============================================================
-- Migration: NextAuth → Supabase Auth
-- Run this in Supabase SQL Editor
-- WARNING: TRUNCATE public.users CASCADE first if you have
--          test users from the old NextAuth flow
-- ============================================================

-- Step 1: Drop all existing permissive RLS policies
DROP POLICY IF EXISTS "Users can read own data"         ON public.users;
DROP POLICY IF EXISTS "Users can update own data"       ON public.users;
DROP POLICY IF EXISTS "Users can insert own data"       ON public.users;

DROP POLICY IF EXISTS "Users can read own assessments"   ON public.health_assessments;
DROP POLICY IF EXISTS "Users can create assessments"     ON public.health_assessments;
DROP POLICY IF EXISTS "Users can update own assessments" ON public.health_assessments;
DROP POLICY IF EXISTS "Users can delete own assessments" ON public.health_assessments;

DROP POLICY IF EXISTS "Users can read own records"   ON public.health_records;
DROP POLICY IF EXISTS "Users can create records"     ON public.health_records;
DROP POLICY IF EXISTS "Users can update own records" ON public.health_records;
DROP POLICY IF EXISTS "Users can delete own records" ON public.health_records;

DROP POLICY IF EXISTS "Users can read own metrics"   ON public.wellness_metrics;
DROP POLICY IF EXISTS "Users can create metrics"     ON public.wellness_metrics;
DROP POLICY IF EXISTS "Users can update own metrics" ON public.wellness_metrics;
DROP POLICY IF EXISTS "Users can delete own metrics" ON public.wellness_metrics;

DROP POLICY IF EXISTS "Users can read own goals"   ON public.wellness_goals;
DROP POLICY IF EXISTS "Users can create goals"     ON public.wellness_goals;
DROP POLICY IF EXISTS "Users can update own goals" ON public.wellness_goals;
DROP POLICY IF EXISTS "Users can delete own goals" ON public.wellness_goals;

-- Step 2: Drop columns Supabase Auth now owns
ALTER TABLE public.users
  DROP COLUMN IF EXISTS password_hash,
  DROP COLUMN IF EXISTS google_id;

-- Step 3: Clear old NextAuth users (IDs don't match auth.users)
-- IMPORTANT: comment this out if you want to preserve existing data
TRUNCATE public.users CASCADE;

-- Step 4: Restore FK from public.users.id → auth.users.id
ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_id_fkey;

ALTER TABLE public.users
  ADD CONSTRAINT users_id_fkey
  FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Step 5: Trigger to auto-create public.users row on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.users (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(
      NEW.raw_user_meta_data->>'full_name',
      NEW.raw_user_meta_data->>'name'
    )
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Step 6: Restore proper RLS policies scoped to auth.uid()
-- users
CREATE POLICY "Users can read own profile" ON public.users
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON public.users
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- health_assessments
CREATE POLICY "Users can read own assessments" ON public.health_assessments
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create assessments" ON public.health_assessments
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own assessments" ON public.health_assessments
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own assessments" ON public.health_assessments
  FOR DELETE USING (auth.uid() = user_id);

-- health_records
CREATE POLICY "Users can read own records" ON public.health_records
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create records" ON public.health_records
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own records" ON public.health_records
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own records" ON public.health_records
  FOR DELETE USING (auth.uid() = user_id);

-- wellness_metrics
CREATE POLICY "Users can read own metrics" ON public.wellness_metrics
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create metrics" ON public.wellness_metrics
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own metrics" ON public.wellness_metrics
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own metrics" ON public.wellness_metrics
  FOR DELETE USING (auth.uid() = user_id);

-- wellness_goals
CREATE POLICY "Users can read own goals" ON public.wellness_goals
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create goals" ON public.wellness_goals
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own goals" ON public.wellness_goals
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own goals" ON public.wellness_goals
  FOR DELETE USING (auth.uid() = user_id);
