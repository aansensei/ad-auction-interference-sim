"""HTTP API for experiments.

uvicorn service.api:app    # then open http://127.0.0.1:8000/docs

Set DATABASE_URL to keep the runs in Postgres, where service/worker.py does them.
Without it they stay in memory and in the queue, which is enough to try the API.

A run takes seconds to minutes, so POST only puts it in the queue and returns its id.
No API key and no size limit yet (C14), so keep it on your own machine.
"""

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from service.postgres import PostgresStore
from service.schemas import RunConfig
from service.store import MemoryStore


def explain(error):
    """1 pydantic error -> which setting is wrong and why."""
    path = [str(part) for part in error["loc"] if part not in ("body", "path")]
    if error["type"] == "json_invalid":
        return {"field": "body", "message": "is not valid JSON"}
    return {
        "field": ".".join(path) or "body",
        "message": error["msg"].removeprefix("Value error, "),
    }


def store_from_env():
    url = os.environ.get("DATABASE_URL")
    return PostgresStore(url) if url else MemoryStore()


def create_app(store=None):
    store = store_from_env() if store is None else store

    @asynccontextmanager
    async def lifespan(app):
        store.setup()  # at start, not at import: importing this file needs no database
        yield

    app = FastAPI(title="Ad auction experiments", lifespan=lifespan)

    @app.exception_handler(RequestValidationError)
    def bad_request(request: Request, exc: RequestValidationError):
        # the default answer repeats the input, which breaks on NaN
        return JSONResponse({"detail": [explain(e) for e in exc.errors()]}, status_code=422)

    def find(run_id):
        run = store.get(run_id)
        if run is None:
            raise HTTPException(404, f"no run with id {run_id}")
        return run

    def find_done(run_id):
        run = find(run_id)
        if run.status == "failed":
            raise HTTPException(409, f"run {run_id} failed: {run.error}")
        if run.status != "done":
            raise HTTPException(409, f"run {run_id} is {run.status}, no results yet")
        return run

    @app.post("/runs", status_code=202)
    def create_run(config: RunConfig, response: Response):
        run = store.create(config.model_dump())
        response.headers["Location"] = f"/runs/{run.id}"
        return {"run_id": run.id, "status": run.status}

    @app.get("/runs/{run_id}")
    def get_run(run_id: int):
        run = find(run_id)
        return {"run_id": run.id, "status": run.status, "error": run.error, "config": run.config}

    @app.get("/runs/{run_id}/results")
    def get_results(run_id: int):
        """Cluster counts auctions nobody won as arm 0, so do not compare its auctions by arm."""
        return {"run_id": run_id, **find_done(run_id).results}

    @app.get("/runs/{run_id}/metrics.parquet", response_class=Response)
    def get_metrics(run_id: int):
        # the whole table, for an estimator of your own
        find_done(run_id)
        return Response(
            store.metrics(run_id),
            media_type="application/vnd.apache.parquet",
            headers={"Content-Disposition": f'attachment; filename="run-{run_id}-metrics.parquet"'},
        )

    return app


app = create_app()
