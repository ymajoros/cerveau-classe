import {Component, input, model} from '@angular/core';

@Component({
  selector: 'correction-choices',
  template: `
    <fieldset class="correction-options" [class.compact-correction]="compact()">
      <legend>1. {{weightPrompt()}}</legend>
      <p>{{activeDescription()}}</p>
      @for (option of weightOptions; track option.value) {
        <button type="button" [attr.aria-pressed]="weight()===option.value"
          [class.primary]="weight()===option.value" (click)="weight.set(option.value)">{{compact()?option.short:option.label}}</button>
      }
    </fieldset>
    @if (showThreshold()) {
    <fieldset class="correction-options" [class.compact-correction]="compact()">
      <legend>2. Que faire du seuil ?</legend>
      @if (availableThresholds(); as values) {
        <p>Choisis le seuil qui donne la bonne réponse pour cet animal.</p>
        <label class="threshold-choice">Points minimum pour dire « Chat »
          <select (change)="setMinimum($any($event.target).value)">
            <option value="" [selected]="threshold()===null">Choisir</option>
            @for (value of values; track value) {
              <option [value]="value" [selected]="threshold()!==null && value===currentThreshold()+threshold()!">{{value}}</option>
            }
          </select>
        </label>
      } @else {
        <p>Un seuil plus bas aide le robot à dire « oui ».</p>
        @for (option of thresholdOptions; track option.value) {
          <button type="button" [attr.aria-pressed]="threshold()===option.value"
            [class.primary]="threshold()===option.value" (click)="threshold.set(option.value)">{{compact()?option.short:option.label}}</button>
        }
        @if (threshold(); as change) {
          <p>Le seuil passerait de {{currentThreshold()}} à {{currentThreshold()+change}}.</p>
        }
      }
    </fieldset>
    }
  `,
})
export class CorrectionChoices {
  compact = input(false);
  showThreshold = input(true);
  weightPrompt = input('Que faire des poids des cases coloriées ?');
  activeDescription = input.required<string>();
  availableThresholds = input<readonly number[] | null>(null);
  currentThreshold = input.required<number>();
  weight = model<number | null>(null);
  threshold = model<number | null>(null);

  setMinimum(value: string) {
    this.threshold.set(value === '' ? null : Number(value) - this.currentThreshold());
  }

  readonly weightOptions = [
    {value: -1, label: 'Retirer 1 point', short: '−1 point'},
    {value: 0, label: 'Ne rien changer aux poids', short: 'Garder'},
    {value: 1, label: 'Ajouter 1 point', short: '+1 point'},
  ];
  readonly thresholdOptions = [
    {value: -1, label: 'Baisser le seuil de 1', short: 'Baisser de 1'},
    {value: 0, label: 'Garder le même seuil', short: 'Garder'},
    {value: 1, label: 'Monter le seuil de 1', short: 'Monter de 1'},
  ];
}
