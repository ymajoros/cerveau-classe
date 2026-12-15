import {Component, computed, input, output} from '@angular/core';

@Component({
  selector: 'weight-table',
  host: {style: 'display: block'},
  template: `
    <table class="neuron-table binary-table" aria-label="Des entrées à la sortie">
      <thead><tr><th scope="col">Entrées</th><th scope="col">Poids</th><th scope="col">Points</th></tr></thead>
      <tbody>
        @if(startingPoints()!==null){<tr><th colspan="2" scope="row">Score avant « Aboie »</th><td>{{startingPoints()}}</td></tr>}
        @for(feature of features();track feature;let i=$index){
          <tr [class.inactive-input]="!entries()[i]" [class.active-input]="entries()[i]">
            <th scope="row"><span>{{feature}}</span><small>{{entries()[i]?'✓ Oui':'— Non'}}</small></th>
            <td><div class="number-control">
              @if(editable().includes(i)){
                <button [attr.aria-label]="'Diminuer le poids : '+feature" [disabled]="weights()[i]<=minimum()"
                  (click)="adjust.emit({index:i,delta:-1})">−</button>
              }
              <strong>{{weights()[i]}}</strong>
              @if(editable().includes(i)){
                <button [attr.aria-label]="'Augmenter le poids : '+feature" [disabled]="weights()[i]>=maximum()"
                  (click)="adjust.emit({index:i,delta:1})">+</button>
              }
            </div></td>
            <td class="table-points">
              @if(entries()[i]&&activeWeightChange()){
                <span class="previous-points">{{weights()[i]-activeWeightChange()}} → </span>
              }
              {{entries()[i]*weights()[i]}}
            </td>
          </tr>
        }

      </tbody>
      <tfoot><tr><th scope="row">↓ Total</th><td>@if(startingPoints();as base){@let change=total()-base;<span class="score-equation">{{base}} {{change<0?'−':'+'}} {{change<0?-change:change}} =</span>}</td><td>{{total()}}</td></tr></tfoot>
    </table>
  `,
})
export class WeightTable {
  features = input.required<readonly string[]>();
  entries = input.required<readonly number[]>();
  weights = input.required<readonly number[]>();
  activeWeightChange = input(0);
  editable = input<readonly number[]>([]);
  minimum = input(-Infinity);
  maximum = input(Infinity);
  startingPoints = input<number | null>(null);
  adjust = output<{index: number; delta: number}>();
  total = computed(() => this.weights().reduce((sum, weight, i) => sum + weight * this.entries()[i], this.startingPoints() ?? 0));
}
