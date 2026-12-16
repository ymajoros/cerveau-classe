# Construisons un cerveau artificiel

Un atelier en six étapes pour découvrir comment un neurone artificiel
apprend. L’animateur crée une classe et affiche son QR code. Les élèves
reçoivent automatiquement l’un des dix numéros de groupe et une proposition
de nom d’équipe qu’ils peuvent modifier. L’animateur peut supprimer un groupe
depuis le tableau de bord pour réattribuer son numéro.
Le navigateur peut retrouver le même groupe à partir du code de classe. Le tableau de bord
propose un lien privé pour reprendre la classe sur un autre appareil.
Sur le même navigateur, l’espace animateur retrouve la dernière classe ouverte.
Le mot de passe animateur (8 caractères minimum) est demandé à chaque reprise, y compris via le lien privé. Les classes existantes le définissent à leur première reprise. Sur un appareil partagé, utilisez « Verrouiller » avant de partir. Les sessions expirent après huit heures ou au redémarrage du serveur.

L’atelier est disponible en français, néerlandais, anglais et roumain. Les boutons
FR · NL · EN · RO de l’en-tête changent la langue en un clic, sans perdre la progression.
Le lien `?lang=nl` (ou `fr`, `en`, `ro`) force une langue. Les textes français servent
de clés : les traductions sont dans `frontend/src/i18n/`.

Pendant la mise en commun de l’étape 6, l’animateur parcourt tous les dessins des
groupes (miniatures, flèches du clavier), voit en rouge ceux que le cerveau lit mal,
peut supprimer un dessin et lancer une correction automatique d’un neurone ou des dix.
Une musique de suspense, synthétisée dans le navigateur, précède la révélation de la
réponse du robot. Le bouton « Musique » la coupe.

- Robot d’une classe en lecture seule : `https://cerveau.valuya.be/?robot=CODE` — dessiner un chiffre, voir la réponse et les poids, essayer une correction +1/0/−1 sans rien enregistrer, parcourir la galerie. Le lien est affiché sur le tableau de bord ; à l’accueil, « Tester le robot » l’ouvre avec le code de classe saisi.
- Récapitulatif public : `https://cerveau.valuya.be/?recap` — l’introduction avec la balance, la fiche élève en page web (`/fiche/fiche-eleves.html`) et en PDF (`/fiche/fiche-eleves.pdf`). Liens depuis l’accueil, le mode solo et la page robot. La copie publique se régénère avec `python3 tools/make_fiche.py --out frontend/src/assets/fiche/fiche-eleves.html`, puis le PDF avec Chrome headless.

- [Mode solo](https://cerveau.valuya.be/?solo) — les six étapes sont accessibles à tout moment. Les essais restent en mémoire dans la page.

- [Atelier](https://cerveau.valuya.be/)
- [Espace animateur](https://cerveau.valuya.be/?animateur)

Axum sert l’API et l’application Angular. Les appareils synchronisent
leur état toutes les 1,5 secondes. Sur k3s, le volume persistant conserve
les classes, leurs dessins et les liens privés après redémarrage. En local,
monter un volume inscriptible et définir `CLASSROOM_DATA_DIR` sur son chemin
pour activer la persistance.

## Build et lancement local

```sh
docker build -t cerveau-classe:0.1.95 .
docker run --rm -p 8080:8080 cerveau-classe:0.1.95
```

Le build exécute les tests Rust et compile Angular en mode production.
L’atelier est disponible sur <http://localhost:8080/>. Pour les tablettes,
ouvrir l’atelier depuis une adresse accessible sur le réseau de la classe.

## Déploiement k3s

Le chart dans `deploy/chart` utilise une seule réplique, Traefik et
cert-manager. La zone DNS doit pointer vers l’adresse de Traefik.
Sur le cluster Valuya à un seul nœud, l’image est importée dans containerd.
Utiliser un nouveau tag pour chaque version.

Les classes sont enregistrées sur un volume persistant (`/var/lib/cerveau`, PVC
`cerveau-classe-classrooms`) : elles survivent aux redéploiements, et les
animateurs connectés le restent (sessions enregistrées sous forme d’empreinte).

Le déploiement est progressif (`RollingUpdate`, `maxUnavailable: 0`) : le nouveau
pod démarre à côté de l’ancien et ne reçoit le trafic qu’une fois prêt. Les deux
pods partagent le volume pendant la bascule et relisent une classe modifiée par
l’autre. Si le nouveau pod ne démarre pas (image absente, erreur), l’ancien
continue de servir et `helm --wait` échoue ; `helm rollback` nettoie.
Importer quand même l’image sur le nœud avant `helm upgrade`.

```sh
K3S_SSH=root@159.69.83.141
docker save cerveau-classe:0.1.95 | gzip -1 > cerveau-0.1.95.tar.gz
scp cerveau-0.1.95.tar.gz "$K3S_SSH":/tmp/
ssh "$K3S_SSH" 'gzip -dc /tmp/cerveau-0.1.95.tar.gz > /tmp/cerveau-0.1.95.tar &&
  k3s ctr images import --local --no-unpack /tmp/cerveau-0.1.95.tar &&
  k3s ctr images ls -q | grep cerveau-classe:0.1.95'
helm --kube-context k3s-vm upgrade --install cerveau-classe deploy/chart \
  --namespace cerveau-classe --create-namespace --wait
```

Pendant la mise en commun, un dessin validé (le robot le lit correctement, dès la révélation ou après correction) rejoint la galerie tout seul ; l’animateur peut aussi y ajouter un dessin ou
20 chiffres manuscrits d’exemple (jeu UCI optdigits, CC BY 4.0, générés par
`python3 tools/make_examples.py`). À l’étape 6, chaque élève peut aussi envoyer son dessin à la galerie (30 au
maximum par élève). Un dessin supprimé de la galerie ne revient pas dans les
exemples proposés. La réponse du robot reste cachée jusqu’à
« Révéler » pour chaque nouveau dessin, sauf si « Réponse affichée tout de suite » est activé.

Classe de démonstration pour la mise en commun (10 groupes entraînés sur de vrais
chiffres manuscrits) : `python3 tools/seed_demo.py https://cerveau.valuya.be acces.txt fr`.
Le mot de passe et le lien privé sont écrits dans `acces.txt`.
