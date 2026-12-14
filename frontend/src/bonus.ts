import {Component, computed, input, output, signal} from '@angular/core';
import {PixelGrid} from './grid';
import {WeightTable} from './weight-table';

import {Animal, animalFeatures, bonusMouse} from './animals';
import {AnimalPortrait} from './animal-portrait';
import {AnimalToolbar} from './animal-toolbar';
import {RobotSpeech} from './robot-speech';

interface Neuron {
  group: number;
  weights: number[];
  bias: number;
}

const blank = () => Array<number>(64).fill(0);
const dot = (weights: number[], pixels: number[], bias: number) =>
  weights.reduce((sum, weight, i) => sum + weight * pixels[i], bias);

@Component({
  selector: 'class-bonus',
  imports: [PixelGrid, AnimalPortrait, AnimalToolbar, RobotSpeech, WeightTable],
  templateUrl: './bonus.html',
})
export class Bonus {
  phase = input.required<number>();
  features = input.required<string[]>();
  animals = input.required<readonly Animal[]>();
  group = input.required<number>();
  neurons = input.required<Neuron[]>();

  level = signal(1);
  objective = computed(() => [
    ['Trouve deux animaux aux indices identiques', 'Repère un seul indice différent', 'Repère qui miaule'],
    ['Fais reconnaître seulement le chat', 'Fais reconnaître le chat et l’oiseau', 'Fais reconnaître les animaux à poils'],
    ['Empêche le robot de prendre le chien pour un chat', 'Écarte le chien avec un poids plus négatif', 'Règle les poids et le seuil pour reconnaître seulement le chat'],
    ['Trouve l’animal mal classé', 'Trouve les deux animaux mal classés', 'Répare le neurone « Chat »'],
    ['Compare deux écritures', 'Compare deux dessins avec autant de pixels', 'Essaie un dessin avec moins de pixels'],
    ['Déplace ton dessin', 'Déplace ton dessin en diagonale', 'Déplace ton dessin d’au moins trois cases'],
  ][this.phase()-1][this.level()-1]);
  completed = signal(false);
  close = output<void>();
  weightAnimalKind = signal<number | null>(null);
  weightAnimal = computed(() => this.animals()[this.weightAnimalKind() ?? (this.phase() === 3 ? 1 : 0)]);
  editableWeights = computed(() => this.phase() === 2 ? [1, 2, 3, 4] : this.phase() === 3 ? [2] : [0]);
  shownWeights = computed(() => this.features().map((_, i) => {
    if (this.phase() === 2) return this.weights()[i] ?? 0;
    if (this.phase() === 3) return i === 2 ? this.barkWeight() : 0;
    return i === 0 ? this.furWeight() : Number(i === 3);
  }));
  strongestNegative = computed(() => this.phase() === 3 && this.level() > 1 ? -2 : -1);
  startingPoints = computed(() => {
    if (this.phase() !== 3) return null;
    return this.negativeStartingPoints(this.weightAnimal().kind);
  });
  weightScore = computed(() => dot(this.shownWeights(), [...this.weightAnimal().x], this.startingPoints() ?? 0));
  weightPrediction = computed(() => this.phase() === 4
    ? this.predictAnimal(this.weightAnimal(), this.furWeight(), 1).name
    : this.binaryAnswer(this.weightScore() >= this.minimum()));
  expectedWeightPrediction = computed(() => {
    const kind = this.weightAnimal().kind;
    if (this.phase() === 4) return this.weightAnimal().name;
    return this.binaryAnswer(this.phase() === 3 ? kind === 0 : this.targetAnimals().includes(kind));
  });
  private binaryAnswer(recognized: boolean) {
    const identifiesChat = this.phase() === 3 || this.level() === 1;
    return identifiesChat ? (recognized ? 'Chat' : 'Pas chat') : (recognized ? 'Oui' : 'Non');
  }
  shownAnimals = computed(() => this.animals().filter(animal =>
    this.phase() !== 3 || animal.kind < 2 || (this.level() === 3 && animal.kind === 3)));
  first = signal('');
  second = signal('');
  animal = signal('');
  weights = signal<Record<number, number>>({});
  barkWeight = signal(0);
  minimum = signal(1);
  furWeight = signal(2);
  original = signal(blank());
  alternate = signal(blank());
  drawingMode = signal(1);
  offset = signal({x: 0, y: 0});
  feedback = signal<{ok: boolean; message: string} | null>(null);

  candidates = computed(() => [...this.animals(), bonusMouse]);
  firstAnimal = computed(() => this.candidates().find(animal => animal.name === this.first()));
  secondAnimal = computed(() => this.candidates().find(animal => animal.name === this.second()));
  testAnimal = computed(() => this.animals().find(candidate => candidate.name === this.animal()));
  shifted = computed(() => {
    const {x, y} = this.offset();
    const result = blank();
    this.original().forEach((value, i) => {
      const col = i % 8 + x;
      const row = Math.floor(i / 8) + y;
      if (value && col >= 0 && col < 8 && row >= 0 && row < 8) result[row * 8 + col] = 1;
    });
    return result;
  });

