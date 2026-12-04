# InvestíGate UPCH — versión revisada tras User Test

Versión funcional del prototipo, reconstruida a partir del `index(1).html` aportado por el equipo y las observaciones de Junior Herrera en dos sesiones. **No es una plataforma oficial de la Universidad Peruana Cayetano Heredia** y los cuatro proyectos precargados son **ejemplos del prototipo**, no convocatorias verificadas.

## Qué se entregó

- Sitio web responsivo con la identidad visual guinda/dorado, separado en HTML, CSS y JavaScript.
- Backend FastAPI con SQLite: usuarios, sesiones, proyectos, CV, postulaciones, notificaciones e historial.
- **Un solo administrador preconfigurado**; no hay estudiantes, investigadores ni postulaciones precargados.
- Registro abierto solo para estudiantes. Las funciones de investigador se obtienen mediante solicitud y aprobación administrativa, sin duplicar cuenta.
- TanoBot guiado (no IA generativa), integrado con los intereses y competencias del estudiante.
- Motor de afinidad explicable y centralizado, con puntuación de intereses, competencias declaradas, horas, días e historial.
- Formularios de confirmación, retiro opcional con motivo, seguimiento con estados y filtros.
- Pruebas automatizadas del backend y del algoritmo.

## Inicio rápido en Windows

1. Extrae todo el proyecto; **no** abras `web/index.html` directamente.
2. Instala Python 3.11 o posterior.
3. Ejecuta `iniciar_windows.bat` (o sigue la guía en `GUIA_EJECUCION.md`).
4. Abre **http://127.0.0.1:8000**.
5. Consulta `ACCESO_ADMIN_INICIAL.txt` en la raíz de esta entrega e inicia sesión con la cuenta indicada. Se exige cambio de contraseña en el primer acceso.
6. La opción «Crear cuenta» solo crea estudiantes. Desde «Mi perfil» se puede solicitar acceso como investigador; el administrador aprueba desde su panel.

## Linux o macOS

```bash
chmod +x iniciar_linux_mac.sh
./iniciar_linux_mac.sh
```

## Documentación por separado

| Documento | Contenido |
|---|---|
| `GUIA_EJECUCION.md` | Instalación, credenciales y despliegue |
| `TECNOLOGIAS.md` | Tecnologías y estructura del proyecto |
| `ALGORITMO.md` | Fórmulas, pesos, ejemplos y limitaciones |
| `CAMBIOS_IMPLEMENTADOS.md` | Modificaciones y decisiones aplicadas |
| `PRUEBAS_Y_LIMITACIONES.md` | Pruebas, exclusiones y asuntos pendientes |
| `ACCESO_ADMIN_INICIAL.txt` | Contraseña temporal, NO versionar ni distribuir públicamente |

## Estructura

```text
InvestiGate_UPCH_Actualizado/
├── server.py                  # API, seguridad, endpoints y páginas
├── database.py                # Persistencia SQLite y administrador único
├── compatibility.py           # Motor de afinidad
├── catalog.py                 # Áreas, laboratorios y proyectos de EJEMPLO
├── requirements.txt           # Dependencias Python
├── iniciar_windows.bat
├── iniciar_linux_mac.sh
├── ACCESO_ADMIN_INICIAL.txt    # Solo acceso local y primera ejecución
├── web/
│   ├── index.html             # Estructura HTML
│   ├── styles.css             # Diseño adaptativo
│   ├── api.js                 # Solicitudes al backend
│   ├── app.js                 # Pantallas, navegación y acciones
│   └── tanobot.js             # Orientador guiado
├── tests/
│   ├── conftest.py
│   ├── test_api.py
│   └── test_compatibility.py
└── data/                       # SQLite y archivos privados creados en ejecución
```

**Importante para GitHub Pages:** la nueva aplicación **no funciona como una web puramente estática**. GitHub Pages puede alojar archivos HTML/CSS/JS, pero no ejecuta FastAPI ni mantiene SQLite. Usa un servidor con Python y almacenamiento persistente, o adapta el backend a una plataforma de alojamiento compatible. No publiques la contraseña temporal, la base de datos ni los CV.
