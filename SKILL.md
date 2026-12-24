---
name: montage-short-vertical
description: Monter un short vertical face caméra façon Antoine Bouganne – coupes au ras du son, sous-titres sobres, illustrations, motion design et LUT offert.
---

# Montage de short vertical façon Antoine Bouganne

Règles utilisées par Claude pour monter les shorts d'Antoine Bouganne (Spam Business, Antoine Badhack).
Le but : une vidéo fluide, sans blanc, où tout ce qui est dit est illustré, et qui reste modifiable dans le logiciel de montage.

Réponds toujours dans la langue de la personne. Donne une estimation de temps au départ, puis travaille sans commenter chaque étape.

## 0. Ce qu'il faut au départ

- Le rush caméra ORIGINAL (jamais une version compressée pour le montage final) et, s'il existe, le son du micro (fichier séparé).
- Les illustrations : captures d'écran, enregistrements d'écran, extraits, photos. Demande à la personne à quel moment de son discours chacune va.
- Le logiciel de montage utilisé (Premiere Pro, Final Cut, DaVinci Resolve). Claude livre un XML (format Final Cut Pro 7 / xmeml) que ces logiciels importent, avec les fichiers à côté.
- Ce qui est dit à voix basse dans le rush pour Claude (« Claude, coupe ça », « zoome sur… ») est une consigne : l'appliquer, puis la couper du montage.

## 1. Qualité : résolution native, jamais réduite

- La séquence a la résolution et la cadence de la caméra (ex. vertical 4K = 2160x3840, 50 ou 60 im/s). Jamais de séquence 1080x1920 si la caméra filme en 4K.
- Le XML pointe vers les fichiers originaux. Une version compressée ne sert qu'à l'analyse.
- Chaque plan est coupé dans le fichier original entier, pour que la personne puisse rallonger une coupe elle-même dans son logiciel.
- Le son du micro est synchronisé sur la caméra (corrélation avec le son de la caméra) et posé sur la piste A1.

## 2. La règle des coupes : au ras du son

Un blanc = tout moment où aucun mot n'est prononcé : silence, respiration, souffle, « euh », bruit de bouche, regard dans le vide. Même une demi-seconde casse le rythme.

- Couper sur la forme d'onde du micro, par tranches de 5 ms :
  - début de plan = première tranche dont la crête dépasse -30 dBFS, moins 30 ms ;
  - fin de plan = dernière tranche au-dessus de -30 dBFS avant 40 ms de plat, plus 30 ms ;
  - résultat : environ 0,06 s de plat à chaque coupe, jamais plus de 0,07 s.
- La transcription automatique place souvent le début d'un mot trop tôt et sa fin trop tard. Toujours recaler sur la forme d'onde, jamais sur les seuls horaires de la transcription.
- Blancs à l'intérieur d'une phrase : couper ceux de 0,15 s et plus (garder 30 ms de chaque côté). Couper aussi les trous de 0,30 s et plus entre deux mots (souffle, hésitation).
- Respirations : celles entre -30 et -20 dBFS passent le seuil, il faut les repérer et les couper. Une respiration de micro se reconnaît à son énergie sous 95 Hz : si elle reste collée à une coupe, l'atténuer d'environ 18 dB.
- Ne jamais couper dans un mot, ni laisser entendre le bout d'un mot retiré au début ou à la fin d'un plan. Borner chaque coupe au creux d'énergie entre le mot gardé et le mot retiré.
- Ne jamais reprendre deux fois le même bout de son entre deux plans qui se suivent (sinon on entend un mot deux fois).
- Reprises et bégaiements : garder uniquement la DERNIÈRE prise, supprimer les essais ratés.
- Pas de plan plus court que 0,12 s. Les bruits isolés de moins de 60 ms sont supprimés.
- Exception : une action filmée (geste, démonstration) se garde en entier, même sans parole.
- Variante « rythme posé » (seulement si la personne la demande) : garder les regards caméra et les pauses voulues jusqu'à environ 1,7 s. Ne couper alors que les reprises, les consignes et les gros blancs.

Vérification avant de livrer :
1. Mesurer le plat à chaque coupe (0,07 s maximum, aucun plat de 0,15 s ou plus).
2. Re-transcrire le son monté : aucun mot répété, mangé ou à moitié coupé, aucune trace de reprise.
3. Vérifier qu'aucun plan ne reprend le son du plan précédent.

## 3. Cadrage

- 100 % par défaut. Un zoom de coupe à 115-120 % de temps en temps (environ 1 plan sur 9), jamais deux plans de suite, toujours à 100 % quand une illustration est à l'écran.
- Garder le visage au même endroit d'un plan à l'autre. Trop de zooms fatiguent.

## 4. Sous-titres sobres

- Une seule police et une seule graisse : Helvetica Neue Bold. Alternative gratuite : TeX Gyre Heros Bold. Interlettrage d'environ -1 %.
- Blanc pur, ou noir pur quand le fond derrière est clair. Pas de contour, pas d'ombre, pas de pastille.
- On met en avant par la TAILLE (mesures pour une vidéo de 2160 px de large) :
  - petits mots de liaison : 110 à 130 px ;
  - mot-clé : environ 3 fois plus gros ;
  - un mot géant derrière la tête 1 ou 2 fois par vidéo.
