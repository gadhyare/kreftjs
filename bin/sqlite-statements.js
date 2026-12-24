/*
 * Keeps the prepared statements of one SQLite connection, so the same SQL is not prepared again for every query.
 *
 *   const statements = keepStatements(conn)
 *   statements.forRows(sql).all(5)      a statement whose rows are read
 *   statements.forChange(sql).run(5)    a statement that only changes rows
 *   statements.forget()                 after conn.exec(…), which may have changed the tables
 *
 * A kept statement remembers the names of its columns. When the tables change (`kreft migrate` in another terminal), a
 * kept `SELECT *` would leave out the new column, or fail with "Cannot get name of column 2". So forRows() first asks
 * SQLite for its schema version, which costs less than preparing, and starts again when it is another one.
 */
const { forgetOldest } = require('./backend/forget-oldest.js');

const MAX_KEPT = 200;
const MAX_SQL_LENGTH = 2000; // an insert of many rows at once is long, and seldom comes back exactly the same
const READS_OR_CHANGES_ROWS = /^\s*(?:select|with|insert|update|delete|replace)\b/i;

function keepStatements(conn) {
  const kept = new Map(); // SQL → its prepared statement
  const schemaVersion = conn.prepare('PRAGMA schema_version');
  let keptForVersion = null;
  let paused = false;

  function statementFor(sql) {
    if (paused) return conn.prepare(sql);
    const existing = kept.get(sql);
    if (existing) return existing;
    const statement = conn.prepare(sql);
    if (!READS_OR_CHANGES_ROWS.test(sql)) {
      // CREATE TEMP TABLE, ATTACH …: these change what a name means without a new schema version
      kept.clear();
      return statement;
    }
    if (sql.length > MAX_SQL_LENGTH) return statement;
    if (kept.size >= MAX_KEPT) forgetOldest(kept);
    kept.set(sql, statement);
    return statement;
  }

  function forgetAfterSchemaChange() {
    const version = schemaVersion.get().schema_version;
    if (version === keptForVersion) return;
    kept.clear();
    // SQLite itself still has the old tables in memory, and would prepare the next statement with their old columns.
    // Running any statement that reads a table makes it load them again.
    conn.prepare('SELECT 1 FROM sqlite_master LIMIT 1').all();
    keptForVersion = version;
  }

  return {
    forRows(sql) {
      if (!paused) forgetAfterSchemaChange();
      return statementFor(sql);
    },
    // the result of run() has no columns, so a changed table cannot make it wrong
    forChange: statementFor,
    forget() { kept.clear(); },
    // SQLite asks a read guard (guardReads in db.js) while it prepares: a statement from before the guard would pass it
    pause() { paused = true; },
    resume() { paused = false; },
  };
}

module.exports = { keepStatements };
