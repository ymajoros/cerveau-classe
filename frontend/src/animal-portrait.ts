import {Component, input} from '@angular/core';
import {Animal} from './animals';

@Component({
  selector: 'animal-portrait',
  template: `
    <figure class="animal-portrait">
      <img [src]="'/assets/' + animal().image + '.webp'" [alt]="'Portrait : ' + animal().name"
        width="440" height="430">
      <figcaption>{{animal().name}} @if(animal().kind === 1){<span>« Ouaf ! »</span>}</figcaption>
    </figure>
  `,
})
export class AnimalPortrait {
  animal = input.required<Animal>();
}