  hint = signal('');
  showHint() {
    const hints = [
      ['Regarde du côté des petits animaux à poils avec des moustaches.', 'Compare deux animaux qui se ressemblent. Vérifie chaque critère à tour de rôle.', 'Compare le chat avec un autre animal qui a aussi des poils et des moustaches. Lequel miaule ?'],
      ['Cherche un indice présent seulement chez le chat.', 'Tu peux donner un poids positif à un indice du chat et à un indice de l’oiseau.', 'Regarde le museau des trois animaux à poils. Qu’ont-ils en commun ?'],
      ['Un poids négatif retire des points à l’animal qui aboie.', 'Il faut retirer assez de points pour passer sous le seuil de 1.', 'Si un animal ne peut pas perdre de points avec « Aboie », essaie de monter le seuil.'],
      ['Essaie un animal à poils avec des moustaches qui n’est pas le chat.', 'Observe ce que le robot répond aux animaux à poils.', 'Essaie un poids plus petit pour que les poils comptent moins dans le choix du robot.'],
      ['Modifie un trait de ta première écriture dans la seconde grille.', 'Change la place d’une case sans en ajouter ni en retirer.', 'Garde la forme du chiffre et enlève quelques pixels à ses extrémités.'],
      ['Dessine au milieu de la grille pour avoir de la place autour du chiffre.', 'Une flèche horizontale puis une verticale suffit pour partir en diagonale.', 'Dessine un petit chiffre loin du bord pour pouvoir avancer de trois cases.'],
    ];
    this.hint.set(hints[this.phase()-1][this.level()-1]);
  }

  nextChallenge() {
    if (this.level() >= 3 || !this.feedback()?.ok) return;
    this.hint.set('');
    this.weightAnimalKind.set(null);
    this.first.set('');
    this.second.set('');
    this.animal.set('');
    this.weights.set({});
    this.barkWeight.set(0);
    this.minimum.set(1);
    this.furWeight.set(2);
    this.draw('original', blank());
    this.draw('alternate', blank());
    this.drawingMode.set(1);
    this.level.update(level => level + 1);
  }

  adjustWeight(index: number, delta: number) {
    const value = this.shownWeights()[index] + delta;
    if (this.phase() === 2) this.weights.update(weights => ({...weights, [index]: value}));
    else if (this.phase() === 3) this.barkWeight.set(value);
    else this.furWeight.set(value);
    this.feedback.set(null);
  }

  adjustMinimum(delta: number) {
    this.minimum.update(minimum => minimum + delta);
    this.feedback.set(null);
  }

  private targetAnimals() {
    return this.level() === 1 ? [0] : this.level() === 2 ? [0, 2] : [0, 1, 3];
  }

  private negativeStartingPoints(kind: number) {
    if (kind === 1) return this.level();
    if (kind === 0 && this.level() === 3) return 2;
    return 1;
  }

  draw(which: 'original' | 'alternate', pixels: number[]) {
    this[which].set(pixels);
    if (which === 'original') this.offset.set({x: 0, y: 0});
    this.feedback.set(null);
  }

  canShift(x: number, y: number) {
    const offset = this.offset();
    return this.original().includes(1) && this.original().every((value, i) => {
      const col = i % 8 + offset.x + x;
      const row = Math.floor(i / 8) + offset.y + y;
      return !value || (col >= 0 && col < 8 && row >= 0 && row < 8);
    });
  }

  shift(x: number, y: number) {
    if (!this.canShift(x, y)) return;
    this.offset.update(offset => ({x: offset.x + x, y: offset.y + y}));
    this.feedback.set(null);
  }

  verifyPair() {
    const a = this.firstAnimal();
    const b = this.secondAnimal();
    if (!a || !b || a === b) {
      this.result(false, 'Choisis deux animaux différents.');
      return;
    }
    const differences = this.features().filter((_, i) => a.x[i] !== b.x[i]);
    const level = this.level();
    const ok = level === 1 ? differences.length === 0 : level === 2 ? differences.length === 1
      : differences.length === 1 && differences[0] === animalFeatures[3];
    const names = differences.join(', ');
    this.result(ok, !differences.length
      ? 'Les cinq réponses sont identiques.'
      : `${differences.length} critère(s) diffèrent : ${names}.`);
  }

  verifyCat() {
    const targets = this.targetAnimals();
    const errors = this.animals().filter(animal => {
      const score = animal.x.reduce((sum, bit, i) => sum + bit * (this.weights()[i] ?? 0), 0);
      return (score > 0) !== targets.includes(animal.kind);
    });
    this.result(errors.length === 0, errors.length === 0
      ? 'Bravo ! Tous les animaux visés ont un score positif et les autres ont un score nul ou négatif.'
      : 'À revoir pour ' + errors.map(animal => animal.name.toLowerCase()).join(', ') +
        '. Vérifie quels animaux doivent obtenir un score positif.');
  }

