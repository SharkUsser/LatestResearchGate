import sys
from pathlib import Path
import pytest
from fastapi.testclient import TestClient
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import database
import server

@pytest.fixture
def client(tmp_path,monkeypatch):
    monkeypatch.setattr(database,'DB_PATH',tmp_path/'test.sqlite3')
    credentials=tmp_path/'bootstrap.txt'
    credentials.write_text('Correo: admin@investigate.local\nContraseña temporal: TEMP-admin-2026!long\n',encoding='utf-8')
    monkeypatch.setattr(server,'ADMIN_FILE',credentials)
    monkeypatch.setattr(server,'UPLOAD_ROOT',tmp_path/'uploads')
    server.LOGIN_FAILS.clear()
    with TestClient(server.app) as c:
        yield c

@pytest.fixture
def headers():
    return {'X-Requested-With':'InvestiGate'}

@pytest.fixture
def make_student(headers):
    def factory(client,email='estudiante@example.com'):
        r=client.post('/api/auth/register',headers=headers,json={'name':'Alumno Ejemplo','email':email,'password':'ClaveEstudiante2026!','career':'Ingeniería Informática','cycle':'5','role':'admin','is_admin':True})
        assert r.status_code==200,r.text
        return r.json()['user']
    return factory
