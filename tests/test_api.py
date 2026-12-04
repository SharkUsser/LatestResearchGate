from database import connect


def test_solo_admin_precargado(client,headers):
    with connect() as db:
        assert db.execute('SELECT COUNT(*) FROM users').fetchone()[0]==1
        assert db.execute('SELECT COUNT(*) FROM applications').fetchone()[0]==0
        assert db.execute('SELECT COUNT(*) FROM projects').fetchone()[0]==4
    assert client.get('/api/admin/users').status_code==401
    assert client.post('/api/auth/register',json={'name':'X'}).status_code==403
    r=client.post('/api/auth/login',headers=headers,json={'email':'admin@investigate.local','password':'TEMP-admin-2026!long'})
    assert r.status_code==200
    assert r.json()['user']['must_change_password']
    assert client.get('/api/admin/users').status_code==403
    r=client.post('/api/auth/change-password',headers=headers,json={'old_password':'TEMP-admin-2026!long','new_password':'NuevaClaveAdmin2026!'})
    assert r.status_code==200
    assert client.get('/api/admin/users').status_code==200
    assert client.get('/api/admin/users').json()['users'][0]['is_admin']


def test_registro_perfil_cv_postulacion_retiro(client,headers,make_student):
    student=make_student(client)
    assert student['is_admin'] is False
    assert client.get('/api/admin/users').status_code==403
    project=client.get('/api/projects').json()['projects'][0]
    assert 'compatibility' in project
    assert project['kind']=='ejemplo'
    payload={'name':'Alumno Ejemplo','career':'Ing Informática','cycle':'5','country':'Perú','bio':'Interés científico','interests':['Inteligencia Artificial'],'skills':['Python','Estadística'],'hours_min':8,'hours_max':12,'days':['Lunes','Miércoles']}
    r=client.patch('/api/profile',headers=headers,json=payload)
    assert r.status_code==200,r.text
    assert r.json()['user']['hours_max']==12
    c=client.get('/api/projects').json()['projects']
    assert next(p for p in c if p['area']=='Inteligencia Artificial')['compatibility']['parts']['intereses']==35
    no_cv=client.post('/api/applications',headers=headers,json={'project_id':1})
    assert no_cv.status_code==409
    assert client.post('/api/profile/cv',headers=headers,files={'file':('cv.pdf',b'%PDF-1.4\nhello\n%%EOF','application/pdf')}).status_code==200
    assert client.get('/api/profile/cv').status_code==200
    apply=client.post('/api/applications',headers=headers,json={'project_id':1})
    assert apply.status_code==200,apply.text
    appid=apply.json()['id']
    assert client.post('/api/applications',headers=headers,json={'project_id':1}).status_code==409
    assert client.get('/api/notifications').json()['notifications']==[] # evita avisos propios por envío
    assert client.post('/api/applications/'+appid+'/withdraw',headers=headers,json={'reason':'No puedo asistir los días presenciales'}).status_code==200
    assert client.post('/api/applications/'+appid+'/withdraw',headers=headers,json={'reason':''}).status_code==409
    assert client.post('/api/applications',headers=headers,json={'project_id':1}).status_code==409
    assert next(p for p in client.get('/api/projects').json()['projects'] if p['id']==1)['applied_status']=='Retirada'
    r=client.get('/api/applications').json()['applications'][0]
    assert r['status']=='Retirada' and len(r['history'])==2


def test_roles_dobles_y_seguimiento(client,headers,make_student):
    student=make_student(client)
    assert client.post('/api/mentor/request',headers=headers,json={'lab_id':'ia'}).status_code==200
    assert client.get('/api/mentor/applications').status_code==403
    client.post('/api/auth/logout',headers=headers)
    login=client.post('/api/auth/login',headers=headers,json={'email':'admin@investigate.local','password':'TEMP-admin-2026!long'})
    assert login.status_code==200
    assert client.post('/api/auth/change-password',headers=headers,json={'old_password':'TEMP-admin-2026!long','new_password':'NuevaClaveAdmin2026!'}).status_code==200
    assert client.post('/api/admin/mentor/'+student['id']+'/approve',headers=headers).status_code==200
    client.post('/api/auth/logout',headers=headers)
    client.post('/api/auth/login',headers=headers,json={'email':'estudiante@example.com','password':'ClaveEstudiante2026!'})
    assert client.get('/api/me').json()['user']['mentor_lab']=='ia'
    assert client.post('/api/profile/cv',headers=headers,files={'file':('cv.pdf',b'%PDF-1.4\nhello\n%%EOF','application/pdf')}).status_code==200
    appid=client.post('/api/applications',headers=headers,json={'project_id':1}).json()['id']
    # Un investigador autorizado puede administrar proyectos de su laboratorio, no de otros.
    assert client.get('/api/mentor/applications').status_code==200
    assert client.post('/api/mentor/applications/'+appid+'/status',headers=headers,json={'status':'Aceptada'}).status_code==409
    assert client.post('/api/mentor/applications/'+appid+'/status',headers=headers,json={'status':'En revisión'}).status_code==200
    assert not any(n['title'].startswith('Postulación: En revisión') for n in client.get('/api/notifications').json()['notifications'])
    assert client.post('/api/mentor/applications/'+appid+'/status',headers=headers,json={'status':'Entrevista'}).status_code==200
    notifs=client.get('/api/notifications').json()['notifications']
    assert any(n['title']=='Postulación: Entrevista' for n in notifs)
    assert client.post('/api/mentor/applications/'+appid+'/status',headers=headers,json={'status':'Aceptada'}).status_code==200
    assert client.post('/api/applications/'+appid+'/withdraw',headers=headers,json={'reason':''}).status_code==409
    assert client.post('/api/notifications/read-all',headers=headers).status_code==200
    assert not any(not n['is_read'] for n in client.get('/api/notifications').json()['notifications'])


def test_proyectos_editables_y_control_laboratorio(client,headers,make_student):
    student=make_student(client)
    assert client.patch('/api/mentor/projects/1',headers=headers,json={}).status_code==403
    client.post('/api/mentor/request',headers=headers,json={'lab_id':'ia'})
    client.post('/api/auth/logout',headers=headers)
    client.post('/api/auth/login',headers=headers,json={'email':'admin@investigate.local','password':'TEMP-admin-2026!long'})
    client.post('/api/auth/change-password',headers=headers,json={'old_password':'TEMP-admin-2026!long','new_password':'NuevaClaveAdmin2026!'})
    client.post('/api/admin/mentor/'+student['id']+'/approve',headers=headers)
    client.post('/api/auth/logout',headers=headers)
    client.post('/api/auth/login',headers=headers,json={'email':'estudiante@example.com','password':'ClaveEstudiante2026!'})
    p=next(p for p in client.get('/api/projects').json()['projects'] if p['id']==1)
    data={k:p[k] for k in ('title','lab','area','line','skills','hours','days','mode','description','tasks','requirements','duration','location','max_admitted','closes_at','lead_name','team','scope')}
    data['days']=['Lunes','Miércoles']
    assert client.patch('/api/mentor/projects/1',headers=headers,json=data).status_code==200
    data['lab']='compbio'
    assert client.patch('/api/mentor/projects/1',headers=headers,json=data).status_code==403
    data['lab']='ia';data['days']=[]
    assert client.patch('/api/mentor/projects/1',headers=headers,json=data).status_code==400
    assert next(p for p in client.get('/api/projects').json()['projects'] if p['id']==1)['days']==['Lunes','Miércoles']
