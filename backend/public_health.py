"""Periodic checks of the public endpoint from the running Render service."""

import asyncio
import logging
from datetime import datetime, time
from urllib.request import urlopen
from zoneinfo import ZoneInfo

PUBLIC_HEALTH_URL = "https://navajo.ferranteai.ch/healthz"
INTERVAL_SECONDS = 8 * 60
logger = logging.getLogger("uvicorn.error")


def check_public_health() -> None:
    try:
        with urlopen(PUBLIC_HEALTH_URL, timeout=5) as response:
            if response.status != 200:
                logger.warning("Public health check returned HTTP %s.", response.status)
    except OSError as exc:
        logger.warning("Public health check failed: %s", exc)


async def poll_public_health() -> None:
    zurich = ZoneInfo("Europe/Zurich")
    loop = asyncio.get_running_loop()
    while True:
        now = datetime.now(zurich)
        if now.hour < 6:
            opens_at = datetime.combine(now.date(), time(6), tzinfo=zurich)
            await asyncio.sleep(opens_at.timestamp() - now.timestamp())
            continue

        next_check = loop.time() + INTERVAL_SECONDS
        await asyncio.to_thread(check_public_health)
        await asyncio.sleep(max(0, next_check - loop.time()))
