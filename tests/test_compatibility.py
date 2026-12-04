from compatibility import calculate

PROJECT={'area':'Inteligencia Artificial','line':'Inteligencia Artificial','skills':['Python','R'],'hours':8,'days':['Lunes','Miércoles'],'mode':'Híbrido'}

def test_puntaje_cinco_componentes():
    user={'interests':['Inteligencia Artificial'],'skills':['Python'],'hours_max':8,'days':['Lunes']}
    score=calculate(PROJECT,user)
    # 35 (intereses) + 10 (competencias) + 20 (horas) + 7.5 (días) + 5 (historial neutro)
    assert score['total']==78  # Python round(77.5) -> 78
    assert score['parts']=={'intereses':35,'habilidades_declaradas':10,'horas':20,'dias':7.5,'historial':5}
    assert score['missing_skills']==['R']

def test_usuario_nuevo_no_es_castigado_por_historial_vacio():
    c=calculate(PROJECT,{'interests':[],'skills':[],'hours_max':None,'days':[]})
    assert c['parts']['historial']==5
    assert 'disponibilidad horaria' in c['incomplete']

def test_sin_dias_publicados_no_inventar_horarios():
    p={**PROJECT,'days':[]}
    c=calculate(p,{'interests':[],'skills':[],'hours_max':10,'days':['Lunes']})
    assert c['parts']['dias']==7.5
    assert 'aún no especifica' in c['days_reason']

def test_remoto_no_exige_dias_presenciales():
    p={**PROJECT,'mode':'Remoto','days':[]}
    c=calculate(p,{'interests':[],'skills':[],'hours_max':10,'days':[]})
    assert c['parts']['dias']==15

def test_historial_condiciona_solo_diez_puntos():
    user={'interests':[],'skills':[],'hours_max':None,'days':[]}
    c=calculate(PROJECT,user,[{'area':'Inteligencia Artificial','status':'Aceptada'}])
    assert c['parts']['historial']==10
    c2=calculate(PROJECT,user,[{'area':'Bioinformática','status':'Enviada'}])
    assert c2['parts']['historial']==0
    c3=calculate(PROJECT,user,[{'area':'Inteligencia Artificial','status':'Retirada'}])
    assert c3['parts']['historial']==5
