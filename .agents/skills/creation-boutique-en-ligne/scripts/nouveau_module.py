#!/usr/bin/env python3
"""Crée la fiche d'un nouveau module (statut spec)."""
import argparse, json, re, sys
from bibliotheque import COUCHES, RACINE, charger

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("couche", choices=COUCHES)
p.add_argument("id")
p.add_argument("--nom", required=True)
p.add_argument("--description", required=True)
a = p.parse_args()
if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", a.id):
    sys.exit("Identifiant en minuscules et tirets.")
if a.id in charger()[0]:
    sys.exit("Identifiant déjà pris.")
f = RACINE / "modules" / a.couche / f"{a.id}.json"
f.write_text(json.dumps({"id": a.id, "layer": a.couche, "name": a.nom, "description": a.description, "maturity": "spec",
                         "stacks": ["any"], "variants": ["standard"], "props": {}, "requires": [], "requires_capabilities": [],
                         "provides": [], "conflicts": [], "compatibility": "À préciser.", "integration": ["À préciser."],
                         "tests": ["À écrire."], "code": None}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f)