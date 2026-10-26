# Python Backend Migration Notes

## Runtime baseline

- Python 3.12+
- FastAPI + Uvicorn
- Pydantic settings for environment config
- Structured error contract matching `docs/api-contract.md`

## Migration status

- Python is now the primary backend runtime.
- The active repository backend is Python-only.
- Any Go fallback is considered historical and external to this repo (for example, legacy image tags).

## Rollback strategy

1. Prefer rollback to last stable Python image tag.
2. If rollback is needed, keep changes within Python image history whenever possible.
3. After incident mitigation, document root cause and promote a fixed Python image.

## Legacy fallback decommission plan

1. Confirm no active deployment references legacy Go images.
2. Remove legacy image tags from operational runbooks.
3. Keep rollback runbooks Python-only.
