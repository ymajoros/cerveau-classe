// Each row extends one lesson. Keep the question, instructions and hint together.
export const extraChallenges = [
  [
    ['Trois différences', 'Trouve deux animaux dont les réponses diffèrent sur exactement trois indices.', 'Compare les plumes, les poils et les moustaches. Les deux animaux ne doivent ni aboyer ni miauler.'],
    ['Compare deux cris', 'Trouve deux animaux qui ont les mêmes indices sauf « Miaule » et « Aboie ».', 'L’un fait « Miaou ! », l’autre « Ouaf ! ».'],
    ['Quatre différences', 'Trouve deux animaux qui donnent quatre réponses différentes sur les cinq indices.', 'Commence par celui qui a des plumes. Choisis ensuite un animal qui fait entendre son cri.'],
  ],
  [
    ['Le concert des animaux', 'Le neurone « Concert » doit dire « Oui » aux animaux qui aboient ou miaulent. Il doit dire « Non » au lapin et à l’oiseau.', 'Qu’est-ce que les deux participants au concert savent faire ?'],
    ['La sieste au calme', 'Le neurone « Sieste » doit accepter le chat et le lapin. Il doit refuser le chien et l’oiseau.', 'Compare le lapin et le chien. Quel indice permet de les distinguer ?'],
    ['Retrouve le lapin', 'Parmi les quatre animaux, seul le lapin doit obtenir un « Oui ». Le poids des poils reste à zéro.', 'Quels indices le lapin partage-t-il avec le chat et le chien ? Qu’est-ce qui les distingue ?'],
  ],
  [
    ['Le chat passe sous le seuil', 'Le robot doit dire « Chat ». Choisis comment modifier ensemble les poids marqués « Oui ». Le seuil reste à 3 pour les trois derniers défis.', 'Le chat a trois indices actifs. Si chacun gagne un point, il en gagne trois.'],
    ['Le chien trompe le robot', 'Garde les réglages du défi précédent. Fais dire « Pas chat » au robot pour le chien. Observe aussi le score du chat.', 'Pour passer sous 3, diminue les poids actifs du chien. Deux de ces indices comptent aussi pour le chat.'],
    ['Répare la nouvelle erreur', 'Le chat a perdu des points à cause des poils et des moustaches. Fais-le reconnaître à nouveau et vérifie que les trois autres animaux restent sous le seuil.', 'Le chat récupère trois points. Le chien en récupère seulement deux.'],
  ],
  [
    ['Prédis la réponse du robot', 'Le robot regarde le chien. Quel neurone gagne avec ces poids, même si le robot se trompe ?', 'Compare les quatre totaux. Le chien a des poils, mais il ne miaule pas.'],
    ['Combien de points manque-t-il ?', 'Le robot regarde encore le chien. Combien de points faut-il ajouter au minimum au neurone « Chien » pour dépasser tous les autres ?', 'Une égalité ne suffit pas. Vise un point au-dessus du meilleur total.'],
    ['Deux neurones à corriger', 'Le robot voit un lapin. Chaque clic change le poids « Moustaches » du neurone choisi. En deux clics, fais gagner le lapin sans faire perdre le chat. Évite les égalités.', 'À combien de points le lapin est-il du premier ? Que donnerait une égalité ?'],
  ],
  [
    ['Ajoute une case', 'Recopie ton chiffre et ajoute une seule case. Avant de comparer, prédis comment le score va changer.', 'Seul le poids de la case ajoutée compte pour la différence.'],
    ['Efface une case', 'Recopie ton chiffre en enlevant une seule case. Prédis comment le score va changer.', 'Enlever une case de poids négatif augmente le score.'],
    ['Déplace une case', 'Déplace une seule case du chiffre vers une case vide. Prédis comment le score va changer.', 'Compare le poids de la nouvelle case à celui de la case effacée.'],
  ],
  [
    ['Observe les cases communes', 'Dessine un chiffre et décale-le d’une case à droite. Combien de cases sont allumées au même endroit dans les deux dessins ?', 'Compare les dessins ligne par ligne. Compte uniquement les cases présentes dans les deux.'],
    ['Trouve les nouvelles cases', 'Décale le chiffre d’une case vers le bas. Combien de cases sont maintenant allumées alors qu’elles étaient éteintes ?', 'Regarde chaque case du deuxième dessin. Était-elle vide dans le premier ?'],
    ['Change les entrées du cerveau', 'Décale ton chiffre d’une case à droite et d’une case vers le bas. Combien de cases ont changé au total ?', 'Compte les cases qui se sont éteintes et celles qui se sont allumées. Additionne les deux nombres.'],
  ],
];
