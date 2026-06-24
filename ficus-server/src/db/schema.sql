CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  openid TEXT UNIQUE NOT NULL,
  nickname TEXT NOT NULL,
  avatar TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS shops (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  cuisine TEXT NOT NULL,
  rating REAL NOT NULL,
  avg_price REAL NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  address TEXT NOT NULL,
  business_hours TEXT NOT NULL,
  health_tags TEXT NOT NULL DEFAULT '[]',
  signature_dishes TEXT NOT NULL DEFAULT '[]',
  featured_tags TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS user_favorites (
  user_id INTEGER NOT NULL,
  shop_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, shop_id)
);

CREATE TABLE IF NOT EXISTS user_blacklist (
  user_id INTEGER NOT NULL,
  shop_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, shop_id)
);

CREATE TABLE IF NOT EXISTS preferences (
  user_id INTEGER PRIMARY KEY,
  avoid_ingredients TEXT NOT NULL DEFAULT '[]',
  preferred_cuisines TEXT NOT NULL DEFAULT '[]',
  budget REAL NOT NULL DEFAULT 50
);

CREATE TABLE IF NOT EXISTS health_profile (
  user_id INTEGER PRIMARY KEY,
  gender TEXT NOT NULL,
  age INTEGER NOT NULL,
  height REAL NOT NULL,
  weight REAL NOT NULL,
  activity_level TEXT NOT NULL,
  goal TEXT NOT NULL,
  bmr REAL NOT NULL,
  tdee REAL NOT NULL,
  calorie_target REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS meal_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  meal_type TEXT NOT NULL,
  food_name TEXT NOT NULL,
  calories REAL NOT NULL,
  record_date TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS track_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  event TEXT NOT NULL,
  props TEXT NOT NULL DEFAULT '{}',
  ts TEXT NOT NULL DEFAULT (datetime('now'))
);
