import {Component, input, output} from '@angular/core';
import {Animal} from './animals';

@Component({
  selector: 'animal-portrait',
  template: `
    <figure class="animal-portrait">
      @if (selectable()) {
        <button type="button" class="animal-picker" [attr.aria-expanded]="expanded()"
          [attr.aria-label]="'Choisir un animal. Animal affiché : ' + animal().name"
          [attr.aria-controls]="expanded()?selectorId():null" (click)="choose.emit()">
          <img [src]="'/assets/' + animal().image + '.webp'" alt="" width="440" height="440">
          <span>Choisir un animal <span aria-hidden="true">⌄</span></span>
        </button>
      } @else {
        <img [src]="'/assets/' + animal().image + '.webp'" [alt]="'Portrait : ' + animal().name"
          width="440" height="440">
      }
      <figcaption>{{animal().name}} @if(animal().kind === 0){<span>« Miaou ! »</span>} @else if(animal().kind === 1){<span>« Ouaf ! »</span>}</figcaption>
    </figure>
  `,
})
export class AnimalPortrait {
  animal = input.required<Animal>();
  selectorId = input<string>();
  selectable = input(false);
  expanded = input(false);
  choose = output<void>();
}
