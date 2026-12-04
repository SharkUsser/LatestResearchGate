"""Catálogo de ejemplo recuperado del prototipo original (NO convocatorias reales)."""
from datetime import datetime, timedelta, timezone

AREAS = ["Inteligencia Artificial", "Bioinformática", "Biomedicina", "Biotecnología", "Ciencia de Datos", "Inmunología", "Genómica", "Ecología", "Ingeniería Biomédica"]
SKILL_GROUPS = {
    "Tecnología y programación": ["Python", "R", "SQL", "JavaScript", "Programación", "Electrónica"],
    "Datos e inteligencia artificial": ["Machine Learning", "Estadística", "Análisis de datos", "Visualización de datos", "Bioinformática"],
    "Laboratorio biomédico": ["PCR", "Microscopía", "Cultivo celular"],
    "Investigación y comunicación": ["Redacción científica", "Inglés científico", "Trabajo en equipo", "Búsqueda bibliográfica"],
}
INTEREST_GROUPS = {
    "Ciencias biomédicas": ["Inmunología", "Genómica", "Microbiología", "Enfermedades infecciosas", "Biomedicina", "Salud pública"],
    "Tecnología y analítica": ["Inteligencia Artificial", "Bioinformática", "Ciencia de Datos", "Machine Learning", "Ingeniería Biomédica"],
    "Ambiente y biodiversidad": ["Ecología", "Biodiversidad", "Cambio climático", "Calidad del aire", "Tratamiento de aguas"],
    "Ciencias aplicadas": ["Biotecnología", "Química", "Electroquímica", "Nanotecnología", "Paleobotánica"],
}
DAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]
LABS = [
    {"id":"ia","name":"Laboratorio de Inteligencia Artificial","area":"Inteligencia Artificial","desc":"Desarrollo de modelos computacionales, visión artificial y aprendizaje automático aplicado a problemas de salud y epidemiología."},
    {"id":"compbio","name":"Laboratorio de Biología Computacional y Ciencia de Datos","area":"Bioinformática","desc":"Análisis multi-ómico masivo, ensamblado genómico y modelado bioinformático."},
    {"id":"ibme","name":"Laboratorio de Ingeniería Biomédica","area":"Ingeniería Biomédica","desc":"Diseño e instrumentación médica, señales fisiológicas y prototipado asistido."},
    {"id":"genomica","name":"Laboratorio de Genómica Microbiana","area":"Genómica","desc":"Vigilancia genómica de variantes y epidemiología molecular de patógenos."},
    {"id":"micro-mol","name":"Laboratorio de Microbiología Molecular","area":"Biomedicina","desc":"Investigación en mecanismos moleculares de infección."},
    {"id":"inmuno","name":"Laboratorio de Inmunología","area":"Inmunología","desc":"Caracterización de respuestas inmunes celulares y humorales."},
    {"id":"bacterio","name":"Laboratorio de Bacteriología y Biotecnología","area":"Biotecnología","desc":"Bacterias biocontroladoras y resistencia a antibióticos."},
    {"id":"malaria","name":"Laboratorio de Malaria: Parásitos y Vectores","area":"Biomedicina","desc":"Control, diagnóstico y eliminación de malaria."},
]

def example_projects():
    now = datetime.now(timezone.utc)
    data = [
      dict(title="Modelos de IA aplicados a imágenes clínicas anonimizadas", lab="ia", area="Inteligencia Artificial", skills=["Python", "Machine Learning", "Estadística"], hours=8, mode="Híbrido", desc="Entrenamiento y validación de arquitecturas Deep Learning para el cribado temprano de patologías respiratorias.", tasks="Preprocesar imágenes, evaluar clasificación y redactar informes técnicos.", requirements="Python intermedio y fundamentos de probabilidad/estadística.", duration="6 meses", location="LID — Laboratorio 210", max_admitted=3, days=[], expires=30),
      dict(title="Análisis computacional multi-ómico en enfermedades raras", lab="compbio", area="Bioinformática", skills=["Python", "R", "Análisis de datos"], hours=6, mode="Remoto", desc="Pipelines bioinformáticos para integración de datos transcriptómicos y genómicos.", tasks="Limpieza de datos RNA-seq, scripts R/Bioconductor y vías de señalización.", requirements="R o Python para ciencia de datos.", duration="4 meses", location="Remoto", max_admitted=2, days=[], expires=18),
      dict(title="Procesamiento de señales e instrumentación biomédica wearable", lab="ibme", area="Ingeniería Biomédica", skills=["Programación", "Electrónica", "Análisis de datos"], hours=10, mode="Presencial", desc="Hardware y algoritmos de filtrado de señales electrocardiográficas.", tasks="Ensamblar circuitos, pruebas de campo y programar microcontroladores.", requirements="Electrónica básica y programación estructurada.", duration="6 meses", location="LID — Laboratorio 301", max_admitted=2, days=[], expires=45),
      dict(title="Vigilancia genómica de patógenos respiratorios emergentes", lab="genomica", area="Genómica", skills=["Bioinformática", "Python", "R"], hours=10, mode="Híbrido", desc="Seguimiento filogenético de patógenos respiratorios mediante secuenciación.", tasks="Control de calidad de ADN, ensamblado y anotación genómica.", requirements="Bioinformática básica y microbiología molecular.", duration="6 meses", location="LID — Laboratorio 216", max_admitted=3, days=[], expires=12),
    ]
    for p in data:
        p["closes_at"] = (now + timedelta(days=p.pop("expires"))).date().isoformat()
        p["line"] = p["area"]
        p["kind"] = "ejemplo"
        p["lead_name"] = "No especificado"
        p["team"] = "Por confirmar"
        p["scope"] = "Por confirmar"
    return data
