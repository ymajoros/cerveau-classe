import {Component, computed, signal} from '@angular/core';
import {animalFeatures, lessonAnimals} from './animals';

@Component({
  selector: 'class-intro',
  templateUrl: './intro.html',
  styleUrl: './intro.css',
})
export class Intro {
  readonly animals = lessonAnimals;
  readonly examples = [0, 2, 1, 3].map(kind => lessonAnimals[kind]);
  readonly criteria = animalFeatures.map((label, index) => {
    const weight = [1, -1, -1, 1, 1][index];
    return {label, weight, units: Array.from({length: Math.abs(weight)}, (_, unit) => unit)};
  });
  readonly page = signal(1);
  readonly revealed = signal(false);
  readonly selected = signal<readonly number[]>(this.criteria.map(() => 0));
  readonly subject = signal<string | null>(null);
  readonly minimum = signal(1);
  readonly matchesCat = computed(() => this.animals[0].x.every((value, i) => value === this.selected()[i]));
  readonly active = computed(() => this.criteria.filter((_, index) => this.selected()[index] === 1));
  readonly green = computed(() => this.active().flatMap(criterion =>
    Array.from({length: Math.max(0, criterion.weight)}, () => criterion.label)));
  readonly red = computed(() => this.active().flatMap(criterion =>
    Array.from({length: Math.max(0, -criterion.weight)}, () => criterion.label)));
  readonly score = computed(() => this.green().length - this.red().length);
  readonly offset = computed(() => this.page() === 3 ? this.minimum() - 1 : 0);
  readonly counterweights = computed(() => Array.from({length: this.offset()}, (_, i) => i));
  readonly tilt = computed(() => Math.sign(this.score() - this.offset()));
  readonly isCat = computed(() => this.tilt() > 0);

  changeCriterion(index: number, checked: boolean) {
    this.subject.set(null);
    this.selected.update(values => values.map((value, i) => i === index ? Number(checked) : value));
  }

  loadAnimal(kind: number) {
    const animal = this.animals[kind];
    this.selected.set(animal.x);
    this.subject.set(animal.name);
  }

  previous() {
    this.page.update(page => Math.max(1, page - 1));
  }

  next() {
    if (this.page() === 2) {
      if (!this.isCat() || this.matchesCat()) this.loadAnimal(3);
      this.minimum.set(1);
    }
    this.page.update(page => Math.min(3, page + 1));
  }
}
