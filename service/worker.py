"""Takes queued runs from Postgres and does them one by one. Start more workers for more speed.

DATABASE_URL=postgresql://localhost/postgres python -m service.worker

Stop it any way you like. Another worker picks up the unfinished run about a minute later.
"""

import logging
import os
import sys
import threading
import time
from contextlib import contextmanager

import psycopg

from service import jobs
from service.postgres import PostgresStore

HEARTBEAT_SEC = 10  # well below STALE_SEC, so a few missed beats are fine
POLL_SEC = 1

log = logging.getLogger(__name__)


@contextmanager
def heartbeats(store, run, every):
    """Keep saying "I am still alive" from a second thread while the simulator is busy."""
    stop = threading.Event()

    def beat():
        while not stop.wait(every):
            try:
                if not store.heartbeat(run):
                    log.warning("run %s was given to another worker", run.id)
                    return
            except psycopg.Error as e:
                log.warning("no heartbeat for run %s: %s", run.id, e)

    thread = threading.Thread(target=beat, daemon=True)
    thread.start()
    try:
        yield
    finally:
        stop.set()
        thread.join()


def work_once(store, heartbeat_sec=HEARTBEAT_SEC):
    """Do 1 run. Returns False if there was nothing to do."""
    run = store.claim()
    if run is None:
        return False
    log.info("run %s started, try %s", run.id, run.tries)
    with heartbeats(store, run, heartbeat_sec):
        saved = jobs.execute(store, run)
    log.info("run %s %s", run.id, "saved" if saved else "dropped, another worker has it")
    return True


def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    url = os.environ.get("DATABASE_URL")
    if not url:
        sys.exit("set DATABASE_URL to the address of the Postgres database")
    store = PostgresStore(url)
    store.setup()
    log.info("waiting for runs")
    while True:
        try:
            busy = work_once(store)
        except psycopg.OperationalError as e:
            # the database is away for a moment. an unsaved run is done again once it is stale
            log.warning("database problem: %s", e)
            busy = False
        if not busy:
            time.sleep(POLL_SEC)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
