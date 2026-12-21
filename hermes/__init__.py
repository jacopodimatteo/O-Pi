"""One local Hermes profile. Keep workbook data outside the replaceable package."""
import json
import os
import subprocess
import threading
from hashlib import sha256
from pathlib import Path
from uuid import uuid4

from hermes_constants import get_hermes_home

PLUGIN = Path(__file__).resolve().parent
LOCK = threading.Lock()


def folder():
    return Path.home() / "O-Pi Tabellen"


def state_file(session):
    key = sha256(session.encode()).hexdigest()
    return get_hermes_home() / "plugin-data" / "tabellen" / (key + ".json")


def shown(session):
    try:
        return json.loads(state_file(session).read_bytes())
    except (OSError, ValueError):
        return None


def remember(session, selection):
    dest = state_file(session)
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix("." + uuid4().hex)
    tmp.write_text(json.dumps(selection), encoding="utf-8")
    tmp.replace(dest)


def invoke(name, args, before=None):
    folder().mkdir(exist_ok=True)
    node = PLUGIN / ("node.exe" if os.name == "nt" else "node")
    data = dict(name=name, args=args, shown=before, folder=str(folder()),
                backups=str(get_hermes_home() / "plugin-data" / "tabellen" / "backups"))
    proc = subprocess.run([str(node), str(PLUGIN / "worker.cjs")],
                          input=json.dumps(data).encode(), capture_output=True,
                          creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0), check=True)
    return json.loads(proc.stdout)


def handle(name, args):
    from gateway.session_context import get_session_env
    from hermes_cli.plugin_events import broadcast_plugin_event
    session = get_session_env("HERMES_SESSION_ID", "")
    if not session:
        return json.dumps({"error": "Bitte öffnen Sie ein Gespräch."})
    with LOCK:
        if folder().is_symlink():
            return json.dumps({"error": "Bitte verwenden Sie den ursprünglichen Tabellenordner."})
        if name == "table_list":
            folder().mkdir(exist_ok=True)
            return json.dumps(sorted(p.name for p in folder().iterdir() if p.is_file()
                              and not p.is_symlink() and not p.name.startswith("~$")
                              and p.suffix.lower() in (".xlsx", ".xlsm")))
        try:
            result = invoke(name, args, shown(session))
        except (OSError, ValueError, subprocess.SubprocessError):
            return json.dumps({"error": "Bitte prüfen Sie die Datei vor einem erneuten Versuch."})
        if "error" in result:
            return json.dumps(result, ensure_ascii=False)
        # A display failure after saving must never cause a second write.
        try:
            remember(session, result["selection"])
            broadcast_plugin_event("tabellen", "show", {"session": session})
        except Exception:
            return result["message"] + " Die Anzeige ist nicht verfügbar. Bitte wiederholen Sie nur die Anzeige."
        return result["message"]


GUIDE = (" Use only these tools for Excel. Reply in formal German (Sie) and in plain words: no formulas,"
         " function names, colour codes, tool names or menu paths unless the user asks. Call the pane the"
         " Tabellenfenster. Never repeat the table in chat. Change a workbook only when the user asks for"
         " that change. Charts are not possible here: say so in one sentence and change nothing.")


def register(ctx):
    schemas = json.loads((PLUGIN / "tools.json").read_bytes())
    schemas.append(dict(name="table_list", description="List available Excel filenames.",
                        inputSchema={"type": "object", "properties": {}}))
    for tool in schemas:
        params = tool["inputSchema"]
        if "path" in params["properties"]:
            params["properties"]["path"]["description"] = "Filename only in O-Pi Tabellen, e.g. Zahlen.xlsx."
        schema = dict(name=tool["name"], parameters=params, description=tool["description"] +
                      GUIDE)
        ctx.register_tool(name=tool["name"], toolset="tabellen", schema=schema,
                          handler=lambda args, _name=tool["name"], **kw: handle(_name, args))