  verifyNegative() {
    const level = this.level();
    const dog = this.negativeStartingPoints(1) + this.barkWeight();
    const cat = this.negativeStartingPoints(0);
    const threshold = this.minimum();
    const ok = dog < threshold && cat >= threshold && (level < 3 || 1 < threshold);
    const scores = level === 3 ? `Chat : ${cat}. Chien : ${dog}. Lapin : 1.`
      : `Chat : ${cat}. Chien : ${dog}.`;
    this.result(ok, ok ? `Correction réussie. ${scores}`
      : `${scores} Le chat doit atteindre le seuil de ${threshold} et les autres rester en dessous.`);
  }

  private predictAnimal(animal: Animal, furWeight: number, barkWeight: number) {
    const [fur, feathers, bark, meows, whiskers] = animal.x;
    const scores = [furWeight * fur + meows, barkWeight * bark, 3 * feathers, whiskers];
    return this.animals()[scores.indexOf(Math.max(...scores))];
  }

  verifyClassifier() {
    if (this.level() === 3) {
      const error = this.animals().find(animal => this.predictAnimal(animal, this.furWeight(), 1).kind !== animal.kind);
      this.result(!error, error
        ? `Le robot confond encore ${error.name.toLowerCase()} avec ${this.predictAnimal(error, this.furWeight(), 1).name.toLowerCase()}.`
        : 'Robot réparé ! Les quatre animaux sont reconnus.');
      return;
    }
    const animal = this.testAnimal();
    if (!animal) return;
    const prediction = this.predictAnimal(animal, 2, this.level() === 1 ? 3 : 1);
    if (this.level() === 1) {
      this.result(prediction.kind !== animal.kind, `Pour ${animal.name.toLowerCase()}, le robot répond « ${prediction.name.toLowerCase()} ».`);
      return;
    }
    const other = this.animals().find(candidate => candidate.name === this.second());
    if (!other || animal === other) {
      this.result(false, 'Choisis deux animaux différents.');
      return;
    }
    const second = this.predictAnimal(other, 2, 1);
    this.result(prediction.kind !== animal.kind && second.kind !== other.kind,
      `${animal.name} → ${prediction.name}. ${other.name} → ${second.name}.`);
  }

  verifyWriting() {
    const first = this.original();
    const second = this.alternate();
    if (!first.includes(1) || !second.includes(1) || first.every((v, i) => v === second[i])) {
      this.result(false, 'Dessine deux versions différentes du même chiffre.');
      return;
    }
    const ink = (pixels: number[]) => pixels.reduce((total, pixel) => total + pixel, 0);
    if (this.level() === 2 && ink(first) !== ink(second)) {
      this.result(false, `Tes dessins utilisent ${ink(first)} et ${ink(second)} pixels. Il en faut autant dans les deux.`);
      return;
    }
    if (this.level() === 3 && ink(second) >= ink(first)) {
      this.result(false, `Tes dessins utilisent ${ink(first)} et ${ink(second)} pixels. Allège le deuxième dessin.`);
      return;
    }
    const neuron = this.neurons().find(model => model.group === this.group());
    if (!neuron) {
      this.result(false, 'Deux écritures différentes. Entraîne d’abord le neurone de ton groupe pour les comparer.');
      return;
    }
    const threshold = 1 - neuron.bias;
    const scores = [first, second].map(pixels => dot(neuron.weights, pixels, 0));
    this.result(true, `Le neurone reconnaît le ${this.group()} sur ${scores.filter(score => score >= threshold).length} dessin(s) sur 2. Points : ${scores.join(' et ')}. Seuil : ${threshold}.`);
  }

  verifyShift() {
    const {x, y} = this.offset();
    if (!x && !y) {
      this.result(false, 'Dessine un chiffre, puis décale-le avec une flèche.');
      return;
    }
    if (this.level() === 2 && (!x || !y)) {
      this.result(false, 'Décale le dessin horizontalement et verticalement pour obtenir une diagonale.');
      return;
    }
    if (this.level() === 3 && Math.abs(x) + Math.abs(y) < 3) {
      this.result(false, 'Éloigne le dessin d’au moins trois cases au total, sans couper de pixels.');
      return;
    }
    if (this.neurons().length < 10) {
      this.result(true, 'Décalage réussi sans perdre de pixels. Les prédictions seront comparables quand les dix neurones seront entraînés.');
      return;
    }
    const predict = (pixels: number[]) => this.neurons().map(neuron => ({
      group: neuron.group,
      score: dot(neuron.weights, pixels, neuron.bias) / Math.max(1, Math.hypot(...neuron.weights)),
    })).sort((a, b) => b.score - a.score)[0].group;
    this.result(true, `Décalage réussi. Le cerveau prédit ${predict(this.original())} avant et ${predict(this.shifted())} après le déplacement.`);
  }

  private result(ok: boolean, message: string) {
    this.feedback.set({ok, message});
    if (ok && this.level() === 3) this.completed.set(true);
  }
}
