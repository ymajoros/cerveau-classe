import {Component, input, output, signal} from '@angular/core';
import {t} from './i18n';
import {AnimalPortrait} from './animal-portrait';
import {Animal} from './animals';

@Component({
  selector: 'animal-toolbar',
  imports: [AnimalPortrait],
  host: {class: 'animal-toolbar'},
  template: `
    <animal-portrait [animal]="animal()" [selectable]="true" [expanded]="expanded()"
      [selectorId]="selectorId()" (choose)="expanded.set(!expanded())"/>
    <div>
      <div class="animal-navigation">
        <button type="button" [attr.aria-label]="t('Animal précédent')" (click)="move(-1)">←</button>
        <button type="button" [attr.aria-label]="t('Animal suivant')" (click)="move(1)">→</button>
      </div>
      @if(expanded()){
        <select [id]="selectorId()" [attr.aria-label]="t('Animal à afficher')" (change)="choose.emit(+$any($event.target).value)">
          @for(option of animals();track option.kind){
            <option [value]="option.kind" [selected]="option.kind===animal().kind">{{option.name}}</option>
          }
        </select>
      }
    </div>
  `,
})
export class AnimalToolbar {
  readonly t = t;
  animal = input.required<Animal>();
  animals = input.required<readonly Animal[]>();
  selectorId = input.required<string>();
  choose = output<number>();
  expanded = signal(false);

  move(offset: number) {
    const choices = this.animals();
    const index = choices.findIndex(animal => animal.kind === this.animal().kind);
    this.choose.emit(choices[(index + offset + choices.length) % choices.length].kind);
  }
}
