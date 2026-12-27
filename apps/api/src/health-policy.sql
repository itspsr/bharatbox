CREATE TABLE IF NOT EXISTS health_policy (
  singleton boolean PRIMARY KEY CHECK(singleton),
  free_percent integer NOT NULL CHECK(free_percent BETWEEN 1 AND 50),
  backup_days integer NOT NULL CHECK(backup_days BETWEEN 1 AND 90),
  queue_minutes integer NOT NULL CHECK(queue_minutes BETWEEN 5 AND 1440),
  smart_temperature integer NOT NULL CHECK(smart_temperature BETWEEN 35 AND 80)
);
