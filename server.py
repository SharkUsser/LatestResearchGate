"""InvestíGate UPCH: API FastAPI y páginas de la aplicación, mismo origen."""
import hashlib
import os
import re
import secrets
import sqlite3
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from contextlib import asynccontextmanager
from typing import Annotated
from zoneinfo import ZoneInfo
from fastapi import FastAPI, Request, Response, UploadFile, File, Depends, HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, VerificationError
from catalog import AREAS, DAYS, LABS, SKILL_GROUPS, INTEREST_GROUPS
from compatibility import calculate
from database import connect, initialize, user_public, project_public, application_public, notify, loads, dumps, now, uid, BASE

app = FastAPI(title="InvestíGate UPCH", docs_url=None, redoc_url=None, openapi_url=None)
ph = PasswordHasher(time_cost=2, memory_cost=19456, parallelism=2)
COOKIE = "investigate_session"
ADMIN_EMAIL = os.getenv("INVESTIGATE_ADMIN_EMAIL", "admin@investigate.local")
ADMIN_FILE = BASE / "ACCESO_ADMIN_INICIAL.txt"
UPLOAD_ROOT = Path(os.environ.get("INVESTIGATE_UPLOAD_DIR", str(BASE / "data" / "cvs")))
LOGIN_FAILS: dict[str, list[float]] = {}


def get_bootstrap_password():
    # En producción, usar la contraseña definida en Render.
    configured = os.getenv("INVESTIGATE_ADMIN_INITIAL_PASSWORD")
    if configured:
        return configured
    if ADMIN_FILE.exists():
        content = ADMIN_FILE.read_text(encoding="utf-8")
        m = re.search(r"^Contraseña temporal:\s*(\S+)",content,re.M)
        if m: return m.group(1)
    # Si se crea una instalación sin el archivo incluido, generar clave de forma segura.
    password = secrets.token_urlsafe(26) + "!9a"
    ADMIN_FILE.write_text("ACCESO ADMINISTRATIVO INICIAL - NO PUBLICAR\n\nCorreo: " + ADMIN_EMAIL + "\nContraseña temporal: " + password + "\n\nCambiar al primer ingreso. No versionar este archivo.\n",encoding="utf-8")
    try: ADMIN_FILE.chmod(0o600)
    except OSError: pass
    return password

@asynccontextmanager
async def lifespan(_app):
    with connect() as db:
        # Solo se usa la credencial temporal durante el primer arranque de la BD.
        have_users = db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='users'").fetchone()
        has_account = bool(have_users and db.execute("SELECT 1 FROM users LIMIT 1").fetchone())
    initial_hash = ph.hash(get_bootstrap_password()) if not has_account else "not-used"
    initialize(initial_hash, ADMIN_EMAIL)
    UPLOAD_ROOT.mkdir(parents=True, exist_ok=True)
    yield

app.router.lifespan_context=lifespan

@app.middleware("http")
async def protect_mutations(request: Request, call_next):
    if request.url.path.startswith("/api/") and request.method in {"POST","PATCH","PUT","DELETE"}:
        if request.headers.get("x-requested-with") != "InvestiGate":
            return Response("Petición no permitida",status_code=403)
        origin = request.headers.get("origin")
        if origin:
            from urllib.parse import urlsplit
            if urlsplit(origin).netloc != request.headers.get("host"):
                return Response("Origen no permitido",status_code=403)
    response=await call_next(request)
    response.headers["X-Content-Type-Options"]="nosniff"
    response.headers["X-Frame-Options"]="DENY"
    response.headers["Referrer-Policy"]="strict-origin-when-cross-origin"
    response.headers["Cache-Control"]="no-store" if request.url.path.startswith("/api/") else "no-cache"
    return response

def error(message, code=400):
    raise HTTPException(status_code=code, detail=message)

def auth(request: Request):
    token = request.cookies.get(COOKIE)
    if not token: error("Inicia sesión para continuar",401)
    token_hash=hashlib.sha256(token.encode()).hexdigest()
    with connect() as db:
        row=db.execute("""SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id
                    WHERE s.token_hash=? AND s.expires_at>?""",(token_hash,now())).fetchone()
    if not row: error("Tu sesión venció. Inicia sesión nuevamente.",401)
    return dict(row)

