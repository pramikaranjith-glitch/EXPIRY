from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .database import engine, Base
from .config import CORS_ORIGINS
from . import models  # noqa: F401
from .routers import memories, evidence, decisions, dependencies, learning, dashboard, simulation, demo, collaboration
from .services.hindsight_service import hindsight
from .services.band_service import band_client


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield
    hindsight.close()


app = FastAPI(
    title="EXPIRY",
    description="Adaptive knowledge validity and memory expiry backend",
    version="0.2.0",
    lifespan=lifespan,
)
app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS,
                   allow_credentials=True, allow_methods=["*"], allow_headers=["*"])


@app.get("/", tags=["system"])
def root():
    return {"project": "EXPIRY", "tagline": "Even knowledge has an expiry date.", "status": "online"}


@app.get("/health", tags=["system"])
@app.get("/api/health", tags=["system"])
def health():
    from sqlalchemy import text
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        database = "reachable"
    except Exception as exc:
        database = f"unreachable ({type(exc).__name__})"
    hindsight_status = hindsight.health()
    return {"status": "healthy" if database == "reachable" else "degraded", "version": "0.2.0",
            "database": database, "hindsight": hindsight_status,
            "band": {"configured": band_client.configured}}


app.include_router(memories.router)
app.include_router(evidence.router)
app.include_router(decisions.router)
app.include_router(dependencies.router)
app.include_router(learning.router)
app.include_router(dashboard.router)
app.include_router(simulation.router)
app.include_router(demo.router)
app.include_router(collaboration.router)
