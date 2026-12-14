"""Construit la banque d'exercices de Coach Sport.

Sources (téléchargées à part, jamais exécutées) :
  - free-exercise-db (domaine public) : dist/exercises.json
  - wger (CC-BY-SA, attribution par exercice) : /api/v2/exerciseinfo/
  - custom_exercises.json : module maison (périnée, post-partum, HYROX…)

Usage : python3 -I build_bank.py <fedb exercises.json> <wger exerciseinfo.json> <sortie.json>
"""
import html
import json
import re
import sys
import unicodedata
from pathlib import Path

HERE = Path(__file__).resolve().parent
FEDB_IMG = "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/"

MUSCLE_FEDB = {
    "quadriceps": "quadriceps", "hamstrings": "ischios", "glutes": "fessiers",
    "adductors": "adducteurs", "abductors": "abducteurs", "calves": "mollets",
    "abdominals": "abdos", "lower back": "lombaires", "lats": "dorsaux",
    "middle back": "milieu_dos", "traps": "trapezes", "shoulders": "epaules",
    "chest": "pectoraux", "biceps": "biceps", "triceps": "triceps",
    "forearms": "avant_bras", "neck": "cou",
}
MUSCLE_WGER = {
    1: "biceps", 2: "epaules", 3: "pectoraux", 4: "pectoraux", 5: "triceps",
    6: "abdos", 7: "mollets", 8: "fessiers", 9: "trapezes", 10: "quadriceps",
    11: "ischios", 12: "dorsaux", 13: "biceps", 14: "abdos", 15: "mollets",
}
EQUIP_FEDB = {
    "barbell": "barre", "dumbbell": "halteres", "kettlebells": "kettlebell",
    "bands": "elastiques", "machine": "machine", "cable": "poulie",
    "body only": "poids_du_corps", "medicine ball": "ballon_medicinal",
    "exercise ball": "swiss_ball", "foam roll": "rouleau", "e-z curl bar": "barre_ez",
    "other": "autre", None: "poids_du_corps",
}
EQUIP_WGER = {
    1: "barre", 2: "barre_ez", 3: "halteres", 4: "poids_du_corps", 5: "swiss_ball",
    6: "barre_traction", 7: "poids_du_corps", 8: "banc", 9: "banc", 10: "kettlebell",
    11: "elastiques",
}
CAT_FEDB = {
    "strength": "force", "stretching": "etirement", "plyometrics": "pliometrie",
    "powerlifting": "force", "olympic weightlifting": "halterophilie",
    "strongman": "strongman", "cardio": "cardio",
}
LEVEL = {"beginner": "debutant", "intermediate": "intermediaire", "expert": "avance"}