- 1 à 3 mots par bloc, 5 mots maximum sur 2 lignes. Un bloc ne coupe jamais une phrase en deux, et reste au moins 0,4 s à l'écran.
- Calés sur la voix : chaque bloc apparaît exactement quand le mot est prononcé (à 1 image près). Utiliser un alignement forcé mot par mot, puis recaler sur la forme d'onde. Rien ne reste ni n'avance pendant un silence.
- Placement : au niveau du torse, centré. Jamais sur le visage, ni sous la zone des boutons TikTok/Reels (bas et droite de l'écran).
- Animation quasi nulle : les petits mots apparaissent d'un coup, les mots-clés en fondu court (0,15 s). Pas de rebond, de zoom ni de tremblement.

## 5. Illustrations

- Tout ce qui est cité doit être montré, au moment exact où c'est dit : un site, un chiffre, une personne (« regardez comme lui » → l'extrait de cette personne), une preuve (capture qui montre le chiffre annoncé).
- Quand la personne montre quelque chose avec son doigt, il y a toujours une illustration à cet endroit, à ce moment-là.
- Cartes au-dessus de la tête (bas de la carte au-dessus de la casquette ou des cheveux, et sous la zone de l'interface en haut de l'écran). Coins arrondis, ombre douce, pas de gros cadre blanc.
- Entrée en « pop » : échelle 0,80 → 0,94 → 1,03 → 1,00 (2 images chacune). Sortie : 0,94 → 0,80.
- Derrière la tête : la personne détourée passe devant la carte (détourage image par image, par exemple avec RobustVideoMatting). Mais les chiffres et infos clés ne sont jamais cachés par la tête.
- Objets et produits toujours détourés sur fond transparent, jamais posés sur un carré blanc.
- Enregistrements d'écran :
  - recadrer pour cacher onglets, barre d'adresse et menus ;
  - aucun curseur de souris ;
  - zoomer sur l'info précise dont on parle ;
  - souligner de temps en temps d'un trait jaune pâle qui suit le défilement.
- Extraits d'autres créateurs : courts (7 à 15 s), resserrés, recadrés sur la personne, sans logo du média, sans couper la fin de sa phrase.
- Charte couleurs : jaune pâle #F4DA7A pour les soulignés et les montants, vert pour un chiffre positif, orange #FF9A3C pour un chiffre négatif, jamais de rouge.

## 6. Motion design

- Chaque élément animé est un calque transparent rendu à part, à la résolution de la séquence (MOV ProRes 4444 ou PNG avec transparence), posé sur une piste au-dessus de la caméra. Rien n'est réencodé, tout reste modifiable.
- Outils possibles : HyperFrames ou Remotion (animations HTML rendues en vidéo), ou Python (PIL/numpy + ffmpeg).
- Illustrer les métaphores mot pour mot : une jauge qui monte puis explose, un compteur qui grimpe, un solde bancaire qui monte au rythme du discours, un voile qui tombe…
- Sobre : une animation sert ce qui est dit, sinon on ne la met pas.

## 7. Son

- Voix nivelée autour de -16/-17 LUFS, micro-fondus de quelques millisecondes à chaque coupe.
- Gros mots : un bip assez long pour qu'on ne comprenne pas le mot.
- Musique de fond (version à part si demandée) : constante, autour de -30 à -32 dB sous la voix, de durée exacte (version recoupée avec une vraie fin), libre de droits (bibliothèque sous licence).

## 8. LUT offert : Antoine_Net_BronzeLeger_v1 (cadeau)

Fichier : `lut/Antoine_Net_BronzeLeger_v1.cube` (LUT 3D 33 points). Il donne une peau naturelle, légèrement bronzée et un peu chaude, sans effet « trop ».

- Premiere Pro : sélectionner un plan de la caméra → Couleur Lumetri → bouton « Source » (pour appliquer au clip maître, donc à tous les plans) → Créatif → Aspect → Parcourir → choisir le .cube → Intensité autour de 60 % (à régler entre 40 et 80 %). Dans les réglages de la séquence, décocher « Composite en couleur linéaire ».
- DaVinci Resolve / Final Cut : charger le .cube comme LUT de sortie ou d'effet, puis baisser son intensité.
- ATTENTION, c'est du sur-mesure : ce LUT a été réglé pour la pièce, la lumière et la caméra d'Antoine (Sony FX3, profil standard, lumière chaude de bureau). Le rendu dépend de ta pièce, de ta lumière et de ton setup. Règle d'abord l'exposition et la balance des blancs, puis teste plusieurs intensités. Si la peau devient orange ou trop pâle, baisse l'intensité ou corrige la température. Pour essayer et bidouiller, pas une règle absolue.
- Ne jamais mettre le LUT sur un calque au-dessus de tout : il colorerait aussi les cartes et les captures d'écran.

## 9. Livraison

- Un XML importable (séquence verticale native), le son monté en un seul WAV 48 kHz, et les dossiers `Sous-titres/`, `Illustrations/` et `Son/` à côté, avec les vrais chemins des fichiers (aucun média à relier à la main).
- Un petit `LISEZMOI.txt` : comment importer, où sont les fichiers, les passages à vérifier (marqueurs « À couper ? » sur les passages douteux plutôt que de trancher seul).
- Si la personne a déjà retouché le montage, ne jamais refaire une version qui écrase ses coupes. Faire seulement les modifications demandées, directement dans sa séquence.

## 10. Contrôle final (avant de livrer)

- Coupes : plat de 0,07 s maximum, pas de respiration, pas de mot mangé ou répété, seule la dernière prise est gardée.
- Consignes du rush appliquées, puis coupées.
- Sous-titres justes mot pour mot, calés à 1 image près, 0,4 s minimum, jamais sur le visage.
- Chaque chose citée est illustrée au bon moment ; aucun chiffre caché par la tête ; aucun curseur ni barre de navigateur.
- Résolution native ; tous les fichiers sont trouvés à l'import.
- Si possible, faire vérifier par un second agent qui n'a pas fait le montage.
