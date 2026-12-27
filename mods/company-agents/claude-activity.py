#!/usr/bin/env python3
"""Report Claude Code's running shell commands and sub-agents to its Herdr desk.

Writes the same terminal labels Pixel HQ's Hermes plugin writes, so the office shows
runners and LEDs for shell commands and interns for sub-agents:
  agent.jobs          Bash commands in flight
  agent.jobs_started  their start times (ms since epoch, oldest first), so Pixel HQ can
                      turn a job amber after a minute without this hook running again
  agent.threads       sub-agents running

Usage (from Claude Code hooks, JSON on stdin):
  claude-activity.py job-start | job-end | sub-start | sub-end | turn-end | stop | reset
"stop" is turn-end plus: the agent's last reply goes to ~/.local/state/pixel-hq/last/<terminal>.json
({"at": epoch seconds, "text": ...}), which the Pixel HQ kanban shows on the finished task's card.
Session log: every Claude Code session on this machine (inside Herdr or not) gets one entry in
~/.local/state/pixel-hq/claude-sessions.json ({"at": epoch seconds, "sessions": [newest first]}), shown by the
Usage dialog's RIWAYAT SESI tab. It is driven by the payload's hook_event_name (UserPromptSubmit, Stop,
SessionEnd), so the hooks already installed are enough. Model, cost and tokens come from the small file the
status line writes per session (session-usage/<id>.json); the staff name from staff.json ({terminal: name}).
The labels and the last reply need a Herdr terminal (HC_TERMINAL_ID). Never fails the hook.

Setup (merges into ~/.claude/settings.json, keeps your other hooks, backs it up first):
  python3 claude-activity.py install      add the hooks (safe to run again)
  python3 claude-activity.py uninstall    remove only the hooks this script added
"""
import fcntl
import json
import os
import shutil
import subprocess
import sys
import time

STALE_JOB_MS = 2 * 3600 * 1000       # a command missing its end event is dropped after 2h
STALE_SUB_MS = 6 * 3600 * 1000       # a sub-agent missing its stop event after 6h
MAX_STARTED = 20
SESSION_DAYS = 90                    # session log entries older than this are dropped
MAX_SESSIONS = 500                   # and only this many are kept
MAX_PROMPT = 500
MAX_REPLY = 2000


HOOKS = [  # (event, matcher, action)
    ("PreToolUse", "Bash", "job-start"),
    ("PostToolUse", "Bash", "job-end"),
    ("PostToolUseFailure", "Bash", "job-end"),
    ("SubagentStart", None, "sub-start"),
    ("SubagentStop", None, "sub-end"),
    ("UserPromptSubmit", None, "turn-end"),
    ("Stop", None, "stop"),
    ("SessionStart", "^(startup|resume|clear)$", "reset"),
    ("SessionEnd", None, "reset"),
]


def setup(remove: bool) -> None:
    path = os.path.expanduser("~/.claude/settings.json")
    try:
        with open(path) as fh:
            cfg = json.load(fh)
    except FileNotFoundError:
        cfg = {}
    except ValueError:
        sys.exit(f"{path} is not valid JSON; left untouched")
    if not isinstance(cfg, dict):
        sys.exit(f"{path} is not a JSON object; left untouched")
    if os.path.exists(path) and not os.path.exists(path + ".pixel-hq.bak"):
        shutil.copy2(path, path + ".pixel-hq.bak")  # keeps the very first original
    me = os.path.abspath(__file__)
    mark = "claude-activity.py"
    hooks = cfg.setdefault("hooks", {})
    for event, matcher, action in HOOKS:
        groups = hooks.setdefault(event, [])
        for g in groups:  # drop our earlier entries (also makes install idempotent)
            g["hooks"] = [h for h in g.get("hooks", []) if mark not in h.get("command", "")]
        groups[:] = [g for g in groups if g.get("hooks")]
        if not remove:
            group = {"hooks": [{"type": "command", "command": f'python3 -I "{me}" {action}'}]}
            if matcher:
                group["matcher"] = matcher
            groups.append(group)
        if not groups:
            del hooks[event]
    if not hooks:
        del cfg["hooks"]
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as fh:
        json.dump(cfg, fh, indent=2)
        fh.write("\n")
    print(("Removed" if remove else "Installed") + f" Pixel HQ hooks in {path} (backup: {path}.pixel-hq.bak)")