def ready(user=Depends(auth)):
    if user["must_change_password"]: error("Primero debes cambiar tu contraseña temporal",403)
    return user

def student(user=Depends(ready)):
    if user["is_admin"]: error("Esta acción requiere una cuenta de estudiante",403)
    return user

def mentor(user=Depends(ready)):
    if not user["mentor_lab"] and not user["is_admin"]: error("Se requiere autorización como investigador",403)
    return user

def admin(user=Depends(ready)):
    if not user["is_admin"]: error("Acceso exclusivo de administración",403)
    return user

def login_session(response: Response, user_id: str):
    token=secrets.token_urlsafe(32)
    expires=(datetime.now(timezone.utc)+timedelta(days=7)).isoformat(timespec="seconds")
    with connect() as db:
        db.execute("DELETE FROM sessions WHERE user_id=? OR expires_at<?",(user_id,now()))
        db.execute("INSERT INTO sessions VALUES(?,?,?)",(hashlib.sha256(token.encode()).hexdigest(),user_id,expires))
    response.set_cookie(COOKIE,token,httponly=True,samesite="lax",secure=os.getenv("INVESTIGATE_HTTPS")=="1",max_age=604800,path="/")

def get_user(db,id):
    return db.execute("SELECT * FROM users WHERE id=?",(id,)).fetchone()

def get_project(db,id):
    return db.execute("SELECT * FROM projects WHERE id=?",(id,)).fetchone()

def projects_with_matches(user, include_all=False):
    with connect() as db:
        entries=db.execute("SELECT * FROM projects ORDER BY closes_at ASC").fetchall()
        past=db.execute("""SELECT p.area,a.status FROM applications a JOIN projects p ON p.id=a.project_id WHERE a.student_id=?""",(user["id"],)).fetchall() if not user["is_admin"] else []
        applications=db.execute("SELECT project_id,status FROM applications WHERE student_id=?",(user["id"],)).fetchall() if not user["is_admin"] else []
    seen={x["project_id"]:x["status"] for x in applications}
    results=[]
    for entry in entries:
        p=project_public(entry)
        p["applied_status"]=seen.get(p["id"])
        p["is_open"]=(p["closes_at"] >= datetime.now(ZoneInfo("America/Lima")).date().isoformat())
        if not user["is_admin"]:
            data=user_public(user)
            p["compatibility"]=calculate(p,data,[dict(x) for x in past])
        results.append(p)
    return results

class Registration(BaseModel):
    name: str=Field(min_length=2,max_length=100)
    email: str=Field(min_length=5,max_length=200)
    password: str=Field(min_length=10,max_length=128)
    career: str=Field(min_length=2,max_length=120)
    cycle: str=Field(default="",max_length=10)

class Login(BaseModel):
    email: str
    password: str

class PasswordChange(BaseModel):
    old_password: str
    new_password: str=Field(min_length=10,max_length=128)

@app.get("/api/catalog")
def catalog():
    return {"areas":AREAS,"skills":SKILL_GROUPS,"interests":INTEREST_GROUPS,"days":DAYS,"labs":LABS}

@app.post("/api/auth/register")
def register(payload: Registration, response: Response):
    email=payload.email.lower().strip()
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+",email): error("Correo no válido")
    # No hay ningún parámetro de rol en este endpoint: SIEMPRE crea estudiante.
    with connect() as db:
        try:
            ident=uid()
            db.execute("""INSERT INTO users(id,email,name,password_hash,career,cycle,created_at)
                          VALUES(?,?,?,?,?,?,?)""",(ident,email,payload.name.strip(),ph.hash(payload.password),payload.career.strip(),payload.cycle.strip(),now()))
        except sqlite3.IntegrityError:
            error("Ya existe una cuenta con este correo",409)
        record=get_user(db,ident)
    login_session(response,ident)
    return {"user":user_public(record)}