# Ordre important : le premier motif qui correspond gagne.
PATTERNS = [
    ("mobilite", r"(stretch|mobility|smr|foam roll|yoga|cat[- ]cow|child'?s pose|cobra\b)"),
    ("pliometrie", r"\b(jump|hop|bound|box jump|plyo|skater|burpee|tuck jump)"),
    ("cardio", r"\b(run|running|jog|sprint|treadmill|bike|bicycling|cycling|rowing machine|rower|elliptical|stair|jumping jack|rope jump|skipping)"),
    ("perinee", r"\b(kegel|pelvic floor)"),
    ("isolation_jambes", r"\b(leg curl|leg extension|abduct|adduct|clam|hamstring curl|lying curl|seated curl)"),
    ("mollets", r"\b(calf|calves|tibialis)"),
    ("charniere", r"\b(deadlift|good ?morning|rdl|romanian|hip thrust|glute bridge|bridge|hyperextension|back extension|swing|pull[- ]through|clean|snatch)"),
    ("fente", r"\b(lunge|split squat|step[- ]?up|bulgarian)"),
    ("squat", r"\b(squat|leg press|hack|wall sit|thruster|pistol|sissy)"),
    ("tirage_v", r"\b(pull[- ]?up|chin[- ]?up|pulldown|pull[- ]down|lat pull|muscle[- ]up)"),
    ("tirage_h", r"\b(row|face pull|reverse fly|rear delt|inverted)"),
    ("poussee_v", r"\b(overhead press|shoulder press|military|push press|arnold|handstand|jerk|pike)"),
    ("poussee_h", r"\b(bench press|push[- ]?up|press[- ]up|chest press|dip|fly|flye|crossover|floor press)"),
    ("gainage", r"\b(flutter|scissor|plank|crunch|sit[- ]?up|ab roll|abs\b|rollout|leg raise|knee raise|hollow|v[- ]up|russian twist|woodchop|pallof|dead bug|bird dog|oblique|side bend|l[- ]sit|toes to bar)"),
    ("porter", r"\b(carry|farmer|yoke|sled|prowler)"),
    ("isolation_bras", r"\b(curl|extension|kickback|skullcrusher|pushdown|wrist|tricep|bicep|raise|shrug)"),
    ("mobilite", r"\b(rotation|circle|roll)"),
]
PATTERN_BY_MUSCLE = {
    "quadriceps": "squat", "ischios": "charniere", "fessiers": "charniere",
    "abdos": "gainage", "dorsaux": "tirage_v", "milieu_dos": "tirage_h",
    "pectoraux": "poussee_h", "epaules": "poussee_v", "biceps": "isolation_bras",
    "triceps": "isolation_bras", "mollets": "mollets", "lombaires": "charniere",
    "adducteurs": "isolation_jambes", "abducteurs": "isolation_jambes",
    "trapezes": "tirage_h", "avant_bras": "isolation_bras", "cou": "mobilite",
}
# Zones articulaires sollicitées par schéma (pour exclure en cas de douleur).
ZONES = {
    "squat": ["genou", "hanche", "dos"], "fente": ["genou", "hanche", "cheville"],
    "charniere": ["dos", "hanche"], "poussee_h": ["epaule", "coude", "poignet"],
    "poussee_v": ["epaule", "dos", "coude"], "tirage_h": ["epaule", "coude", "dos"],
    "tirage_v": ["epaule", "coude"], "gainage": ["dos"], "porter": ["dos", "poignet"],
    "cardio": [], "pliometrie": ["genou", "cheville", "hanche"], "mollets": ["cheville"],
    "isolation_bras": ["coude", "poignet"], "isolation_jambes": ["genou"],
    "mobilite": [], "perinee": [], "respiration": [],
}
STAPLES = {
    "squat": r"^(barbell (full )?squat|back squat|front squat|barbell front squat|goblet squat|squat|dumbbell squat|leg press)$",
    "charniere": r"^(barbell deadlift|deadlift|romanian deadlift|barbell romanian deadlift|dumbbell romanian deadlift|stiff[- ]legged (barbell|dumbbell) deadlift|hip thrust|barbell hip thrust|trap bar deadlift|kettlebell swing|glute bridge)",
    "fente": r"^(bulgarian split squat|dumbbell lunges?|barbell lunge|walking lunges?|reverse lunge|dumbbell step ups?|split squats?)",
    "poussee_h": r"^(barbell bench press|bench press|dumbbell bench press|push[- ]?ups?|incline dumbbell press|dips?)",
    "poussee_v": r"^(overhead press|standing military press|barbell shoulder press|dumbbell shoulder press|seated dumbbell press|arnold press|landmine press)",
    "tirage_h": r"^(bent over barbell row|barbell row|seated cable rows?|one[- ]arm dumbbell row|dumbbell row|chest supported row|inverted row|t[- ]bar row)",
    "tirage_v": r"^(pull[- ]?ups?|pullups?|chin[- ]?ups?|lat pull ?down|wide[- ]grip lat pulldown|close[- ]grip lat pulldown|assisted pull[- ]?up)",
    "gainage": r"^(plank|side plank|dead bug|bird dog|pallof press|hollow hold|ab wheel)",
    "porter": r"^(farmer'?s? walk|farmers carry|suitcase carry)",
}
EXOTIC = re.compile(r"(manual|partner|clap|plyo push|one[- ]arm overhead|single[- ]arm overhead|fingertip|muscle[- ]up|kipping|zercher|jefferson|anderson|pin press|board press|chains|smith|guillotine|clock|spider|iron cross|dragon|planche|human flag|atlas|keg|log lift|tire flip|band suspended|jm press|sots|bradford|windmill|turkish|around the world|bottoms up)", re.I)
SIDED = re.compile(r"\b(left|right|gauche|droite)\b", re.I)
HIGH_PRESSURE = re.compile(r"\b(flutter|scissor|clap|crunch|sit[- ]?up|v[- ]up|jackknife|toes to bar|leg raise|hanging|russian twist|bicycle|ab roller|rollout|dragon flag)\b")


