"""Runs kept in Postgres, which is also the queue. Same methods as MemoryStore.

Each call opens its own connection. That takes a few ms, and a run takes seconds.
"""

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Json

from service.store import Run

STALE_SEC = 60  # no heartbeat for this long: the worker is dead
MAX_TRIES = 3

# json, not jsonb: it gives back exactly the text we put in, in the same order
TABLE = """
CREATE TABLE IF NOT EXISTS runs (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    config json NOT NULL,
    status text NOT NULL DEFAULT 'queued'
        CHECK (status IN ('queued', 'running', 'done', 'failed')),
    tries int NOT NULL DEFAULT 0,
    heartbeat_at timestamptz,
    results json,
    metrics bytea,
    error text,
    created_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS runs_todo ON runs (id) WHERE status IN ('queued', 'running');
"""
SETUP_LOCK = 1307  # any number, but the same one in every process

GIVE_UP = """
UPDATE runs
SET status = 'failed', finished_at = now(),
    error = 'the worker stopped ' || tries || ' times before finishing'
WHERE status = 'running' AND tries >= %(max_tries)s
    AND heartbeat_at < now() - make_interval(secs => %(stale)s)
"""

# SKIP LOCKED: a row another worker is taking right now is passed over, not waited for
CLAIM = """
WITH next AS MATERIALIZED (
    SELECT id FROM runs
    WHERE status = 'queued' OR (
        status = 'running' AND tries < %(max_tries)s
        AND heartbeat_at < now() - make_interval(secs => %(stale)s)
    )
    ORDER BY id LIMIT 1
    FOR UPDATE SKIP LOCKED
)
UPDATE runs SET status = 'running', tries = tries + 1, heartbeat_at = now()
FROM next WHERE runs.id = next.id
RETURNING runs.id, config, status, tries
"""

# a worker that was only slow may come back after its run was given to somebody else.
# then tries has gone up, and nothing it writes gets through
OURS = "WHERE id = %(id)s AND status = 'running' AND tries = %(tries)s"


class PostgresStore:
    def __init__(self, url, stale_sec=STALE_SEC, max_tries=MAX_TRIES):
        self._url = url
        self._limits = {"stale": stale_sec, "max_tries": max_tries}

    def _connect(self):
        return psycopg.connect(self._url, row_factory=dict_row, connect_timeout=10)

    def setup(self):
        """Create the table if it is not there yet."""
        with self._connect() as con:
            # IF NOT EXISTS can still fail when 2 processes start together, so one at a time
            con.execute("SELECT pg_advisory_xact_lock(%s)", [SETUP_LOCK])
            con.execute(TABLE)

    def create(self, config):
        with self._connect() as con:
            row = con.execute(
                "INSERT INTO runs (config) VALUES (%s) RETURNING id", [Json(config)]
            ).fetchone()
        return Run(row["id"], config)

    def get(self, run_id):
        with self._connect() as con:
            row = con.execute(
                "SELECT id, config, status, tries, results, error FROM runs WHERE id = %s",
                [run_id],
            ).fetchone()
        return Run(**row) if row else None

    def metrics(self, run_id):
        with self._connect() as con:
            row = con.execute(
                "SELECT metrics FROM runs WHERE id = %s", [run_id], binary=True
            ).fetchone()
        return row["metrics"] if row else None

    def claim(self):
        """Take the oldest run that is queued or whose worker died, or None."""
        with self._connect() as con:
            con.execute(GIVE_UP, self._limits)
            row = con.execute(CLAIM, self._limits).fetchone()
        return Run(**row) if row else None

    def heartbeat(self, run):
        return self._update(run, "heartbeat_at = now()")

    def finish(self, run, results, metrics):
        return self._update(
            run,
            "status = 'done', results = %(results)s, metrics = %(metrics)s, finished_at = now()",
            results=Json(results),
            metrics=metrics,
        )

    def fail(self, run, error):
        # Postgres text cannot hold a 0 byte
        return self._update(
            run,
            "status = 'failed', error = %(error)s, finished_at = now()",
            error=error.replace("\0", ""),
        )

    def _update(self, run, changes, **values):
        values.update(id=run.id, tries=run.tries)
        with self._connect() as con:
            return con.execute(f"UPDATE runs SET {changes} {OURS}", values).rowcount == 1