@app.post("/api/auth/login")
def login(payload: Login, response: Response, request: Request):
    key=request.client.host+":"+payload.email.lower().strip() if request.client else payload.email.lower().strip()
    stamp=time.time()
    fails=[t for t in LOGIN_FAILS.get(key,[]) if t>stamp-900]
    if len(fails)>=8: error("Demasiados intentos. Inténtalo después de 15 minutos.",429)
    with connect() as db:
        row=db.execute("SELECT * FROM users WHERE email=?",(payload.email.lower().strip(),)).fetchone()
    valid=False
    try:
        if row: valid=ph.verify(row["password_hash"],payload.password)
    except (VerifyMismatchError,VerificationError): pass
    if not valid:
        LOGIN_FAILS[key]=fails+[stamp]
        error("Correo o contraseña incorrectos",401)
    LOGIN_FAILS.pop(key,None)
    login_session(response,row["id"])
    return {"user":user_public(row)}

@app.post("/api/auth/logout")
def logout(request: Request,response: Response):
    token=request.cookies.get(COOKIE)
    if token:
        with connect() as db:
            db.execute("DELETE FROM sessions WHERE token_hash=?",(hashlib.sha256(token.encode()).hexdigest(),))
    response.delete_cookie(COOKIE,path="/")
    return {"ok":True}

@app.get("/api/me")
def me(user=Depends(auth)):
    return {"user":user_public(user)}

@app.post("/api/auth/change-password")
def change_password(payload:PasswordChange, user=Depends(auth)):
    try:
        valid=ph.verify(user["password_hash"],payload.old_password)
    except (VerifyMismatchError,VerificationError): valid=False
    if not valid: error("Contraseña actual incorrecta",401)
    if payload.new_password == payload.old_password: error("Usa una contraseña nueva")
    with connect() as db:
        db.execute("UPDATE users SET password_hash=?,must_change_password=0 WHERE id=?",(ph.hash(payload.new_password),user["id"]))
    if user["is_admin"]:
        try: ADMIN_FILE.unlink(missing_ok=True)
        except OSError: pass
    return {"ok":True}

class Profile(BaseModel):
    name:str=Field(min_length=2,max_length=100)
    career:str=Field(default="",max_length=120)
    cycle:str=Field(default="",max_length=10)
    country:str=Field(default="",max_length=60)
    bio:str=Field(default="",max_length=1200)
    interests:list[str]=Field(default_factory=list,max_length=40)
    skills:list[str]=Field(default_factory=list,max_length=60)
    hours_min:int|None=Field(default=None,ge=0,le=80)
    hours_max:int|None=Field(default=None,ge=0,le=80)
    days:list[str]=Field(default_factory=list,max_length=7)

@app.patch("/api/profile")
def update_profile(payload:Profile,user=Depends(student)):
    if (payload.hours_min is None)!=(payload.hours_max is None): error("Indica ambos extremos del rango de horas")
    if payload.hours_min is not None and payload.hours_min>payload.hours_max: error("El máximo no puede ser menor que el mínimo")
    all_skills=set(v for values in SKILL_GROUPS.values() for v in values)
    all_interests=set(v for values in INTEREST_GROUPS.values() for v in values)
    if not set(payload.skills).issubset(all_skills): error("Competencias no admitidas")
    if not set(payload.interests).issubset(all_interests): error("Intereses no admitidos")
    if not set(payload.days).issubset(DAYS): error("Días no válidos")
    with connect() as db:
        db.execute("""UPDATE users SET name=?,career=?,cycle=?,country=?,bio=?,interests=?,skills=?,hours_min=?,hours_max=?,days=? WHERE id=?""",
           (payload.name.strip(),payload.career.strip(),payload.cycle.strip(),payload.country.strip(),payload.bio.strip(),dumps(list(dict.fromkeys(payload.interests))),dumps(list(dict.fromkeys(payload.skills))),payload.hours_min,payload.hours_max,dumps(list(dict.fromkeys(payload.days))),user["id"]))
        record=get_user(db,user["id"])
    return {"user":user_public(record)}

