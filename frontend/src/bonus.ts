import {Component, computed, input, signal} from '@angular/core';
import {PixelGrid} from './grid';

import {Animal, bonusMouse} from './animals';
import {AnimalPortrait} from './animal-portrait';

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
  imports: [PixelGrid, AnimalPortrait],
  templateUrl: './bonus.html',
})
export class Bonus {
  phase = input.required<number>();
  features = input.required<string[]>();
  animals = input.required<readonly Animal[]>();
  group = input.required<number>();
  neurons = input.required<Neuron[]>();

  first = signal('');
  second = signal('');
  animal = signal('');
  weights = signal<Record<number, number>>({});
  barkWeight = signal(0);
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

  changeWeight(index: number, weight: number) {
    this.weights.update(weights => ({...weights, [index]: weight}));
    this.feedback.set(null);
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
    const same = a.x.every((bit, i) => bit === b.x[i]);
    this.result(same, same ? 'Bien vu ! Le robot reçoit exactement les mêmes réponses.'
      : 'Le robot peut les distinguer. Les réponses diffèrent pour ' +
        this.features().filter((_, i) => a.x[i] !== b.x[i]).join(', ') + '.');
  }

  verifyCat() {
    const errors = this.animals().filter(animal => {
      const score = animal.x.reduce((sum, bit, i) => sum + bit * (this.weights()[i] ?? 0), 0);
      return (score > 0) !== (animal.kind === 0);
    });
    this.result(errors.length === 0, errors.length === 0
      ? 'Bravo ! Le neurone reconnaît le chat même avec le poids des poils à zéro.'
      : 'À revoir pour ' + errors.map(animal => animal.name.toLowerCase()).join(', ') +
        '. Seul le chat doit obtenir un score positif.');
  }

  verifyNegative() {
    const score = 1 + this.barkWeight();
    this.result(score <= 0, score <= 0
      ? `Bingo ! Le chien obtient ${score} et le chat garde 1. Le poids négatif a corrigé l’erreur.`
      : `Le chien obtient encore ${score}. Choisis un poids qui ramène son score à zéro ou en dessous.`);
  }

  verifyClassifier() {
    const animal = this.testAnimal();
    if (!animal) return;
    const [fur, feathers, bark, ears, whiskers] = animal.x;
    const scores = [2 * fur + ears, 3 * bark, 3 * feathers, whiskers];
    const winner = scores.indexOf(Math.max(...scores));
    this.result(winner !== animal.kind, winner !== animal.kind
      ? `Tu as piégé le robot ! Pour ${animal.name.toLowerCase()}, il répond « ${this.animals()[winner].name.toLowerCase()} ».`
      : `Le robot répond « ${animal.name.toLowerCase()} ». Essaie un autre animal.`);
  }

  verifyWriting() {
    const first = this.original();
    const second = this.alternate();
    if (!first.includes(1) || !second.includes(1) || first.every((v, i) => v === second[i])) {
      this.result(false, 'Dessine deux versions différentes du même chiffre.');
      return;
    }
    const neuron = this.neurons().find(model => model.group === this.group());
    if (!neuron) {
      this.result(false, 'Deux écritures différentes. Entraîne d’abord le neurone de ton groupe pour les comparer.');
      return;
    }
    const scores = [first, second].map(pixels => dot(neuron.weights, pixels, neuron.bias));
    this.result(true, `Le neurone reconnaît le ${this.group()} sur ${scores.filter(score => score > 0).length} dessin(s) sur 2. Scores : ${scores.join(' et ')}.`);
  }

  verifyShift() {
    const {x, y} = this.offset();
    if (!x && !y) {
      this.result(false, 'Dessine un chiffre, puis décale-le avec une flèche.');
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
  }
}
