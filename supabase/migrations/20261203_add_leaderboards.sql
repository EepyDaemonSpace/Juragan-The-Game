-- Leaderboard system for Juragan tycoon game
-- Three boards: lifetime (total reputation), speed (fastest to level 10), weekly (this week's earnings)

CREATE TABLE IF NOT EXISTS leaderboards (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  board_type TEXT NOT NULL CHECK (board_type IN ('lifetime', 'speed', 'weekly')),
  score BIGINT NOT NULL,
  display_name TEXT NOT NULL,
  rank INTEGER,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),

  UNIQUE (user_id, board_type)
);

-- Indexes for fast leaderboard queries
CREATE INDEX idx_leaderboards_board_score ON leaderboards(board_type, score DESC);
CREATE INDEX idx_leaderboards_user ON leaderboards(user_id);
CREATE INDEX idx_leaderboards_updated ON leaderboards(updated_at);

-- Function: update all ranks for a board type
CREATE OR REPLACE FUNCTION update_leaderboard_ranks(p_board_type TEXT)
RETURNS void AS $$
BEGIN
  WITH ranked AS (
    SELECT
      id,
      ROW_NUMBER() OVER (ORDER BY score DESC, updated_at ASC) as new_rank
    FROM leaderboards
    WHERE board_type = p_board_type
  )
  UPDATE leaderboards l
  SET rank = r.new_rank
  FROM ranked r
  WHERE l.id = r.id AND l.board_type = p_board_type;
END;
$$ LANGUAGE plpgsql;

-- Trigger: auto-update ranks when score changes
CREATE OR REPLACE FUNCTION trigger_update_leaderboard_ranks()
RETURNS TRIGGER AS $$
BEGIN
  PERFORM update_leaderboard_ranks(NEW.board_type);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_leaderboard_rank_update
AFTER INSERT OR UPDATE OF score ON leaderboards
FOR EACH ROW EXECUTE FUNCTION trigger_update_leaderboard_ranks();

-- Function: reset weekly leaderboard (run via cron or manual)
CREATE OR REPLACE FUNCTION reset_weekly_leaderboard()
RETURNS void AS $$
BEGIN
  DELETE FROM leaderboards WHERE board_type = 'weekly';
END;
$$ LANGUAGE plpgsql;

-- RLS policies: anyone can read leaderboards, only own row can be updated
ALTER TABLE leaderboards ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Leaderboards are publicly readable"
  ON leaderboards FOR SELECT
  USING (true);

CREATE POLICY "Users can insert their own leaderboard entries"
  ON leaderboards FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own leaderboard entries"
  ON leaderboards FOR UPDATE
  USING (auth.uid() = user_id);

-- Statistics table for dashboard
CREATE TABLE IF NOT EXISTS player_statistics (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  total_customers_served BIGINT DEFAULT 0,
  total_tips_collected BIGINT DEFAULT 0,
  total_time_played_minutes INTEGER DEFAULT 0,
  best_selling_dish_id TEXT,
  best_selling_dish_count INTEGER DEFAULT 0,
  busiest_hour INTEGER, -- 0-23
  fastest_order_seconds INTEGER,
  dishes_mastered INTEGER DEFAULT 0, -- dishes at 5 stars
  branches_opened INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE player_statistics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own statistics"
  ON player_statistics FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own statistics"
  ON player_statistics FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own statistics"
  ON player_statistics FOR UPDATE
  USING (auth.uid() = user_id);