def last_reply(payload: dict) -> str:
    """The agent's last reply: from the hook payload when Claude Code sends it, else from the transcript."""
    text = payload.get("last_assistant_message")
    if isinstance(text, str) and text.strip():
        return text.strip()
    path = payload.get("transcript_path")
    if not isinstance(path, str) or not os.path.isfile(path):
        return ""
    last = ""
    try:
        with open(path, encoding="utf-8", errors="replace") as fh:
            fh.seek(max(0, os.path.getsize(path) - 2_000_000))  # only the tail: transcripts grow large
            for line in fh:
                try:
                    ev = json.loads(line)
                except Exception:
                    continue
                msg = ev.get("message") if isinstance(ev, dict) else None
                if not isinstance(msg, dict) or msg.get("role") != "assistant":
                    continue
                content = msg.get("content")
                if isinstance(content, str):
                    parts = [content]
                elif isinstance(content, list):
                    parts = [c.get("text", "") for c in content if isinstance(c, dict) and c.get("type") == "text"]
                else:
                    parts = []
                joined = "\n".join(p for p in parts if p).strip()
                if joined:
                    last = joined
    except Exception:
        return ""
    return last


def save_reply(term: str, payload: dict) -> None:
    text = last_reply(payload)
    if not text:
        return
    folder = os.path.expanduser("~/.local/state/pixel-hq/last")
    os.makedirs(folder, exist_ok=True)
    tmp = os.path.join(folder, f"{term}.json.tmp")
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump({"at": int(time.time()), "text": text[-4000:]}, fh, ensure_ascii=False)
    os.replace(tmp, os.path.join(folder, f"{term}.json"))


def read_json(path: str):
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    except Exception:
        return None


