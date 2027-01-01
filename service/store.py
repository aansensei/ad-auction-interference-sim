"""Where runs are kept. In memory for now: a restart forgets them, and only 1 process sees them.

C13 replaces this class with one on Postgres that has the same methods.
"""

import threading
from dataclasses import dataclass, replace


@dataclass(frozen=True)
class Run:
    id: int
    config: dict
    status: str = "queued"  # queued -> running -> done or failed
    results: dict | None = None
    metrics: bytes | None = None  # the metrics.parquet file
    error: str | None = None


class MemoryStore:
    def __init__(self):
        self._runs = {}
        self._lock = threading.Lock()  # FastAPI answers requests from several threads

    def create(self, config):
        with self._lock:
            run = Run(len(self._runs) + 1, config)
            self._runs[run.id] = run
        return run

    def get(self, run_id):
        """The run, or None if there is no such id."""
        return self._runs.get(run_id)

    def start(self, run_id):
        self._move(run_id, "queued", status="running")

    def finish(self, run_id, results, metrics):
        self._move(run_id, "running", status="done", results=results, metrics=metrics)

    def fail(self, run_id, error):
        self._move(run_id, "running", status="failed", error=error)

    def _move(self, run_id, expected, **changes):
        with self._lock:
            run = self._runs[run_id]
            if run.status != expected:
                raise ValueError(f"run {run_id} is {run.status}, expected {expected}")
            self._runs[run_id] = replace(run, **changes)
