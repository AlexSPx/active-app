ALTER TABLE workout_exercises
    ADD COLUMN superset_with_next INTEGER NOT NULL DEFAULT 0 CHECK(superset_with_next IN (0, 1));
