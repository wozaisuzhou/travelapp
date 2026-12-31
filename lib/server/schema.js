// 建表语句。本地库每次启动都执行，线上缺少最新加的表时才执行；以后给旧表改结构，要在 Supabase 里另外执行 ALTER TABLE
const TABLES = ['users', 'sessions', 'profiles', 'places', 'votes', 'tips', 'posts', 'joins', 'post_edits', 'reports', 'cache', 'reset_tokens', 'feedback'];

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  data TEXT,
  created BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS profiles_nickname ON profiles (lower(nickname));
CREATE TABLE IF NOT EXISTS places (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  city TEXT NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  note TEXT NOT NULL,
  story TEXT NOT NULL DEFAULT '',
  video TEXT NOT NULL DEFAULT '',
  created BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS votes (
  place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (place_id, user_id)
);
CREATE TABLE IF NOT EXISTS tips (
  id TEXT PRIMARY KEY,
  place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  created BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  start TEXT NOT NULL,
  contact TEXT NOT NULL,
  trip TEXT NOT NULL,
  needed INTEGER NOT NULL DEFAULT 0, -- 0 表示不限人数
  deadline TEXT NOT NULL DEFAULT '',
  created BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS joins (
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  contact TEXT NOT NULL,
  status TEXT NOT NULL,
  created BIGINT NOT NULL,
  seen BIGINT NOT NULL DEFAULT 0, -- 申请人看过哪个时间点之前的修改
  PRIMARY KEY (post_id, user_id)
);
CREATE TABLE IF NOT EXISTS post_edits (
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  at BIGINT NOT NULL,
  changes TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reports (
  target TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (target, user_id)
);
CREATE TABLE IF NOT EXISTS cache (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS reset_tokens (
  token TEXT PRIMARY KEY, -- 令牌的哈希
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS feedback (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  message TEXT NOT NULL,
  contact TEXT NOT NULL,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  lang TEXT NOT NULL,
  created BIGINT NOT NULL
);
-- Supabase 会把表直接开放成公网接口。打开行级安全且不设任何规则，外人什么都读不到；
-- 我们的服务器用数据库账号直连，不受影响
${TABLES.map((name) => `ALTER TABLE ${name} ENABLE ROW LEVEL SECURITY;`).join('\n')}
`;
