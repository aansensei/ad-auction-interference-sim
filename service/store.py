"""What a run is, and a store that keeps runs in memory.

In memory: a restart forgets them, and only 1 process sees them. Good for tests and for trying
the API. PostgresStore in service/postgres.py has the same methods and is the real one.
"""

import threading
from dataclasses import dataclass, replace


@dataclass(frozen=True)
class Run:
    id: int
    config: dict
    status: str = "queued"  # queued -> running -> done or failed
    tries: int = 0  # how many times a worker took this run
    results: dict | None = None
    error: str | None = None


class MemoryStore:
    def __init__(self):
        self._runs = {}
        self._metrics = {}
        self._lock = threading.Lock()  # FastAPI answers requests from several threads

    def setup(self):
        pass

    def create(self, config):
        with self._lock:
            run = Run(len(self._runs) + 1, config)
            self._runs[run.id] = run
        return run

    def get(self, run_id):
        """The run, or None if there is no such id."""
        return self._runs.get(run_id)

    def metrics(self, run_id):
        """The metrics.parquet file as bytes. Not part of Run: it is big, and rarely needed."""
        return self._metrics.get(run_id)

    def claim(self):
        """Take the oldest queued run, or None if there is nothing to do."""
        with self._lock:
            for run in self._runs.values():
                if run.status == "queued":
                    return self._save(run, status="running", tries=run.tries + 1)
        return None

    # the 3 below return False if the run is no longer ours, and then change nothing

    def heartbeat(self, run):
        return self._is_ours(run)

    def finish(self, run, results, metrics):
        with self._lock:
            if not self._is_ours(run):
                return False
            self._metrics[run.id] = metrics
            self._save(run, status="done", results=results)
        return True

    def fail(self, run, error):
        with self._lock:
            if not self._is_ours(run):
                return False
            self._save(run, status="failed", error=error)
        return True

    def _is_ours(self, run):
        now = self._runs[run.id]
        return now.status == "running" and now.tries == run.tries

    def _save(self, run, **changes):
        self._runs[run.id] = replace(run, **changes)
        return self._runs[run.id]