def strip_html(text):
    text = re.sub(r"<\s*(br|/p|/li)\s*/?>", "\n", text or "", flags=re.I)
    text = re.sub(r"<[^>]+>", "", text)
    text = html.unescape(text)
    return [line.strip() for line in text.split("\n") if len(line.strip()) > 3]


def norm(name):
    s = unicodedata.normalize("NFKD", name.lower())
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = re.sub(r"\(.*?\)", " ", s)
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    s = re.sub(r"\b(the|a|an|with|on|and)\b", " ", s)
    s = re.sub(r"s\b", "", s)
    return " ".join(s.split())


def slug(text):
    s = norm(text).replace(" ", "-")
    return s[:60] or "x"


def classify(name_en, muscles, category):
    n = " " + name_en.lower() + " "
    if category == "etirement":
        return "mobilite"
    if category == "cardio":
        return "cardio"
    if category == "pliometrie":
        return "pliometrie"
    for pattern, rx in PATTERNS:
        if re.search(rx, n):
            return pattern
    for m in muscles:
        if m in PATTERN_BY_MUSCLE:
            return PATTERN_BY_MUSCLE[m]
    return "mobilite"


def finalize(ex):
    pattern = ex["pattern"]
    name_en = (ex.get("nameEn") or ex["name"]).lower()
    ex["zones"] = sorted(set(ZONES.get(pattern, [])))
    ex.setdefault("impact", pattern == "pliometrie" or bool(re.search(r"\b(run|jump|hop|sprint|burpee|clap|skip|bound)", name_en)))
    ex["pressionAbdo"] = bool(HIGH_PRESSURE.search(name_en)) or ex["category"] in ("halterophilie", "strongman")
    ex["compose"] = pattern in ("squat", "charniere", "fente", "poussee_h", "poussee_v", "tirage_h", "tirage_v", "porter")
    full = (ex["name"] + " " + name_en).lower()
    if ex["equipment"] == ["poids_du_corps"]:
        if re.search(r"(machine|smith|leg press|presse|hack)", full):
            ex["equipment"] = ["machine"]
        elif re.search(r"(cable|poulie|pulldown|tirage vertical)", full):
            ex["equipment"] = ["poulie"]
        elif re.search(r"(barbell|barre\b|à la barre)", full):
            ex["equipment"] = ["barre"]
        elif re.search(r"(dumbbell|haltère|haltere)", full):
            ex["equipment"] = ["halteres"]
        elif re.search(r"(kettlebell)", full):
            ex["equipment"] = ["kettlebell"]
    if re.search(r"(pull[- ]?up|chin[- ]?up|muscle[- ]up|traction|hanging)", (ex["name"] + " " + name_en).lower()) \
            and not set(ex["equipment"]) & {"machine", "poulie", "elastiques", "barre_traction", "trx"}:
        ex["equipment"] = ["barre_traction"]
    rx = STAPLES.get(pattern)
    ex["staple"] = bool(rx and re.search(rx, name_en.strip(), re.I))
    ex["exotic"] = bool(EXOTIC.search(name_en)) or bool(SIDED.search(ex["name"] + " " + name_en))
    return ex