@app.post("/api/profile/cv")
async def upload_cv(file: Annotated[UploadFile,File()], user=Depends(student)):
    filename=Path(file.filename or "archivo").name
    suffix=Path(filename).suffix.lower()
    if suffix not in {".pdf",".doc",".docx"}: error("Solo se admite PDF, DOC o DOCX")
    data=await file.read(10*1024*1024+1)
    if len(data)>10*1024*1024: error("El CV no puede superar 10 MB")
    if suffix==".pdf" and not data.startswith(b"%PDF-"): error("Archivo PDF no válido")
    if suffix==".docx" and not data.startswith(b"PK") : error("Archivo DOCX no válido")
    if suffix==".doc" and not data.startswith(bytes.fromhex("d0cf11e0")): error("Archivo DOC no válido")
    UPLOAD_ROOT.mkdir(parents=True, exist_ok=True)
    storage=uid()+suffix
    path=UPLOAD_ROOT/storage
    path.write_bytes(data)
    with connect() as db:
        old=db.execute("SELECT cv_storage FROM users WHERE id=?",(user["id"],)).fetchone()[0]
        db.execute("UPDATE users SET cv_name=?,cv_storage=?,cv_size=? WHERE id=?",(filename,storage,len(data),user["id"]))
        record=get_user(db,user["id"])
    if old: (UPLOAD_ROOT/old).unlink(missing_ok=True)
    return {"user":user_public(record)}

@app.delete("/api/profile/cv")
def delete_cv(user=Depends(student)):
    with connect() as db:
        old=db.execute("SELECT cv_storage FROM users WHERE id=?",(user["id"],)).fetchone()[0]
        db.execute("UPDATE users SET cv_name=NULL,cv_storage=NULL,cv_size=NULL WHERE id=?",(user["id"],))
    if old: (UPLOAD_ROOT/old).unlink(missing_ok=True)
    return {"ok":True}

@app.get("/api/profile/cv")
def own_cv(user=Depends(student)):
    return stream_cv(user)

def stream_cv(record):
    if not record["cv_storage"]: error("El CV no está disponible",404)
    path=UPLOAD_ROOT/record["cv_storage"]
    if not path.is_file(): error("Archivo no encontrado",404)
    return FileResponse(path,filename=record["cv_name"],media_type="application/octet-stream")

@app.post("/api/progress/explored")
def mark_exploration(user=Depends(student)):
    with connect() as db:
        db.execute("UPDATE users SET explored_at=COALESCE(explored_at,?) WHERE id=?",(now(),user["id"]))
    return {"ok":True}

@app.get("/api/projects")
def list_projects(user=Depends(ready)):
    return {"projects":projects_with_matches(user)}

@app.get("/api/projects/{project_id}")
def project_detail(project_id:int,user=Depends(ready)):
    items=projects_with_matches(user)
    found=next((p for p in items if p["id"]==project_id),None)
    if not found: error("Proyecto no encontrado",404)
    return {"project":found}

@app.get("/api/applications")
def list_applications(user=Depends(ready)):
    with connect() as db:
        if user["is_admin"]:
            rows=db.execute("SELECT * FROM applications ORDER BY updated_at DESC").fetchall()
        elif user["mentor_lab"]:
            # Vista estudiantil se mantiene para usuarios con doble función: el endpoint
            # usa la vista del estudiante; el área investigador tiene ruta propia.
            rows=db.execute("SELECT * FROM applications WHERE student_id=? ORDER BY updated_at DESC",(user["id"],)).fetchall()
        else:
            rows=db.execute("SELECT * FROM applications WHERE student_id=? ORDER BY updated_at DESC",(user["id"],)).fetchall()
        result=[application_public(r,get_project(db,r["project_id"])) for r in rows]
    return {"applications":result}

@app.post("/api/applications")
def apply_to_project(payload:dict,user=Depends(student)):
    project_id=payload.get("project_id")
    if not isinstance(project_id,int): error("Proyecto inválido")
    with connect() as db:
        p=get_project(db,project_id)
        if not p: error("Proyecto no encontrado",404)
        if p["closes_at"] < datetime.now(ZoneInfo("America/Lima")).date().isoformat(): error("La convocatoria está cerrada",409)
        if not user["cv_storage"]: error("Adjunta un CV válido antes de postular",409)
        if db.execute("SELECT 1 FROM applications WHERE student_id=? AND project_id=?",(user["id"],project_id)).fetchone():
            error("Ya existe una postulación a este proyecto, incluso si fue retirada",409)
        moment=now()
        ident=uid()
        try:
            db.execute("""INSERT INTO applications(id,student_id,project_id,status,created_at,updated_at,history) VALUES(?,?,?,?,?,?,?)""",
                (ident,user["id"],project_id,"Enviada",moment,moment,dumps([{"status":"Enviada","date":moment,"by":"student"}])))
        except sqlite3.IntegrityError: error("Postulación duplicada",409)
        mentors=db.execute("SELECT id FROM users WHERE mentor_lab=?",(p["lab"],)).fetchall()
        for m in mentors: notify(db,m["id"],"Nueva postulación",f"Nueva solicitud para: {p['title']}","application")
    return {"ok":True,"id":ident,"status":"Enviada"}

