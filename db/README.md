# db/

SQL that people and CI run by hand against a database. **The tables themselves are not made here**: every table comes
from `src/lib/persistence/schema.ts`, which the site applies by itself when it starts. (The older `migrations/` folder
is an early draft that was never applied.)

| File | What it does | Safe on the live database? |
| --- | --- | --- |
| `tests/cerebro_schema_assert.sql` | Checks that every Cerebro compliance table, index, lock and rule is in place (`npm run cerebro:schema-check`) | Yes, it only reads |
| `tests/cerebro_audit_immutability_smoke.sql` | Tries to change and delete an audit line and fails if either works, then undoes everything (`npm run cerebro:smoke`) | It undoes itself, but use a test database |
| `maintenance/cerebro_retention.sql` | Runs the clean-up once | **No.** It moves and removes rows. Owner's yes and a fresh backup first |
| `queries/cerebro_weekly_lo_digest.sql` | Last week per loan officer: sent, stopped, waiting | Yes, it only reads |

See `docs/CEREBRO_COMPLIANCE.md`.