def from_fedb(e):
    muscles = [MUSCLE_FEDB[m] for m in e["primaryMuscles"] if m in MUSCLE_FEDB]
    secondary = [MUSCLE_FEDB[m] for m in e["secondaryMuscles"] if m in MUSCLE_FEDB and MUSCLE_FEDB[m] not in muscles]
    category = CAT_FEDB.get(e["category"], "force")
    ex = {
        "id": "fe-" + slug(e["id"]),
        "name": e["name"], "nameEn": e["name"],
        "category": category,
        "pattern": classify(e["name"], muscles, category),
        "level": LEVEL.get(e["level"], "intermediaire"),
        "equipment": [EQUIP_FEDB.get(e["equipment"], "autre")],
        "muscles": muscles, "secondary": secondary,
        "mechanic": e.get("mechanic"),
        "images": [FEDB_IMG + p for p in e["images"]],
        "video": None,
        "instructions": e["instructions"], "instructionsLang": "en",
        "tags": [], "source": "free-exercise-db",
        "license": "Domaine public (Unlicense)",
    }
    return finalize(ex)


def from_wger(e):
    tr = {t["language"]: t for t in e["translations"]}
    en, fr = tr.get(2), tr.get(12)
    if not en or len(en["name"].strip()) < 3:
        return None
    muscles = [MUSCLE_WGER[m["id"]] for m in e["muscles"] if m["id"] in MUSCLE_WGER]
    secondary = [MUSCLE_WGER[m["id"]] for m in e["muscles_secondary"] if m["id"] in MUSCLE_WGER and MUSCLE_WGER[m["id"]] not in muscles]
    equipment = sorted({EQUIP_WGER.get(q["id"], "autre") for q in e["equipment"]}) or ["poids_du_corps"]
    category = "cardio" if e["category"]["name"] == "Cardio" else "force"
    instructions_fr = strip_html(fr["description"]) if fr else []
    instructions_en = strip_html(en["description"])
    images = [i["image"] for i in sorted(e["images"], key=lambda i: not i.get("is_main"))]
    videos = [v["video"] for v in e["videos"]]
    ex = {
        "id": "wg-%d" % e["id"],
        "name": (fr["name"].strip() if fr else en["name"].strip()),
        "nameEn": en["name"].strip(),
        "category": category,
        "pattern": classify(en["name"], muscles, category),
        "level": "intermediaire",
        "equipment": equipment,
        "muscles": muscles, "secondary": secondary,
        "mechanic": None,
        "images": images, "video": videos[0] if videos else None,
        "instructions": instructions_fr or instructions_en,
        "instructionsLang": "fr" if instructions_fr else "en",
        "tags": [], "source": "wger",
        "license": "CC BY-SA, wger.de",
        "hasFr": bool(fr),
    }
    return finalize(ex)


def from_custom(e):
    ex = dict(e)
    ex.update({"nameEn": None, "secondary": [], "mechanic": None, "images": [], "video": None,
               "instructionsLang": "fr", "source": "coach-sport", "license": "Coach Sport"})
    zones = sorted(set(ZONES.get(ex["pattern"], [])))
    ex.setdefault("impact", False)
    ex["zones"] = zones
    ex["pressionAbdo"] = False
    ex["staple"] = ex["pattern"] in ("gainage", "porter", "squat", "charniere") and "rehab" not in ex["tags"] and "hyrox" not in ex["tags"]
    ex["exotic"] = False
    ex["compose"] = ex["pattern"] in ("squat", "charniere", "fente", "poussee_h", "poussee_v", "tirage_h", "tirage_v", "porter")
    return ex


