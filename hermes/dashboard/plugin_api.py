"""Only the last file reference is persisted. Re-read it when the chat opens."""
import json
from pathlib import Path
from runpy import run_path
from fastapi import APIRouter

router = APIRouter()
plugin = run_path(str(Path(__file__).resolve().parents[1] / "__init__.py"))


@router.get("/view")
def view(session: str):
    path = plugin["state_file"](session)
    if not path.exists():
        return {}
    args = json.loads(path.read_bytes())
    result = plugin["invoke"]("table_show", args)
    return {"view": result.get("view"), "error": result.get("error")}
