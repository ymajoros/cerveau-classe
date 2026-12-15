import {Component, input, output} from '@angular/core';
import {t} from './i18n';
import {Animal} from './animals';

@Component({
  selector: 'animal-portrait',
  template: `
    <figure class="animal-portrait">
      @if (selectable()) {
        <button type="button" class="animal-picker" [attr.aria-expanded]="expanded()"
          [attr.aria-label]="t('Choisir un animal. Animal affiché : %1', animal().name)"
          [attr.aria-controls]="expanded()?selectorId():null" (click)="choose.emit()">
          <img [src]="'/assets/' + animal().image + '.webp'" alt="" width="440" height="440">
          <span>{{t('Choisir un animal')}} <span aria-hidden="true">⌄</span></span>
        </button>
      } @else {
        <img [src]="'/assets/' + animal().image + '.webp'" [alt]="t('Portrait : %1', animal().name)"
          width="440" height="440">
      }
      <figcaption>{{animal().name}} @if(animal().kind === 0){<span>{{t('« Miaou ! »')}}</span>} @else if(animal().kind === 1){<span>{{t('« Ouaf ! »')}}</span>}</figcaption>
    </figure>
  `,
})
export class AnimalPortrait {
  readonly t = t;
  animal = input.required<Animal>();
  selectorId = input<string>();
  selectable = input(false);
  expanded = input(false);
  choose = output<void>();
}