# Images empruntées à un exercice équivalent de la banque, pour le module maison.
IMAGE_FROM = {
    "cs-pont-fessier-respire": "fe-butt-lift-bridge", "cs-dead-bug-talons": "fe-dead-bug", "cs-dead-bug": "fe-dead-bug",
    "cs-bird-dog": "wg-1572", "cs-planche-genoux": "fe-plank", "cs-planche-laterale-genoux": "fe-side-bridge",
    "cs-pallof-press": "fe-pallof-pres", "cs-squat-chaise": "fe-box-squat", "cs-mobilite-thoracique": "fe-torso-rotation",
    "cs-cat-camel": "fe-cat-stretch", "cs-face-pull": "fe-face-pull", "cs-sled-push": "fe-sled-push",
    "cs-sled-pull": "fe-backward-drag", "cs-wall-ball": "wg-1100", "cs-sandbag-lunge": "fe-bodyweight-walking-lunge",
    "cs-farmer-carry": "fe-farmer-walk", "cs-suitcase-carry": "fe-farmer-walk", "cs-rameur": "fe-rowing-stationary",
    "cs-velo": "fe-bicycling-stationary", "cs-course-fractionne": "fe-running-treadmill", "cs-course-footing": "fe-jogging-treadmill",
    "cs-nordic": "fe-natural-glute-ham-raise", "cs-step-up": "fe-dumbbell-step-up", "cs-goblet-squat-tempo": "fe-goblet-squat",
    "cs-hip-thrust-banc": "fe-barbell-hip-thrust", "cs-transverse-allonge": "fe-stomach-vacuum", "cs-marche-progressive": "fe-trail-running-walking",
}


def main(fedb_path, wger_path, out_path):
    fedb = json.loads(Path(fedb_path).read_text())
    wger = json.loads(Path(wger_path).read_text())
    custom = json.loads((HERE / "custom_exercises.json").read_text())

    bank, by_key = [], {}
    for e in fedb:
        ex = from_fedb(e)
        by_key[norm(ex["nameEn"])] = ex
        bank.append(ex)
    merged = 0
    for e in wger:
        ex = from_wger(e)
        if not ex:
            continue
        key = norm(ex["nameEn"])
        twin = by_key.get(key)
        if twin:
            merged += 1
            if ex.get("hasFr"):
                twin["name"] = ex["name"]
            if ex["instructionsLang"] == "fr":
                twin["instructions"], twin["instructionsLang"] = ex["instructions"], "fr"
            twin["video"] = twin["video"] or ex["video"]
            if not twin["images"]:
                twin["images"] = ex["images"]
            continue
        by_key[key] = ex
        ex.pop("hasFr", None)
        bank.append(ex)
    for ex in bank:
        ex.pop("hasFr", None)
    images_by_id = {x["id"]: x["images"] for x in bank}
    for e in custom:
        ex = from_custom(e)
        ex["images"] = list(images_by_id.get(IMAGE_FROM.get(ex["id"]), []))
        bank.append(ex)

    # Identifiants uniques (deux noms peuvent donner le même identifiant court).
    seen = {}
    for x in bank:
        if x["id"] in seen:
            seen[x["id"]] += 1
            x["id"] = "%s-%d" % (x["id"], seen[x["id"]])
        else:
            seen[x["id"]] = 1
    # Écarte les fiches vides (ni muscle, ni consigne, ni image).
    bank = [x for x in bank if x["muscles"] or x["instructions"] or x["images"]]
    bank.sort(key=lambda x: (x["source"] != "coach-sport", x["name"].lower()))
    Path(out_path).write_text(json.dumps({"version": 1, "count": len(bank), "exercises": bank}, ensure_ascii=False, separators=(",", ":")))
    stats = {
        "total": len(bank), "fusionnes": merged,
        "avec_image": sum(1 for x in bank if x["images"]),
        "avec_video": sum(1 for x in bank if x["video"]),
        "nom_fr": sum(1 for x in bank if x["source"] == "coach-sport" or (x.get("nameEn") and x["name"] != x["nameEn"])),
        "consignes_fr": sum(1 for x in bank if x["instructionsLang"] == "fr"),
    }
    print(json.dumps(stats, ensure_ascii=False))


if __name__ == "__main__":
    main(*sys.argv[1:4])
