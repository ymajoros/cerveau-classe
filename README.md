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
docker build -t cerveau-classe:0.1.68 .
docker run --rm -p 8080:8080 cerveau-classe:0.1.68
```

Le build exécute les tests Rust et compile Angular en mode production.
L’atelier est disponible sur <http://localhost:8080/>. Pour les tablettes,
ouvrir l’atelier depuis une adresse accessible sur le réseau de la classe.

## Déploiement k3s

Le chart dans `deploy/chart` utilise une seule réplique, Traefik et
cert-manager. La zone DNS doit pointer vers l’adresse de Traefik.
Sur le cluster Valuya à un seul nœud, l’image est importée dans containerd.
Utiliser un nouveau tag pour chaque version.

```sh
K3S_SSH=root@cerveau.valuya.be
docker save cerveau-classe:0.1.68 | ssh "$K3S_SSH" 'k3s ctr images import -'
helm --kube-context k3s-vm upgrade --install cerveau-classe deploy/chart \
  --namespace cerveau-classe --create-namespace --wait
```
