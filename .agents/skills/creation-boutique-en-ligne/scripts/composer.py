#!/usr/bin/env python3
"""Sélectionne les modules d'une boutique, vérifie leur compatibilité et, en pile vanilla, assemble une démo."""
import argparse, json, pathlib, shutil, sys
from bibliotheque import RACINE, charger

ORDRES = {  # l'ordre de l'accueil change avec l'identité
    "plein-ecran": ["hero", "promo-banner", "category-section", "product-grid", "editorial", "media-carousel", "testimonials", "faq"],
    "magazine": ["hero", "editorial", "product-grid", "promo-banner", "category-section", "media-carousel", "testimonials", "faq"],
    "piece-unique": ["hero", "product-grid", "media-carousel", "editorial", "category-section", "promo-banner", "testimonials", "faq"],
    "mosaique": ["category-section", "hero", "product-grid", "promo-banner", "editorial", "media-carousel", "testimonials", "faq"],
    "video": ["hero", "media-carousel", "category-section", "editorial", "product-grid", "promo-banner", "testimonials", "faq"],
}


def composer(demande, modules):
    erreurs, choix = [], {}
    stack = demande.get("stack")
    if not stack:
        erreurs.append("'stack' manquant : lire le dépôt avant de composer.")
    for item in demande.get("modules", []):
        item = {"id": item} if isinstance(item, str) else dict(item)
        if item.get("id") not in modules:
            erreurs.append(f"module inconnu : {item.get('id')}")
            continue
        choix[item["id"]] = item
    ajoutes, pile = [], list(choix)
    while pile:
        for d in modules[pile.pop()]["requires"]:
            if d not in choix:
                choix[d] = {"id": d}
                ajoutes.append(d)
                pile.append(d)
    capacites = set(demande.get("capabilities", []))
    for i in list(choix):
        capacites.update(modules[i]["provides"] if modules[i]["layer"] == "integrations" else [])
    theme = demande.get("theme") or {}
    par_theme = {"hero": theme.get("accueil"), "product-card": theme.get("carte"), "header-nav": theme.get("navigation")}
    a_construire = []
    for i, item in choix.items():
        m = modules[i]
        for c in m["requires_capabilities"]:
            if c not in capacites:
                erreurs.append(f"{i} : capacité absente '{c}'")
        for x in m["conflicts"]:
            if x in choix:
                erreurs.append(f"{i} est incompatible avec {x}")
        if stack and "any" not in m["stacks"] and stack not in m["stacks"]:
            erreurs.append(f"{i} : non prévu pour la pile {stack}")
        item["variant"] = item.get("variant") or (par_theme.get(i) if par_theme.get(i) in m["variants"] else m["variants"][0])
        if item["variant"] not in m["variants"]:
            erreurs.append(f"{i} : variante inconnue '{item['variant']}' ({', '.join(m['variants'])})")
        item["props"] = item.get("props") or {}
        inconnues = set(item["props"]) - set(m["props"])
        if inconnues:
            erreurs.append(f"{i} : propriétés inconnues {sorted(inconnues)}")
        # Les propriétés de contenu viennent des données ; seules celles des fonctionnalités se règlent ici.
        if m["layer"] == "features":
            for nom, p in m["props"].items():
                if p["required"] and nom not in item["props"] and nom != "zones":
                    erreurs.append(f"{i} : propriété obligatoire '{nom}'")
        for besoin, nombre in m.get("needs", {}).items():
            if sum(besoin in modules[j]["provides"] for j in choix) < nombre:
                erreurs.append(f"{i} : il faut {nombre} module(s) fournissant '{besoin}'")
        if m["maturity"] == "spec" and m["layer"] != "integrations":
            a_construire.append(i)
    return {"name": demande.get("name", "Boutique"), "stack": stack, "currency": demande.get("currency", "FCFA"),
            "home": ORDRES.get(theme.get("accueil"), ORDRES["plein-ecran"]), "modules": list(choix.values()),
            "added_dependencies": ajoutes, "to_build": a_construire, "errors": erreurs}


def assembler(plan, theme, donnees, sortie, demo):
    if plan["stack"] != "vanilla":
        sys.exit("L'assemblage automatique ne couvre que la pile vanilla ; suivre le plan dans la pile existante.")
    sortie.mkdir(parents=True, exist_ok=True)
    if any(sortie.iterdir()):
        sys.exit("Le dossier de sortie doit être vide (aucun fichier existant n'est écrasé).")
    shutil.copytree(RACINE / "lib", sortie / "lib")
    c = theme.get("couleurs", {"fond": "#ffffff", "texte": "#111111", "accent": "#3344aa", "sur_accent": "#ffffff"})
    css = ":root{" + "".join(f"--{k.replace('_', '-')}:{v};" for k, v in c.items()) + f"--rayon:{theme.get('formes', '8px')};--police-titre:'{theme.get('titres', 'system-ui')}'}}"
    if theme.get("formes", "").startswith("999"):  # les arches valent pour les images, pas pour les boutons
        css += ":root{--rayon-bouton:8px}"
    (sortie / "theme.css").write_text(css, encoding="utf-8")
    config = {**plan, "demo": demo}
    (sortie / "config.js").write_text("export const config=" + json.dumps(config, ensure_ascii=False) + ";\nexport const data=" + json.dumps(donnees, ensure_ascii=False) + ";\n", encoding="utf-8")
    adaptateur = ('export const adapter={submitOrder:async()=>({message:"Démonstration : rien n\'a été envoyé ni payé."})};\n' if demo
                  else "// À raccorder au serveur réel : export const adapter={submitOrder:async(demande)=>({message})};\nexport const adapter=null;\n")
    (sortie / "adapter.js").write_text(adaptateur, encoding="utf-8")
    (sortie / "index.html").write_text(
        '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        '<title>Boutique</title><link rel="icon" href="data:,"><link rel="stylesheet" href="theme.css"><link rel="stylesheet" href="lib/base.css"><div id="app"></div>'
        '<script type="module">import{mount}from"./lib/app.js";import{config,data}from"./config.js";import{adapter}from"./adapter.js";mount(document.getElementById("app"),config,data,adapter)</script></html>',
        encoding="utf-8")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("demande", help="boutique.json")
    p.add_argument("--sortie")
    p.add_argument("--donnees", help="données réelles (JSON) ; sans elles, utiliser --demo")
    p.add_argument("--demo", action="store_true", help="données fictives clairement signalées")
    a = p.parse_args()
    modules, err = charger()
    if err:
        sys.exit("\n".join(err))
    demande = json.loads(pathlib.Path(a.demande).read_text(encoding="utf-8"))
    plan = composer(demande, modules)
    print(json.dumps(plan, ensure_ascii=False, indent=2))
    if plan["errors"]:
        sys.exit(1)
    if a.sortie:
        if bool(a.donnees) == a.demo:
            sys.exit("Choisir exactement une option : --donnees FICHIER ou --demo.")
        source = pathlib.Path(a.donnees) if a.donnees else RACINE / "exemples" / "donnees-fictives.json"
        assembler(plan, demande.get("theme") or {}, json.loads(source.read_text(encoding="utf-8")), pathlib.Path(a.sortie), a.demo)


if __name__ == "__main__":
    main()