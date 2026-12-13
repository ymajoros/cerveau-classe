export interface Animal {
  name: string;
  image: string;
  x: readonly number[];
  kind: number;
}

// The binary answers describe the illustrated examples, in feature order.
export const animalFeatures = ['Des poils', 'Des plumes', 'Aboie', 'Oreilles pointues', 'Moustaches'];
export const lessonAnimals: readonly Animal[] = [
  {name: 'Chat', image: 'chat', x: [1, 0, 0, 1, 1], kind: 0},
  {name: 'Chien', image: 'chien', x: [1, 0, 1, 0, 1], kind: 1},
  {name: 'Oiseau', image: 'oiseau', x: [0, 1, 0, 0, 0], kind: 2},
  {name: 'Lapin', image: 'lapin', x: [1, 0, 0, 0, 1], kind: 3},
];
export const bonusMouse: Animal = {name: 'Souris', image: 'souris', x: [1, 0, 0, 0, 1], kind: 4};
