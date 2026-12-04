"""SQLite persistente. Solo se precarga 1 administrador; ningún estudiante/mentor/postulación."""
import json
import os
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from catalog import example_projects

BASE = Path(__file__).resolve().parent
DB_PATH = Path(os.environ.get("INVESTIGATE_DB", str(BASE / "data" / "investigate.sqlite3")))

def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")

def uid():
    return uuid.uuid4().hex

def dumps(value):
    return json.dumps(value, ensure_ascii=False)

def loads(value, default):
    try:
        return json.loads(value) if value is not None else default
    except (ValueError, TypeError):
        return default

def connect():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(str(DB_PATH), timeout=15)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("PRAGMA journal_mode=WAL")
    return db

def initialize(password_hash: str, admin_email: str):
    with connect() as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
          password_hash TEXT NOT NULL, is_admin INTEGER NOT NULL DEFAULT 0,
          must_change_password INTEGER NOT NULL DEFAULT 0,
          mentor_lab TEXT, mentor_request_lab TEXT,
          career TEXT DEFAULT '', cycle TEXT DEFAULT '', country TEXT DEFAULT 'Perú', bio TEXT DEFAULT '',
          interests TEXT NOT NULL DEFAULT '[]', skills TEXT NOT NULL DEFAULT '[]',
          hours_min INTEGER, hours_max INTEGER, days TEXT NOT NULL DEFAULT '[]',
          cv_name TEXT, cv_storage TEXT, cv_size INTEGER, explored_at TEXT,
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS projects (
          id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, lab TEXT NOT NULL,
          area TEXT NOT NULL, line TEXT NOT NULL DEFAULT '', skills TEXT NOT NULL DEFAULT '[]',
          hours INTEGER NOT NULL, days TEXT NOT NULL DEFAULT '[]', mode TEXT NOT NULL,
          description TEXT NOT NULL, tasks TEXT NOT NULL, requirements TEXT NOT NULL,
          duration TEXT NOT NULL, location TEXT NOT NULL, max_admitted INTEGER NOT NULL,
          closes_at TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'publicada',
          lead_name TEXT DEFAULT '', team TEXT DEFAULT '', scope TEXT DEFAULT '', created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS applications (
          id TEXT PRIMARY KEY, student_id TEXT NOT NULL REFERENCES users(id),
          project_id INTEGER NOT NULL REFERENCES projects(id), status TEXT NOT NULL,
          reason TEXT DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
          history TEXT NOT NULL, UNIQUE(student_id, project_id)
        );
        CREATE TABLE IF NOT EXISTS notifications (
          id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
          title TEXT NOT NULL, body TEXT NOT NULL, category TEXT NOT NULL,
          created_at TEXT NOT NULL, is_read INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS sessions (
          token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
          expires_at TEXT NOT NULL
        );
        CREATE UNIQUE INDEX IF NOT EXISTS only_one_admin ON users(is_admin) WHERE is_admin=1;
        CREATE INDEX IF NOT EXISTS app_student_idx ON applications(student_id);
        CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications(user_id);
        """)
        count = db.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        if count == 0:
            db.execute("""INSERT INTO users(id,email,name,password_hash,is_admin,must_change_password,created_at)
                       VALUES (?,?,?,?,1,1,?)""", (uid(),admin_email,"Administrador principal",password_hash,now()))
        if db.execute("SELECT COUNT(*) FROM projects").fetchone()[0] == 0:
            for p in example_projects():
                db.execute("""INSERT INTO projects(title,lab,area,line,skills,hours,days,mode,description,tasks,requirements,duration,location,max_admitted,closes_at,kind,lead_name,team,scope,created_at)
                VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",(
                    p["title"],p["lab"],p["area"],p["line"],dumps(p["skills"]),p["hours"],dumps(p["days"]),p["mode"],p["desc"],p["tasks"],p["requirements"],p["duration"],p["location"],p["max_admitted"],p["closes_at"],p["kind"],p["lead_name"],p["team"],p["scope"],now()))

def user_public(r):
    if r is None: return None
    return {k:r[k] for k in ("id","email","name","career","cycle","country","bio","mentor_lab","mentor_request_lab","hours_min","hours_max","cv_name","cv_size","explored_at","created_at")} | {
        "is_admin":bool(r["is_admin"]), "must_change_password":bool(r["must_change_password"]),
        "interests":loads(r["interests"],[]), "skills":loads(r["skills"],[]),
        "days":loads(r["days"],[]), "has_cv":bool(r["cv_storage"])
    }

def project_public(r):
    p={k:r[k] for k in ("id","title","lab","area","line","hours","mode","description","tasks","requirements","duration","location","max_admitted","closes_at","kind","lead_name","team","scope")}
    p["skills"]=loads(r["skills"],[])
    p["days"]=loads(r["days"],[])
    return p

def application_public(r, project=None, student=None):
    item={k:r[k] for k in ("id","student_id","project_id","status","reason","created_at","updated_at")}
    item["history"]=loads(r["history"],[])
    if project is not None:
        item["project"]=project_public(project)
    if student is not None:
        item["student"]={"name":student["name"],"email":student["email"],"career":student["career"],"cycle":student["cycle"],"has_cv":bool(student["cv_storage"])}
    return item

def notify(db, user_id, title, body, category="status"):
    db.execute("INSERT INTO notifications(id,user_id,title,body,category,created_at) VALUES(?,?,?,?,?,?)",(uid(),user_id,title,body,category,now()))
