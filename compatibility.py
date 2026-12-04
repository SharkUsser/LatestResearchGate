"""Compatibilidad orientativa, no métrica de selección ni validación de habilidades."""

def calculate(project: dict, user: dict, history: list[dict] | None = None) -> dict:
    history = history or []
    interests = set(user.get("interests") or [])
    skills = set(user.get("skills") or [])
    required = list(project.get("skills") or [])
    missing = [s for s in required if s not in skills]
    matched = [s for s in required if s in skills]
    area = project.get("area", "")
    line = project.get("line", "")
    area_match = area in interests or line in interests
    interest_component = 35.0 if area_match else 0.0
    skills_component = 20.0 * (len(matched) / len(required)) if required else 20.0

    max_hours = user.get("hours_max")
    required_hours = max(1, int(project.get("hours") or 1))
    hours_component = 20.0 * min(1, max(0, int(max_hours)) / required_hours) if max_hours is not None else 0.0
    mode = project.get("mode")
    required_days = project.get("days") or []
    provided_days = set(user.get("days") or [])
    # No inventar horarios presenciales: valor NEUTRO cuando el proyecto no los publica.
    if mode == "Remoto":
        days_component = 15.0
        day_reason = "Trabajo remoto (sin días presenciales exigidos)"
    elif not required_days:
        days_component = 7.5
        day_reason = "El proyecto aún no especifica los días presenciales"
    else:
        days_component = 15.0 * len(provided_days.intersection(required_days)) / len(required_days)
        day_reason = "Coincidencia de días disponibles"
    # El historial tiene peso bajo y resultado NEUTRO para usuarios nuevos.
    past = [h for h in history if h.get("status") != "Retirada"]
    history_ratio = sum(1 for h in past if h.get("area") == area) / len(past) if past else 0.5
    history_component = 10.0 * history_ratio
    parts = {
        "intereses": round(interest_component, 2),
        "habilidades_declaradas": round(skills_component, 2),
        "horas": round(hours_component, 2),
        "dias": round(days_component, 2),
        "historial": round(history_component, 2),
    }
    return {
        "total": round(sum(parts.values())),
        "parts": parts,
        "matched_skills": matched,
        "missing_skills": missing,
        "interest_match": area_match,
        "hours_ok": max_hours is not None and int(max_hours) >= required_hours,
        "days_reason": day_reason,
        "incomplete": [name for name, missing_value in (("intereses", not interests),("competencias", not skills),("disponibilidad horaria", max_hours is None),("días disponibles", mode != "Remoto" and not provided_days)) if missing_value],
        "disclaimer": "Afinidad orientativa basada en preferencias y datos declarados. No acredita conocimientos ni decide la selección.",
    }
