// SQLite and Date.parse disagree on permissive formats and fractional rounding.
// Only index unambiguous ISO seconds/milliseconds. NULL candidates go through
// the original parser, including invalid creation dates outside the interval.
function milliseconds(column: string) {
  const d = '[0-9]'
  const pair = d + d
  const base = `${pair}${pair}-${pair}-${pair}T${pair}:${pair}:${pair}`
  const patterns = ['', '.' + pair + d].flatMap((fraction) =>
    ['Z', `[+-]${pair}:${pair}`].map((zone) => `${column} GLOB '${base}${fraction}${zone}'`)
  )
  return `CASE WHEN (${patterns.join(' OR ')}) AND substr(${column},12,2) < '24'
    THEN strftime('%s', ${column}) * 1000 + substr(strftime('%f', ${column}),4,3) END`
}

const effective = `CASE WHEN (${milliseconds('created_at')}) IS NOT NULL
  THEN ${milliseconds("coalesce(nullif(start_time,''),created_at)")} END`

const candidates = `SELECT id, start_time, created_at, exercise_records FROM workout_records
  INDEXED BY history_time WHERE is_deleted = 0 AND`
export const historySql = `${candidates} (${effective}) >= ? AND (${effective}) < ?
  UNION ALL ${candidates} (${effective}) IS NULL ORDER BY id`

// Empty identity selects legacy entries for JS Unicode name matching.
export const progressionSql = `SELECT r.* FROM (
  SELECT DISTINCT record_id FROM history_exercises WHERE exercise_id IN (?, '')
) matches CROSS JOIN workout_records r ON r.id = matches.record_id
WHERE r.is_deleted = 0 ORDER BY r.created_at DESC, r.rowid ASC`

function populate(condition: string) {
  return `INSERT INTO history_exercises(record_id, exercise_id)
    SELECT r.id, CASE WHEN e.type = 'object' THEN coalesce(json_extract(e.value,'$.exerciseId'),'') ELSE '' END
    FROM workout_records r, json_each(CASE WHEN json_valid(r.exercise_records) THEN r.exercise_records ELSE '[]' END) e
    WHERE r.is_deleted = 0 AND r.id IS NOT NULL AND ${condition};`
}

export const historyMigration = `
  CREATE INDEX history_time ON workout_records((${effective})) WHERE is_deleted = 0;
  CREATE TABLE history_exercises(record_id TEXT NOT NULL, exercise_id TEXT NOT NULL);
  CREATE INDEX history_record ON history_exercises(record_id);
  CREATE INDEX history_identity ON history_exercises(exercise_id, record_id);
  ${populate('1')}
  CREATE TRIGGER history_insert AFTER INSERT ON workout_records BEGIN
    DELETE FROM history_exercises WHERE record_id = NEW.id;
    ${populate('r.id = NEW.id')}
  END;
  CREATE TRIGGER history_update AFTER UPDATE OF id, exercise_records, is_deleted ON workout_records BEGIN
    DELETE FROM history_exercises WHERE record_id IN (OLD.id, NEW.id);
    ${populate('r.id = NEW.id')}
  END;
  CREATE TRIGGER history_delete AFTER DELETE ON workout_records BEGIN
    DELETE FROM history_exercises WHERE record_id = OLD.id;
  END;
  PRAGMA user_version = 14;
`