def log_session(term: str, payload: dict) -> None:
    event = payload.get("hook_event_name")
    sid = payload.get("session_id")
    if event not in ("UserPromptSubmit", "Stop", "SessionEnd"):
        return
    if not isinstance(sid, str) or not sid.replace("-", "").isalnum() or len(sid) > 100:
        return  # the id also names a file
    state = os.path.expanduser("~/.local/state/pixel-hq")
    os.makedirs(state, exist_ok=True)
    path = os.path.join(state, "claude-sessions.json")
    now = int(time.time())
    with open(path + ".lock", "a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        try:
            with open(path, encoding="utf-8") as fh:
                raw = fh.read()
        except FileNotFoundError:
            raw = ""
        try:
            sessions = json.loads(raw)["sessions"] if raw.strip() else []
            sessions = [s for s in sessions if isinstance(s, dict)]
        except Exception:
            os.replace(path, path + ".rusak")  # unreadable: keep it aside instead of overwriting it
            sessions = []
        entry = next((s for s in sessions if s.get("id") == sid), None)
        if entry is None:
            if event == "SessionEnd":
                return  # opened and closed without a prompt: nothing to record
            entry = {"id": sid, "start": now, "turns": 0, "cwd": str(payload.get("cwd") or "")}
        else:
            sessions.remove(entry)
        entry["updated"] = now
        entry.pop("ended", None)  # a resumed session is open again
        if term:
            entry["term"] = term
            names = read_json(os.path.join(state, "staff.json"))
            if isinstance(names, dict) and isinstance(names.get(term), str):
                entry["staff"] = names[term]
        if isinstance(payload.get("transcript_path"), str):
            entry["transcript"] = payload["transcript_path"]
        if event == "UserPromptSubmit":
            entry["turns"] = entry.get("turns", 0) + 1
            prompt = str(payload.get("prompt") or "").strip()
            # the first real prompt names the session; a slash command only until one comes
            old = entry.get("prompt", "")
            if prompt and (not old or (old.startswith("/") and not prompt.startswith("/"))):
                entry["prompt"] = prompt[:MAX_PROMPT]
        elif event == "Stop":
            reply = last_reply(payload)
            if reply:
                entry["reply"] = reply[-MAX_REPLY:]
        else:
            entry["ended"] = now
        usage = read_json(os.path.join(state, "session-usage", f"{sid}.json"))
        if isinstance(usage, dict):
            for key in ("model", "tokens"):
                if usage.get(key):
                    entry[key] = usage[key]
            if isinstance(usage.get("cost"), (int, float)):
                entry["cost"] = max(usage["cost"], entry.get("cost", 0))  # may restart at 0 on resume

        sessions.insert(0, entry)
        cutoff = now - SESSION_DAYS * 86400
        sessions = [s for s in sessions if s.get("updated", 0) >= cutoff][:MAX_SESSIONS]
        tmp = path + ".tmp"
        with open(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as fh:
            json.dump({"at": now, "sessions": sessions}, fh, ensure_ascii=False, separators=(",", ":"))
        os.replace(tmp, path)

    if event == "SessionEnd":  # once per session: sweep old per-session usage files
        folder = os.path.join(state, "session-usage")
        if os.path.isdir(folder):
            for name in os.listdir(folder):
                f = os.path.join(folder, name)
                try:
                    if os.path.getmtime(f) < now - SESSION_DAYS * 86400:
                        os.remove(f)
                except OSError:
                    pass


def main() -> None:
    action = sys.argv[1] if len(sys.argv) > 1 else ""
    if action in ("install", "uninstall"):
        return setup(action == "uninstall")
    term = os.environ.get("HC_TERMINAL_ID", "")
    if not term.replace("-", "").isalnum():
        term = ""
    if not action:
        return
    try:
        payload = json.load(sys.stdin)
    except Exception:
        payload = {}
    if not isinstance(payload, dict):
        payload = {}
    try:
        log_session(term, payload)
    except Exception:
        pass
    if not term:
        return
    if action == "stop":
        try:
            save_reply(term, payload)
        except Exception:
            pass
        action = "turn-end"
    # PIXELHQ_HC (hc.exe Windows) cuma buat terminal Herdr Windows; HC_TERMINAL_SOCKET = terminal herdr-core di WSL
    # sendiri (lihat claude-statusline.sh).
    windows_hc = None if os.environ.get("HC_TERMINAL_SOCKET") else os.environ.get("PIXELHQ_HC")
    hc = windows_hc or shutil.which("hc") or os.path.expanduser("~/.local/bin/hc")
    if not os.path.exists(hc):
        return

    base = os.environ.get("XDG_RUNTIME_DIR") or os.path.expanduser("~/.cache")
    folder = os.path.join(base, "hc-desk-activity")
    os.makedirs(folder, mode=0o700, exist_ok=True)
    path = os.path.join(folder, f"{term}.json")
    now = int(time.time() * 1000)

    with open(path, "a+") as fh:
        fcntl.flock(fh, fcntl.LOCK_EX)
        fh.seek(0)
        try:
            state = json.loads(fh.read() or "{}")
        except Exception:
            state = {}
        jobs = state.get("jobs", {})
        subs = state.get("subs", {})
        last = state.get("last")

        tool_id = str(payload.get("tool_use_id") or "")
        agent_id = str(payload.get("agent_id") or "")
        if action == "job-start" and tool_id:
            jobs[tool_id] = now
        elif action == "job-end" and tool_id:
            jobs.pop(tool_id, None)
        elif action == "sub-start":
            subs[agent_id or f"anon-{now}"] = now
        elif action == "sub-end":
            if agent_id and agent_id in subs:
                subs.pop(agent_id)
            elif subs:  # no id given: retire the oldest
                subs.pop(min(subs, key=subs.get))
        elif action == "turn-end":
            jobs = {}  # foreground commands are all over when a turn ends; sub-agents may run on
        elif action == "reset":
            jobs, subs = {}, {}

        jobs = {k: v for k, v in jobs.items() if now - v < STALE_JOB_MS}
        subs = {k: v for k, v in subs.items() if now - v < STALE_SUB_MS}
        started = sorted(jobs.values())[:MAX_STARTED]
        labels = {
            "agent.jobs": str(len(jobs)),
            "agent.jobs_started": ",".join(str(s) for s in started),
            "agent.threads": str(len(subs)),
        }
        if labels != last:
            try:
                # fire and forget: the hook must not wait on Herdr (a later event fixes any lost label)
                subprocess.Popen([hc, "label", term, *(f"{k}={v}" for k, v in labels.items())],
                                 stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                 stderr=subprocess.DEVNULL, start_new_session=True)
                last = labels
            except Exception:
                pass

        fh.seek(0)
        fh.truncate()
        fh.write(json.dumps({"jobs": jobs, "subs": subs, "last": last}))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        pass
