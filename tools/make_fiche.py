#!/usr/bin/env python3
"""Build docs/fiche/fiche-eleves.html: the two-page student handout.

Every illustration is inline SVG (no external image), so the HTML and the PDF
printed from it never show a broken image.
  python3 tools/make_fiche.py [CLASS_CODE] [--out FILE.html]
  Public copy served at /fiche/ (generic, QR code to solo mode):
    python3 tools/make_fiche.py --out frontend/src/assets/fiche/fiche-eleves.html
  (with a class code, the QR code opens that class robot, read only)
  google-chrome --headless=new --no-pdf-header-footer \
    --print-to-pdf=docs/fiche/fiche-eleves.pdf docs/fiche/fiche-eleves.html
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

import io, sys
import qrcode, qrcode.image.svg

# Arguments: [CLASS_CODE] [--out FILE.html]
_args = sys.argv[1:]
OUT = ROOT / 'docs/fiche/fiche-eleves.html'
if '--out' in _args:
    i = _args.index('--out')
    OUT = Path(_args[i + 1]).resolve()
    del _args[i:i + 2]
CLASS = _args[0] if _args else ''
QR_URL = f'cerveau.valuya.be/?robot={CLASS}' if CLASS else 'cerveau.valuya.be/?solo'
_buffer = io.BytesIO()
qrcode.make('https://' + QR_URL, image_factory=qrcode.image.svg.SvgPathImage, border=1).save(_buffer)
QR = _buffer.getvalue().decode().split('?>', 1)[-1].strip()

INK, GREEN, DARK, RED, LIGHT, GREY = '#183f48', '#24c08a', '#126557', '#c0392b', '#e6eeeb', '#7a9396'
FEATURES = ['Des poils', 'Des plumes', 'Aboie', 'Miaule', 'Moustaches']
CAT = [1, 0, 0, 1, 1]
DOG = [1, 0, 1, 0, 1]
W_CAT = [1, -2, -2, 2, 1]


def svg(w, h, body):
    return f'<svg viewBox="0 0 {w} {h}" xmlns="http://www.w3.org/2000/svg" font-family="inherit">{body}</svg>'


def text(x, y, s, size=11, fill=INK, anchor='start', weight='normal'):
    return f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}" text-anchor="{anchor}" font-weight="{weight}">{s}</text>'


def sign(v):
    return f'+{v}' if v > 0 else ('0' if v == 0 else f'−{-v}')


def wcolor(v):
    return '#bfe9d6' if v > 0 else ('#f5c6c0' if v < 0 else '#eef2f1')


def cat_head(cx, cy, r=26):
    ear = lambda s: f'<path d="M{cx+s*r*.85},{cy-r*.35} L{cx+s*r*.75},{cy-r*1.25} L{cx+s*r*.2},{cy-r*.9} Z" fill="#f2a65a" stroke="{INK}" stroke-width="1.6"/>'
    whisk = ''.join(f'<line x1="{cx+s*r*.25}" y1="{cy+r*.3+d}" x2="{cx+s*r*1.25}" y2="{cy+r*.15+d*2}" stroke="{INK}" stroke-width="1"/>'
                    for s in (-1, 1) for d in (-3, 3))
    return (ear(-1) + ear(1) + f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="#f2a65a" stroke="{INK}" stroke-width="1.6"/>'
            + f'<circle cx="{cx-r*.38}" cy="{cy-r*.12}" r="3" fill="{INK}"/><circle cx="{cx+r*.38}" cy="{cy-r*.12}" r="3" fill="{INK}"/>'
            + f'<path d="M{cx-4},{cy+r*.25} L{cx+4},{cy+r*.25} L{cx},{cy+r*.4} Z" fill="{INK}"/>' + whisk)


def arrow(x1, y1, x2, y2, color=INK):
    return (f'<line x1="{x1}" y1="{y1}" x2="{x2-6}" y2="{y2}" stroke="{color}" stroke-width="2"/>'
            f'<path d="M{x2},{y2} l-8,-5 v10 Z" fill="{color}"/>')


# 1 · Les yeux du robot: an animal becomes five numbers.
def step1():
    b = cat_head(45, 62) + text(45, 112, 'un chat', 11, anchor='middle') + arrow(85, 62, 120, 62)
    for i, (f, v) in enumerate(zip(FEATURES, CAT)):
        y = 14 + i * 22
        b += text(128, y + 13, f + ' ?', 11.5)
        b += f'<rect x="232" y="{y}" width="26" height="19" rx="4" fill="{GREEN if v else LIGHT}" stroke="{INK}"/>'
        b += text(245, y + 14, v, 12, '#fff' if v else INK, 'middle', 'bold')
        b += text(266, y + 14, 'Oui' if v else 'Non', 10, GREY)
    return svg(300, 124, b)


# 2 · Un premier neurone: inputs × weights, total, threshold.
def step2():
    b = ''
    for i, (f, v, w) in enumerate(zip(FEATURES, CAT, W_CAT)):
        y = 16 + i * 26
        b += f'<circle cx="16" cy="{y}" r="11" fill="{GREEN if v else LIGHT}" stroke="{INK}"/>' + text(16, y + 4, v, 11, '#fff' if v else INK, 'middle', 'bold')
        b += text(32, y + 4, f, 9.5, GREY)
        b += f'<line x1="98" y1="{y}" x2="196" y2="72" stroke="{GREEN if w > 0 else RED}" stroke-width="{1+abs(w)*1.2}" opacity="{1 if v else .3}"/>'
        b += f'<rect x="120" y="{y+(72-y)*.22-9}" width="30" height="16" rx="3" fill="#fff" stroke="{GREEN if w > 0 else RED}"/>'
        b += text(135, y + (72 - y) * .22 + 3, sign(w), 10.5, DARK if w > 0 else RED, 'middle', 'bold')
    b += f'<circle cx="214" cy="72" r="22" fill="#fff6e0" stroke="{INK}" stroke-width="2"/>' + text(214, 69, 'total', 9, anchor='middle') + text(214, 83, '4', 14, anchor='middle', weight='bold')
    b += arrow(237, 72, 258, 72) + text(282, 60, '4 ≥ 3', 11, anchor='middle', weight='bold') + text(282, 78, 'seuil', 9, GREY, 'middle')
    b += text(282, 98, '« Chat »', 11.5, DARK, 'middle', 'bold')
    return svg(310, 140, b)


# 3 · Apprendre de ses erreurs: lower the weights of the active inputs.
def step3():
    before = [1, 1, 1, 1, 1]
    after = [w - x for w, x in zip(before, DOG)]
    b = text(0, 12, 'Le chien', 10.5, weight='bold') + text(62, 12, 'Poids avant', 10.5, weight='bold') + text(150, 12, 'Poids après', 10.5, weight='bold')
    for i, (f, x, w0, w1) in enumerate(zip(FEATURES, DOG, before, after)):
        y = 22 + i * 20
        b += f'<rect x="0" y="{y}" width="56" height="17" rx="3" fill="{GREEN if x else LIGHT}"/>' + text(4, y + 12.5, f'{f} {x}', 8.8, '#fff' if x else INK)
        b += f'<rect x="72" y="{y}" width="34" height="17" rx="3" fill="{wcolor(w0)}"/>' + text(89, y + 13, sign(w0), 10.5, anchor='middle', weight='bold')
        if x:
            b += arrow(110, y + 8.5, 152, y + 8.5, RED) + text(130, y + 5, '−1', 9, RED, 'middle', 'bold')
        else:
            b += f'<line x1="110" y1="{y+8.5}" x2="152" y2="{y+8.5}" stroke="{GREY}" stroke-dasharray="3 3"/>'
        b += f'<rect x="156" y="{y}" width="34" height="17" rx="3" fill="{wcolor(w1)}"/>' + text(173, y + 13, sign(w1), 10.5, anchor='middle', weight='bold')
    b += text(200, 34, 'Chien avant : 3', 10, RED, weight='bold') + text(200, 47, '→ « Chat » ✗', 10, RED)
    b += text(200, 68, 'Chien après : 0', 10, DARK, weight='bold') + text(200, 81, '→ « Pas chat » ✓', 10, DARK)
    b += text(200, 102, 'Chat après : 1', 10, RED, weight='bold') + text(200, 115, '→ raté à son tour !', 10, RED)
    return svg(300, 124, b)


# 4 · Plusieurs neurones: one weight list per animal, the highest score wins.
def step4():
    neurons = [('Chat', W_CAT), ('Chien', [1, -2, 3, -2, 0]), ('Oiseau', [-2, 3, -1, -1, -1]), ('Lapin', [1, -2, -2, -2, 1])]
    scores = [sum(w * x for w, x in zip(ws, CAT)) for _, ws in neurons]
    b = text(0, 12, 'Entrée (chat)', 9.5, weight='bold')
    for j, (name, _) in enumerate(neurons):
        b += text(92 + j * 38, 12, name, 9.5, anchor='middle', weight='bold')
    for i, (f, x) in enumerate(zip(FEATURES, CAT)):
        y = 18 + i * 19
        b += f'<rect x="0" y="{y}" width="68" height="16" rx="3" fill="{GREEN if x else LIGHT}"/>' + text(4, y + 12, f'{f} {x}', 9, '#fff' if x else INK)
        for j, (_, ws) in enumerate(neurons):
            b += f'<rect x="{75+j*38}" y="{y}" width="34" height="16" rx="3" fill="{wcolor(ws[i])}" opacity="{1 if x else .45}"/>' + text(92 + j * 38, y + 12, sign(ws[i]), 10, anchor='middle', weight='bold')
    y = 18 + 5 * 19 + 4
    b += text(0, y + 12, 'Score', 10, weight='bold')
    for j, s in enumerate(scores):
        win = s == max(scores)
        b += f'<rect x="{75+j*38}" y="{y}" width="34" height="17" rx="3" fill="{DARK if win else "#fff"}" stroke="{INK}"/>' + text(92 + j * 38, y + 13, sign(s), 11, '#fff' if win else INK, 'middle', 'bold')
    b += text(232, 60, 'Le plus', 10.5, DARK, weight='bold') + text(232, 74, 'grand score', 10.5, DARK, weight='bold') + text(232, 88, 'gagne :', 10.5, DARK, weight='bold') + text(232, 106, '« Chat »', 12, DARK, weight='bold')
    return svg(300, 140, b)


DIGIT_1 = ['..#..', '.##..', '..#..', '..#..', '..#..']
DIGIT_0 = ['.###.', '.#.#.', '.#.#.', '.#.#.', '.###.']
W_ONE = [[-1, -1, 2, -1, -1]] * 5


def grid(x0, y0, rows, cell=13, weights=None, ink=None):
    b = ''
    for r in range(5):
        for c in range(5):
            x, y = x0 + c * cell, y0 + r * cell
            if weights:
                b += f'<rect x="{x}" y="{y}" width="{cell-1}" height="{cell-1}" fill="{wcolor(weights[r][c])}"/>' + text(x + cell / 2 - .5, y + cell * .72, sign(weights[r][c]), 7.5, anchor='middle', weight='bold')
            else:
                b += f'<rect x="{x}" y="{y}" width="{cell-1}" height="{cell-1}" fill="{INK if rows[r][c] == "#" else LIGHT}"/>'
    return b


def total(rows):
    return sum(W_ONE[r][c] for r in range(5) for c in range(5) if rows[r][c] == '#')


# 5 · Apprendre à lire: each pixel is an input with its own weight.
def step5():
    b = text(0, 11, 'Dessin', 9.5, weight='bold') + text(90, 11, 'Poids du neurone « 1 »', 9.5, weight='bold')
    b += grid(0, 18, DIGIT_1) + text(78, 54, '×', 16, anchor='middle', weight='bold') + grid(90, 18, None, weights=W_ONE)
    t1 = total(DIGIT_1)
    b += text(166, 44, f'= {sign(t1)}', 13, DARK, weight='bold') + text(166, 60, '« Oui, un 1 »', 10.5, DARK, weight='bold')
    b += grid(0, 90, DIGIT_0) + text(78, 126, '×', 16, anchor='middle', weight='bold') + grid(90, 90, None, weights=W_ONE)
    t0 = total(DIGIT_0)
    b += text(166, 116, f'= {sign(t0)}', 13, RED, weight='bold') + text(166, 132, '« Non »', 10.5, RED, weight='bold')
    b += text(166, 82, 'cases noires × poids', 8.5, GREY)
    return svg(310, 158, b)


# 6 · Le cerveau collectif: ten neurons, one score each.
def step6():
    scores = [-3, -5, 4, 9, -2, 3, -1, 1, 7, 5]
    b = grid(0, 30, ['###..', '...#.', '.##..', '...#.', '###..'], 12) + arrow(66, 60, 92, 60)
    base, k = 70, 5.5
    b += f'<line x1="98" y1="{base}" x2="300" y2="{base}" stroke="{GREY}"/>'
    for d, s in enumerate(scores):
        x = 102 + d * 20
        h = abs(s) * k
        col = DARK if s == max(scores) else ('#9fd8c3' if s > 0 else '#f0b9b1')
        b += f'<rect x="{x}" y="{base-h if s > 0 else base}" width="15" height="{h}" fill="{col}"/>'
        b += text(x + 7.5, 136, d, 11, DARK if s == max(scores) else INK, 'middle', 'bold')
        b += text(x + 7.5, (base - h - 3) if s > 0 else (base + h + 10), sign(s), 8, GREY, 'middle')
    b += text(102, 150, 'les neurones 0 à 9 · le 3 gagne, le 8 n’est pas loin', 9, GREY)
    return svg(305, 156, b)


STEPS = [
    ('Les yeux du robot', step1(),
     ['Le robot ne voit pas l’image.',
      'Il reçoit des <b>réponses à des questions</b>.',
      'Chaque réponse devient un nombre :<br><b>Oui = 1</b>, <b>Non = 0</b>.',
      'Ces nombres sont les <b>entrées</b>.'],
     ['Le reste (couleur, taille…), il l’ignore.']),
    ('Un neurone qui décide', step2(),
     ['Chaque entrée est <b>multipliée par son poids</b> : vert pousse vers « Oui », rouge vers « Non ».',
      'Entrée 0 : le poids s’annule. Entrée 1 : il compte.',
      'On additionne. Total ≥ <b>seuil</b> ? « Oui ».'],
     ['Chat : 1 + 0 + 0 + 2 + 1 = <b>4</b> → « Chat »',
      'Chien : 1 + 0 − 2 + 0 + 1 = <b>0</b> → « Pas chat »']),
    ('Apprendre de ses erreurs', step3(),
     ['Au départ, tous les poids valent +1. Seuil : 3.',
      'Le chien obtient 3 : le robot dit « Chat ». <b>Faux !</b>',
      'On <b>baisse de 1</b> les poids des entrées allumées.',
      'Les entrées à 0 n’ont rien ajouté : on n’y touche pas.'],
     ['Les poids sont <b>partagés</b> : maintenant, c’est le chat qui est raté.',
      'Il faut beaucoup d’exemples et de petites corrections.']),
    ('Plusieurs neurones', step4(),
     ['Un neurone par réponse, chacun avec <b>ses propres poids</b>.',
      'Tous reçoivent les mêmes entrées.',
      '<b>Le plus grand score gagne.</b>'],
     ['Chat +4 · Lapin 0 · Chien −1 · Oiseau −4']),
    ('Apprendre à lire', step5(),
     ['Un dessin est une grille de cases :<br>noire = 1, blanche = 0.',
      '<b>Chaque case est une entrée</b>, avec son poids.',
      'Neurone « 1 » : colonne du milieu +2,<br>autres cases −1.'],
     ['Le 1 : 5 cases à +2, 1 case à −1 → <b>+9</b>, « Oui »',
      'Le 0 : 2 cases à +2, 10 cases à −1 → <b>−6</b>, « Non »']),
    ('Le cerveau collectif', step6(),
     ['Dix neurones, un par chiffre.',
      'Le dessin passe dans les dix.',
      '<b>Le plus grand score donne la réponse.</b>'],
     ['Un 3 ressemble un peu à un 8.',
      'Avec une écriture nouvelle, le 8 peut gagner : l’IA se trompe.']),
]

CSS = f'''
@page{{size:A4;margin:11mm 13mm}}
@media screen{{
  html{{background:#f4f3ed}}
  body{{max-width:200mm;margin:0 auto;padding:6mm;background:white}}
  .print-only{{display:none}}
}}
@media screen and (max-width:720px){{
  body{{padding:3mm;font-size:12pt}}
  .step,.two,.three,.bottom{{grid-template-columns:1fr !important}}
  .step svg{{max-height:none;width:100%;height:auto}}
  .ex-table{{display:block;overflow-x:auto}}
  dl{{font-size:11pt}}
  .ex-table{{font-size:9pt}}
}}
*{{box-sizing:border-box}}
body{{font-family:"Atkinson Hyperlegible","Nunito","Segoe UI",Arial,sans-serif;color:{INK};font-size:10.6pt;line-height:1.32;margin:0}}
h1{{font-size:22pt;margin:0;color:{DARK};line-height:1.1}}
h2{{font-size:12.5pt;margin:0 0 .25em;color:{DARK}}}
p{{margin:.2em 0}}
.step p{{margin:.3em 0}}
header{{border-bottom:3px solid {GREEN};padding-bottom:.3em;margin-bottom:.5em}}
header small{{color:#4b6b70}}
.name{{border-bottom:1px dotted #4b6b70;display:inline-block}}
.step{{display:grid;grid-template-columns:84mm 1fr;gap:4mm;align-items:center;border:1.5px solid #cfe3de;border-radius:3mm;padding:1.8mm 3mm;margin-bottom:2.2mm;background:#f8fcfb;break-inside:avoid}}
.step svg{{width:100%;height:auto;max-height:37mm;display:block}}
.n{{display:inline-block;width:6.4mm;height:6.4mm;border-radius:50%;background:{DARK};color:white;text-align:center;line-height:6.4mm;font-size:10pt;margin-right:1.5mm}}
.ex{{color:#35585e;font-size:9.8pt;border-left:3px solid {GREEN};padding-left:2mm;margin-top:.35em}}
.box{{border:2px solid {GREEN};border-radius:3mm;padding:2.3mm 3.5mm;break-inside:avoid}}
.two{{display:grid;grid-template-columns:1fr 1fr;gap:3mm;margin-top:1mm}}
.formula{{text-align:center;font-size:12.5pt;font-weight:bold;color:{DARK};background:#fff6e0;border-radius:2mm;padding:1.6mm;margin:.4em 0}}
dl{{margin:0;display:grid;grid-template-columns:auto 1fr;gap:1mm 2mm;font-size:10pt}}
dt{{font-weight:bold}}dd{{margin:0}}
ul{{margin:.2em 0;padding-left:1.1em;font-size:10pt}}li{{margin:.1em 0}}
.qr{{display:flex;gap:3mm;align-items:center}}.qr svg{{width:28mm;height:28mm;flex:none}}
.ex-table{{border-collapse:collapse;width:100%;font-size:10.4pt;margin:.3em 0}}
.ex-table th,.ex-table td{{border:1px solid #b9d3cd;padding:.7mm 1.5mm;text-align:center}}
.ex-table th{{background:#e6f2ef}}.ex-table td:first-child,.ex-table th:first-child{{text-align:left}}
.blank{{display:inline-block;min-width:11mm;border-bottom:1.3px solid #183f48;height:4.5mm}}
.answers{{transform:rotate(180deg);font-size:8.6pt;color:#4b6b70;text-align:center;margin-top:1.2mm}}
.bottom{{display:grid;grid-template-columns:1.1fr 1.5fr .5fr;gap:3mm}}
.qrbox svg{{width:100%;height:auto;max-width:24mm;display:block;margin:1mm auto}}
.qrbox p{{font-size:9.6pt;text-align:center}}
.three{{display:grid;grid-template-columns:1fr 1fr 1fr;gap:3mm;font-size:10.2pt}}
.pb{{page-break-before:always}}
footer{{margin-top:2mm;font-size:8.5pt;color:#4b6b70;text-align:center}}
'''


def step_html(i, title, ill, how, ex):
    lines = ''.join(f'<p>{x}</p>' for x in how)
    return (f'<div class="step"><div>{ill}</div><div><h2><span class="n">{i}</span>{title}</h2>'
            f'{lines}<p class="ex">{"<br>".join(ex)}</p></div></div>')


HOME = ('<p>Teste le robot de ta classe :<br><b>cerveau.valuya.be/<wbr>?robot=' + CLASS + '</b></p><p>Tout l’atelier : <b>cerveau.valuya.be/<wbr>?solo</b></p>'
        if CLASS else '<p>Refais l’atelier en mode solo :<br><b style="white-space:nowrap">cerveau.valuya.be/?solo</b></p>')


def main():
    steps = [step_html(i + 1, *s) for i, s in enumerate(STEPS)]
    html = f'''<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Construisons un cerveau artificiel · Comment ça marche</title>
<style>{CSS}</style></head><body>
<header><small>Atelier · décembre 2026</small><h1>Comment marche un cerveau artificiel ?</h1>
<p class="print-only" style="margin-top:.3em">Prénom : <span class="name" style="min-width:55mm">&nbsp;</span> &nbsp; Équipe : <span class="name" style="min-width:70mm">&nbsp;</span></p></header>
<p>Un cerveau artificiel ne voit pas et ne comprend pas : il <b>multiplie, additionne et compare des nombres</b>. Il apprend en <b>corrigeant ses poids</b> quand il se trompe. Voici comment, en six idées.</p>
{''.join(steps[:3])}
<div class="formula">entrées × poids → on additionne → on compare au seuil → réponse</div>

<div class="box" style="margin-top:3mm"><h2>À toi de calculer !</h2>
<p>Avec les poids du neurone « Chat » de l’étape 2 (seuil 3), calcule le total de chaque animal. Le robot dit-il « Chat » ?</p>
<table class="ex-table">
<tr><th>Animal</th><th>Poils<br>+1</th><th>Plumes<br>−2</th><th>Aboie<br>−2</th><th>Miaule<br>+2</th><th>Moustaches<br>+1</th><th>Total</th><th>« Chat » ?</th></tr>
<tr><td>Lapin</td><td>1</td><td>0</td><td>0</td><td>0</td><td>1</td><td><span class="blank"></span></td><td><span class="blank"></span></td></tr>
<tr><td>Oiseau</td><td>0</td><td>1</td><td>0</td><td>0</td><td>0</td><td><span class="blank"></span></td><td><span class="blank"></span></td></tr>
<tr><td>Chat qui ne miaule pas</td><td>1</td><td>0</td><td>0</td><td>0</td><td>1</td><td><span class="blank"></span></td><td><span class="blank"></span></td></tr>
</table>
<p>Le lapin et le chat qui ne miaule pas ont le même total. Pourquoi ? Quelle question ajouterais-tu pour les séparer ?</p>
<p class="answers">Réponses : lapin 2, oiseau −2, chat qui ne miaule pas 2 : trois fois « Pas chat ». Le chat est raté car il a les mêmes entrées que le lapin. Une question comme « Longues oreilles ? » les sépare.</p>
</div>

<div class="pb"></div>
{''.join(steps[3:])}

<div class="box" style="margin:0 0 3mm"><h2>Et les vraies IA ?</h2>
<p><b>Même recette</b> (entrées × poids, le plus grand score gagne), mais en beaucoup plus grand :</p>
<div class="three">
<p><b>Des millions de neurones</b> en couches : traits et boucles d’abord, puis un 6, un visage.</p>
<p><b>Des milliards de poids</b>, corrigés par l’ordinateur à chaque erreur.</p>
<p><b>Des millions d’exemples.</b> Mal choisis, l’IA apprend mal.</p>
</div>
<p style="margin-top:.4em">Les IA qui écrivent (ChatGPT, Claude…) font pareil avec des mots : elles lisent <b>tout le texte qui précède, le contexte</b>, et donnent un score à chaque mot possible. Le meilleur s’ajoute au texte, et on recommence.</p></div>
<div class="bottom">
<div class="box"><h2>À retenir</h2><ul>
<li><b>Une IA calcule, elle ne comprend pas.</b> Elle ne connaît que ses entrées.</li>
<li><b>Les poids sont son savoir.</b> Apprendre, c’est changer les poids.</li>
<li><b>Elle apprend avec des exemples</b>, bons et mauvais.</li>
<li><b>Elle peut se tromper</b> sur ce qu’elle n’a jamais vu.</li></ul></div>
<div class="box"><h2>Les mots clés</h2><dl>
<dt>Entrée</dt><dd>un nombre donné au neurone (1 = oui, 0 = non)</dd>
<dt>Poids</dt><dd>le nombre qui multiplie l’entrée. Positif : il pousse vers « Oui ». Négatif : vers « Non ».</dd>
<dt>Seuil</dt><dd>le total à atteindre pour dire « Oui »</dd>
<dt>Neurone</dt><dd>il multiplie, il additionne, il décide</dd>
<dt>Score</dt><dd>le total ; le plus grand gagne</dd>
<dt>Entraînement</dt><dd>corriger les poids avec des exemples</dd></dl></div>
<div class="box qrbox"><h2>À la maison</h2>{QR}{HOME}</div>
</div>
</body></html>'''
    head, body = html.split('<body>', 1)
    # French typography: no line break inside « … » or before : ? ! ;
    for a, b in (('« ', '«\u00a0'), (' »', '\u00a0»'), (' :', '\u00a0:'), (' ?', '\u00a0?'), (' !', '\u00a0!'), (' ;', '\u00a0;')):
        body = body.replace(a, b)
    OUT.write_text(head + '<body>' + body)


if __name__ == '__main__':
    main()
