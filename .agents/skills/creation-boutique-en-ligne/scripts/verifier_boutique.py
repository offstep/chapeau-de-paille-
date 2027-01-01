#!/usr/bin/env python3
"""Contrôle mobile d'une page et, avec --scenario, d'un parcours. Codes : 0 sans problème, 1 problèmes, 2 non exécuté."""
import argparse, json, pathlib, re, sys

AUDIT = """(min)=>{const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden'};
const nom=e=>(e.tagName+' '+(e.getAttribute('aria-label')||e.innerText||e.name||'')).trim().slice(0,40);
return{large:document.documentElement.scrollWidth,
cassees:[...document.images].filter(i=>i.complete&&!i.naturalWidth).map(i=>i.src),
sansAlt:[...document.images].filter(i=>!i.hasAttribute('alt')).map(i=>i.src),
petits:[...document.querySelectorAll('button,a[href],select,input:not([type=hidden]),summary,[role=button]')].filter(vis)
 .filter(e=>!(e.tagName==='A'&&getComputedStyle(e).display==='inline'))
 .map(e=>{const t=(e.type==='checkbox'||e.type==='radio')&&e.closest('label')||e;const r=t.getBoundingClientRect();return r.width<min-.5||r.height<min-.5?nom(e):null}).filter(Boolean),
sansNom:[...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(vis).filter(e=>!e.labels.length&&!e.getAttribute('aria-label')).map(nom),
texte:document.body.innerText}}"""


def etape(page, s):
    action, cible = s["action"], s.get("selector")
    if action == "click":
        page.click(cible)
    elif action == "fill":
        page.fill(cible, s["value"])
    elif action == "select":
        page.select_option(cible, s["value"])
    elif action == "expect_text":
        page.wait_for_function("([c,t])=>document.querySelector(c)?.innerText.includes(t)", arg=[cible or "body", s["value"]])
    elif action == "expect_count":
        page.wait_for_function("([c,n])=>document.querySelectorAll(c).length===n", arg=[cible, s["value"]])
    else:
        raise ValueError(f"action inconnue : {action}")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("url")
    p.add_argument("--capture", default="capture.png")
    p.add_argument("--scenario", help="JSON : liste d'étapes")
    p.add_argument("--attendre", help="sélecteur qui signale que la page est prête")
    p.add_argument("--cible", type=int, default=44, help="taille tactile minimale en px (WCAG 2.2 AA : 24 ; recommandé : 44)")
    p.add_argument("--delai", type=int, default=15000)
    a = p.parse_args()
    try:
        from playwright.sync_api import sync_playwright, Error
    except ImportError:
        print("NON EXÉCUTÉ : Playwright n'est pas installé.", file=sys.stderr)
        return 2
    etapes = json.loads(pathlib.Path(a.scenario).read_text(encoding="utf-8")) if a.scenario else []
    pb = []

    def noter(message):
        if message not in pb:
            pb.append(message)

    def controler(page, ou):
        r = page.evaluate(AUDIT, a.cible)
        if r["large"] > 390:
            noter(f"{ou} : débordement horizontal ({r['large']} px)")
        for cle, libelle in (("cassees", "images cassées"), ("sansAlt", "images sans alt"), ("petits", f"cibles < {a.cible} px"), ("sansNom", "champs sans libellé")):
            if r[cle]:
                noter(f"{ou} : {libelle} : {r[cle][:4]}")
        if re.search("[\U0001F300-\U0001FAFF]", r["texte"]):
            noter(f"{ou} : emojis dans l'interface")

    with sync_playwright() as pw:
        nav = pw.chromium.launch()
        page = nav.new_page(viewport={"width": 390, "height": 844}, has_touch=True)
        page.set_default_timeout(a.delai)
        page.on("pageerror", lambda e: noter(f"erreur JS : {e}"))
        page.on("console", lambda m: m.type == "error" and noter(f"console : {m.text}"))
        page.on("requestfailed", lambda r: noter(f"requête échouée : {r.url} ({r.failure})"))
        page.on("response", lambda r: r.status >= 400 and noter(f"HTTP {r.status} : {r.url}"))
        courante = "l'ouverture"
        try:
            page.goto(a.url, wait_until="load")
            if a.attendre:
                page.wait_for_selector(a.attendre)
            try:
                page.wait_for_load_state("networkidle", timeout=a.delai)
            except Error:
                pass  # connexions permanentes : on contrôle tout de même
            controler(page, "ouverture")
            page.screenshot(path=a.capture, full_page=True)
            for n, s in enumerate(etapes, 1):
                courante = f"étape {n} ({s.get('action')} {s.get('selector', '')})"
                etape(page, s)
                controler(page, f"étape {n}")
        except (Error, ValueError, KeyError) as e:
            noter(f"parcours interrompu à {courante} : {str(e).splitlines()[0]}")
        nav.close()
    print("\n".join(pb) or f"Aucun problème détecté ({len(etapes)} étapes).")
    return 1 if pb else 0


if __name__ == "__main__":
    sys.exit(main())