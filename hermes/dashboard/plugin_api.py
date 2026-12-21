"""Only the last file reference is persisted. Re-read it when the chat opens."""
from pathlib import Path
from runpy import run_path
from fastapi import APIRouter

router = APIRouter()
plugin = run_path(str(Path(__file__).resolve().parents[1] / "__init__.py"))


@router.get("/view")
def view(session: str, sheet: str = ""):
    args = plugin["shown"](session)
    if not args:
        return {}
    if sheet:
        args = dict(path=args["path"], sheet=sheet)
    result = plugin["invoke"]("table_show", args)
    if sheet and "selection" in result:
        plugin["remember"](session, result["selection"])
    return {"view": result.get("view"), "error": result.get("error")}
