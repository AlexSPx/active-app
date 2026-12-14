# Offline history profile

Run from apps/client with Node 24 and installed dependencies.

```sh
PROFILE_HISTORY=1 node_modules/.bin/jest --runInBand tests/db/historyIndex.test.js --silent=false
```

Node 24.6.0, SQLite 3.50.4 in memory, one daily workout with three exercises and two sets each. The requested exercise appears every tenth day. Coach reads 30 days. Progression includes WorkoutRepository mapping and the widget's full all-time aggregation. Each pair uses the same parser and aggregation against full-scan and indexed inputs, checks equality, then measures 11 runs per path. Values are median milliseconds except for the single migration measurement.

| Workouts | Coach scan | Coach indexed | Widget scan | Widget indexed | Backfill |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 1.67 | 1.25 | 0.89 | 0.29 | 1.07 |
| 1,000 | 3.93 | 1.30 | 8.58 | 1.30 | 8.73 |
| 5,000 | 14.15 | 1.18 | 37.13 | 6.46 | 44.02 |

SQLite returned the same plans at all three sizes.

```text
MERGE (UNION ALL)
  LEFT
    SEARCH workout_records USING INDEX history_time (<expr>>? AND <expr><?)
    USE TEMP B-TREE FOR ORDER BY
  RIGHT
    SEARCH workout_records USING INDEX history_time (<expr>=?)
    USE TEMP B-TREE FOR ORDER BY

CO-ROUTINE matches
  SEARCH history_exercises USING COVERING INDEX history_identity (exercise_id=?)
  USE TEMP B-TREE FOR DISTINCT
SCAN matches
SEARCH r USING INDEX sqlite_autoindex_workout_records_1 (id=?)
USE TEMP B-TREE FOR ORDER BY
```

Coach retains every identity in the interval for ambiguity, suggestions and missing-ID warnings. Noncanonical timestamps take the NULL branch for JavaScript validation. Progression includes ID-less candidates for legacy name matching. Many such rows or a frequently repeated exercise reduce selectivity. Widgets share results per owner, ID and display name. Different exercises issue separate scoped queries.

These measurements exclude native bridge, disk, model inference and chart rendering. The equivalence test also covers offsets, submillisecond precision, interval edges, ambiguous identities, malformed data, edits and deletion. The backup suite checks repeated replacement.
