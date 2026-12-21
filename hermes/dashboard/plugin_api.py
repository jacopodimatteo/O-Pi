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


@router.get("/stamp")
def stamp(session: str):
    """Changes when someone saves the shown workbook, for example in Excel."""
    args = plugin["shown"](session)
    try:
        info = (plugin["folder"]() / args["path"]).stat()
    except (OSError, KeyError, TypeError):
        return {}
    return {"stamp": f"{info.st_mtime_ns}-{info.st_size}"}