class Withdraw(BaseModel):
    reason:str=Field(default="",max_length=180)

@app.post("/api/applications/{app_id}/withdraw")
def withdraw(app_id:str, payload:Withdraw,user=Depends(student)):
    with connect() as db:
        approw=db.execute("SELECT * FROM applications WHERE id=? AND student_id=?",(app_id,user["id"])).fetchone()
        if not approw: error("No se encontró la solicitud",404)
        if approw["status"] not in {"Enviada","En revisión","Entrevista"}: error("No puedes retirar una solicitud finalizada",409)
        h=loads(approw["history"],[])
        h.append({"status":"Retirada","date":now(),"by":"student"})
        db.execute("UPDATE applications SET status='Retirada',reason=?,updated_at=?,history=? WHERE id=?",(payload.reason,now(),dumps(h),app_id))
        project=get_project(db,approw["project_id"])
        for m in db.execute("SELECT id FROM users WHERE mentor_lab=?",(project["lab"],)).fetchall():
            notify(db,m["id"],"Postulación retirada",f"Se retiró una solicitud de {project['title']}","application")
    return {"ok":True}

@app.get("/api/notifications")
def list_notifications(user=Depends(ready)):
    with connect() as db:
        rows=db.execute("SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 200",(user["id"],)).fetchall()
    return {"notifications":[dict(x) for x in rows]}

@app.post("/api/notifications/read-all")
def read_all_notifications(user=Depends(ready)):
    with connect() as db: db.execute("UPDATE notifications SET is_read=1 WHERE user_id=?",(user["id"],))
    return {"ok":True}

@app.post("/api/notifications/{notification_id}/read")
def mark_notification(notification_id:str,user=Depends(ready)):
    with connect() as db: db.execute("UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?",(notification_id,user["id"]))
    return {"ok":True}

class MentorRequest(BaseModel):
    lab_id: str

@app.post("/api/mentor/request")
def request_mentor(payload:MentorRequest,user=Depends(student)):
    if payload.lab_id not in {lab["id"] for lab in LABS}: error("Laboratorio inválido")
    if user["mentor_lab"]: error("Ya eres investigador autorizado",409)
    with connect() as db:
        db.execute("UPDATE users SET mentor_request_lab=? WHERE id=?",(payload.lab_id,user["id"]))
        for row in db.execute("SELECT id FROM users WHERE is_admin=1"):
            notify(db,row["id"],"Solicitud de rol investigador",f"{user['name']} solicitó acceso al laboratorio {payload.lab_id}","system")
    return {"ok":True}

@app.get("/api/mentor/applications")
def mentor_applications(user=Depends(mentor)):
    if user["is_admin"]: error("Usa administración para consultar todas las solicitudes",403)
    with connect() as db:
        rows=db.execute("""SELECT a.*,p.id AS pid FROM applications a JOIN projects p ON a.project_id=p.id WHERE p.lab=? ORDER BY updated_at DESC""",(user["mentor_lab"],)).fetchall()
        result=[application_public(r,get_project(db,r["project_id"]),get_user(db,r["student_id"])) for r in rows]
    return {"applications":result}

class StageChange(BaseModel):
    status: str

