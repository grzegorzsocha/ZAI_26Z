import json
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.responses import JSONResponse

from app.database import engine, run_migrations, seed_admin
from app.errors import register_exception_handlers
from app.middleware import ContentNegotiationAndSecurityMiddleware
from app.routers import auth, measurements, sensors, series, system

logger = logging.getLogger(__name__)


class UTF8JSONResponse(JSONResponse):
    def render(self, content) -> bytes:
        return json.dumps(content, ensure_ascii=False).encode("utf-8")


@asynccontextmanager
async def lifespan(_: FastAPI):
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    await run_migrations()
    await seed_admin()
    yield
    await engine.dispose()


app = FastAPI(
    title="System Monitoringu IoT — Serie pomiarowe",
    version="1.0.0",
    lifespan=lifespan,
    redirect_slashes=False,
    default_response_class=UTF8JSONResponse,
)
app.add_middleware(ContentNegotiationAndSecurityMiddleware)
register_exception_handlers(app)
app.include_router(system.router)
app.include_router(auth.router)
app.include_router(series.router)
app.include_router(sensors.router)
app.include_router(measurements.router)
