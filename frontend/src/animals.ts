import {t} from './i18n';

export interface Animal {
  readonly key: string;
  readonly name: string;
  readonly image: string;
  readonly x: readonly number[];
  readonly kind: number;
}

// The name follows the chosen language; logic compares kinds, never names.
const animal = (key: string, image: string, x: readonly number[], kind: number): Animal =>
  ({key, image, x, kind, get name() { return t(key); }});

// The binary answers describe the illustrated examples, in feature order.
export const animalFeatureKeys = ['Des poils', 'Des plumes', 'Aboie', 'Miaule', 'Moustaches'];
export const featureNames = () => animalFeatureKeys.map(key => t(key));
export const lessonAnimals: readonly Animal[] = [
  animal('Chat', 'chat', [1, 0, 0, 1, 1], 0),
  animal('Chien', 'chien', [1, 0, 1, 0, 1], 1),
  animal('Oiseau', 'oiseau', [0, 1, 0, 0, 0], 2),
  animal('Lapin', 'lapin', [1, 0, 0, 0, 1], 3),
];
export const bonusMouse: Animal = animal('Souris', 'souris', [1, 0, 0, 0, 1], 4);