@app.post("/api/mentor/applications/{app_id}/status")
def change_status(app_id:str,payload:StageChange,user=Depends(mentor)):
    with connect() as db:
        ap=db.execute("SELECT * FROM applications WHERE id=?",(app_id,)).fetchone()
        if not ap: error("Solicitud no encontrada",404)
        p=get_project(db,ap["project_id"])
        if not user["is_admin"] and p["lab"]!=user["mentor_lab"]: error("No puedes evaluar solicitudes de otro laboratorio",403)
        current=ap["status"]
        allowed={"Enviada":{"En revisión","Rechazada"},"En revisión":{"Entrevista","Rechazada"},"Entrevista":{"Aceptada","Rechazada"}}
        if payload.status not in allowed.get(current,set()): error("Transición de estado no permitida",409)
        if payload.status=="Aceptada":
            accepted=db.execute("SELECT COUNT(*) FROM applications WHERE project_id=? AND status='Aceptada'",(p["id"],)).fetchone()[0]
            if accepted>=p["max_admitted"]: error("Se alcanzó el máximo de vacantes",409)
        h=loads(ap["history"],[])+[{"status":payload.status,"date":now(),"by":"mentor"}]
        db.execute("UPDATE applications SET status=?,updated_at=?,history=? WHERE id=?",(payload.status,now(),dumps(h),app_id))
        if payload.status in {"Entrevista","Aceptada","Rechazada"}:
            msg=({"Entrevista":"Fuiste convocado a entrevista. Consulta al investigador para coordinar la fecha.","Aceptada":"Tu postulación fue aceptada.","Rechazada":"Tu postulación no fue seleccionada."})[payload.status]
            notify(db,ap["student_id"],f"Postulación: {payload.status}",f"{p['title']}: {msg}","status")
    return {"ok":True}

@app.get("/api/mentor/applications/{app_id}/cv")
def mentor_view_cv(app_id:str,user=Depends(mentor)):
    with connect() as db:
        ap=db.execute("SELECT * FROM applications WHERE id=?",(app_id,)).fetchone()
        if not ap: error("Solicitud no encontrada",404)
        p=get_project(db,ap["project_id"])
        if not user["is_admin"] and p["lab"]!=user["mentor_lab"]: error("No autorizado",403)
        target=get_user(db,ap["student_id"])
    return stream_cv(target)

class ProjectInput(BaseModel):
    title:str=Field(min_length=6,max_length=200)
    lab:str
    area:str
    line:str=Field(min_length=3,max_length=120)
    skills:list[str]=Field(default_factory=list)
    hours:int=Field(ge=1,le=80)
    days:list[str]=Field(default_factory=list)
    mode:str
    description:str=Field(min_length=15,max_length=3000)
    tasks:str=Field(min_length=10,max_length=3000)
    requirements:str=Field(min_length=5,max_length=2000)
    duration:str=Field(min_length=1,max_length=120)
    location:str=Field(min_length=1,max_length=200)
    max_admitted:int=Field(ge=1,le=500)
    closes_at:str
    lead_name:str=Field(default="",max_length=150)
    team:str=Field(default="",max_length=1000)
    scope:str=Field(default="",max_length=300)

