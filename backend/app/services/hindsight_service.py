import asyncio
from concurrent.futures import ThreadPoolExecutor
from hindsight_client import Hindsight
from ..config import HINDSIGHT_BASE_URL, HINDSIGHT_API_KEY, HINDSIGHT_BANK_ID


class HindsightService:
    """Thread-safe Hindsight client wrapper running all async aiohttp calls on a single dedicated loop thread."""

    def __init__(self):
        self.bank_id = HINDSIGHT_BANK_ID
        self._client = None
        self._loop = None
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="hindsight-io")

    def _run_on_worker(self, fn):
        if not HINDSIGHT_BASE_URL or not HINDSIGHT_API_KEY:
            raise RuntimeError("Hindsight is not configured")
        future = self._executor.submit(self._execute_with_loop, fn)
        return future.result(timeout=30)

    def _execute_with_loop(self, fn):
        if self._loop is None or self._loop.is_closed():
            self._loop = asyncio.new_event_loop()
        asyncio.set_event_loop(self._loop)
        if self._client is None:
            self._client = Hindsight(base_url=HINDSIGHT_BASE_URL, api_key=HINDSIGHT_API_KEY)
        return fn(self._client)

    def _get_client(self):
        if not HINDSIGHT_BASE_URL or not HINDSIGHT_API_KEY:
            raise RuntimeError("Hindsight is not configured")
        if self._client is None:
            self._client = Hindsight(base_url=HINDSIGHT_BASE_URL, api_key=HINDSIGHT_API_KEY)
        return self._client

    def health(self) -> dict:
        try:
            self._run_on_worker(
                lambda client: client.recall(bank_id=self.bank_id, query="EXPIRY connection health", max_tokens=64)
            )
            return {"configured": True, "reachable": True}
        except Exception as exc:
            return {
                "configured": bool(HINDSIGHT_BASE_URL and HINDSIGHT_API_KEY),
                "reachable": False,
                "error": type(exc).__name__,
            }

    def retain_memory(self, content: str, **kwargs):
        return self._run_on_worker(lambda client: client.retain(bank_id=self.bank_id, content=content, **kwargs))

    def recall_relevant_memories(self, query: str, limit: int = 20):
        results = self._run_on_worker(
            lambda client: client.recall(bank_id=self.bank_id, query=query, max_tokens=min(limit * 256, 4096))
        )
        return list(getattr(results, "results", []) or [])

    def retain_validation_outcome(self, content: str):
        return self.retain_memory(content)

    def recall_past_validation_experiences(self, query: str):
        return self.recall_relevant_memories(query)

    def retain_new_evidence(self, content: str, **kwargs):
        return self.retain_memory(content, **kwargs)

    def close(self):
        if self._client is not None:
            try:
                self._run_on_worker(lambda client: client.close())
            except Exception:
                pass
            self._client = None
        if self._loop is not None and not self._loop.is_closed():
            try:
                self._loop.close()
            except Exception:
                pass
            self._loop = None


hindsight = HindsightService()