@app.post("/api/mentor/projects")
def publish_project(payload:ProjectInput,user=Depends(mentor)):
    if payload.lab not in {l["id"] for l in LABS}: error("Laboratorio inválido")
    if not user["is_admin"] and payload.lab!=user["mentor_lab"]: error("No puedes publicar en otro laboratorio",403)
    if payload.area not in AREAS: error("Área no admitida")
    if payload.mode not in {"Híbrido","Presencial","Remoto"}: error("Modalidad inválida")
    if not set(payload.days).issubset(DAYS): error("Días inválidos")
    if payload.mode in {"Híbrido","Presencial"} and not payload.days: error("Indica los días presenciales requeridos")
    if payload.mode=="Remoto" and payload.days: error("En modalidad remota no se exigen días presenciales")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}",payload.closes_at): error("Fecha inválida")
    try: closing=datetime.strptime(payload.closes_at,"%Y-%m-%d").date()
    except ValueError: error("Fecha inválida")
    if closing<datetime.now(ZoneInfo("America/Lima")).date(): error("La convocatoria debe cerrar hoy o después")
    all_skills={x for g in SKILL_GROUPS.values() for x in g}
    if not set(payload.skills).issubset(all_skills): error("Competencias desconocidas")
    with connect() as db:
        cur=db.execute("""INSERT INTO projects(title,lab,area,line,skills,hours,days,mode,description,tasks,requirements,duration,location,max_admitted,closes_at,kind,lead_name,team,scope,created_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",(payload.title,payload.lab,payload.area,payload.line,dumps(payload.skills),payload.hours,dumps(payload.days),payload.mode,payload.description,payload.tasks,payload.requirements,payload.duration,payload.location,payload.max_admitted,payload.closes_at,"publicada",payload.lead_name,payload.team,payload.scope,now()))
    return {"ok":True,"id":cur.lastrowid}


@app.patch("/api/mentor/projects/{project_id}")
def edit_project(project_id:int,payload:ProjectInput,user=Depends(mentor)):
    # Se validan los mismos datos que al publicar, pero se actualiza la ficha existente.
    if payload.lab not in {l["id"] for l in LABS}: error("Laboratorio inválido")
    if not user["is_admin"] and payload.lab!=user["mentor_lab"]: error("No autorizado para el laboratorio de destino",403)
    if payload.area not in AREAS or payload.mode not in {"Híbrido","Presencial","Remoto"}: error("Área o modalidad inválida")
    if not set(payload.days).issubset(DAYS): error("Días inválidos")
    if payload.mode in {"Híbrido","Presencial"} and not payload.days: error("Indica los días presenciales")
    if payload.mode=="Remoto" and payload.days: error("En modalidad remota no corresponden días presenciales")
    try: datetime.strptime(payload.closes_at,"%Y-%m-%d")
    except ValueError: error("Fecha inválida")
    if not set(payload.skills).issubset({s for group in SKILL_GROUPS.values() for s in group}): error("Competencias desconocidas")
    with connect() as db:
        old=get_project(db,project_id)
        if not old: error("Proyecto no encontrado",404)
        if not user["is_admin"] and old["lab"]!=user["mentor_lab"]: error("No autorizado para editar proyectos de otro laboratorio",403)
        db.execute("""UPDATE projects SET title=?,lab=?,area=?,line=?,skills=?,hours=?,days=?,mode=?,description=?,tasks=?,requirements=?,duration=?,location=?,max_admitted=?,closes_at=?,lead_name=?,team=?,scope=? WHERE id=?""",(
           payload.title,payload.lab,payload.area,payload.line,dumps(payload.skills),payload.hours,dumps(payload.days),payload.mode,payload.description,payload.tasks,payload.requirements,payload.duration,payload.location,payload.max_admitted,payload.closes_at,payload.lead_name,payload.team,payload.scope,project_id))
    return {"ok":True}

@app.get("/api/admin/users")
def admin_users(user=Depends(admin)):
    with connect() as db: rows=db.execute("SELECT * FROM users ORDER BY created_at DESC").fetchall()
    return {"users":[user_public(r) for r in rows]}

@app.post("/api/admin/mentor/{user_id}/approve")
def approve_mentor(user_id:str,user=Depends(admin)):
    with connect() as db:
        target=get_user(db,user_id)
        if not target or target["is_admin"]: error("Usuario inválido",404)
        if not target["mentor_request_lab"]: error("No existe solicitud pendiente",409)
        db.execute("UPDATE users SET mentor_lab=mentor_request_lab,mentor_request_lab=NULL WHERE id=?",(user_id,))
        notify(db,user_id,"Acceso investigador autorizado","Ya puedes usar las funciones de investigador.","system")
    return {"ok":True}

@app.post("/api/admin/mentor/{user_id}/reject")
def reject_mentor(user_id:str,user=Depends(admin)):
    with connect() as db:
        target=get_user(db,user_id)
        if not target or target["is_admin"]: error("Usuario inválido",404)
        db.execute("UPDATE users SET mentor_request_lab=NULL WHERE id=?",(user_id,))
        notify(db,user_id,"Solicitud de investigador revisada","Tu solicitud de acceso como investigador no fue aprobada.","system")
    return {"ok":True}

@app.get("/api/admin/reports")
def admin_reports(user=Depends(admin)):
    with connect() as db:
        users=db.execute("SELECT COUNT(*) FROM users WHERE is_admin=0").fetchone()[0]
        apps=db.execute("SELECT status,COUNT(*) AS n FROM applications GROUP BY status").fetchall()
        projects=db.execute("SELECT COUNT(*) FROM projects").fetchone()[0]
        reasons=db.execute("SELECT reason,COUNT(*) AS n FROM applications WHERE status='Retirada' AND reason<>'' GROUP BY reason ORDER BY n DESC").fetchall()
    return {"users":users,"projects":projects,"applications":{r["status"]:r["n"] for r in apps},"withdrawal_reasons":[dict(x) for x in reasons]}

@app.get("/")
def index():
    return FileResponse(BASE/"web"/"index.html")

app.mount("/assets",StaticFiles(directory=str(BASE/"web")),name="assets")
