import {Component, computed, input, signal} from '@angular/core';
import {PixelGrid} from './grid';
import {lang, t} from './i18n';

interface Neuron {group: number; weights: number[]; bias: number}
interface Drawing {digit: number; pixels: number[]}

const points = (n: Neuron, x: readonly number[]) => n.weights.reduce((s, w, i) => s + w * x[i], n.bias);
// The score is the neuron's whole number of points, as in steps 1 to 5: the highest wins.
const rank = (neurons: readonly Neuron[], x: readonly number[]) =>
  neurons.map(n => ({g: n.group, s: points(n, x)})).sort((a, b) => b.s - a.s);
const blank = () => Array<number>(64).fill(0);

// Read-only robot of one class, shared with the pupils after the workshop.
// Nothing here is sent to the server: a proposed correction only shows what would happen.
@Component({
  selector: 'class-robot',
  imports: [PixelGrid],
  template: `
  <p class="home-links robot-solo"><a class="solo-link" href="/?solo">{{t('Jouer en solo')}} →</a>
    <small>{{t('Refais tout l’atelier, étape par étape.')}}</small>
    <a class="solo-link" href="/?recap">📄 {{t('Récapitulatif de l’atelier')}}</a></p>
  @if(error()){<section><p class="bad">{{error()}}</p></section>}
  @else if(!loaded()){<section><p>{{t('Chargement du robot…')}}</p></section>}
  @else{
  <section>
    <h2>{{t('Le robot de la classe %1',name()||code())}}</h2>
    <p><strong>{{date()?t('Voici le robot que vous avez imaginé en classe le %1.',date()):t('Voici le robot que vous avez imaginé en classe.')}}</strong></p>
    <p>{{t('Dessine un chiffre et regarde ce que le robot répond. Tu peux tout essayer : rien n’est enregistré, le robot de la classe ne change pas.')}}</p>
    @if(!neurons().length){<p class="bad">{{t('Ce robot n’a encore aucun neurone entraîné.')}}</p>}
    <div class="robot-layout">
      <div>
        <pixel-grid [values]="pixels()" [mode]="pen()" (changed)="draw($event)"/>
        <div class="row">
          <button type="button" [class.primary]="pen()===1" (click)="pen.set(1)">✏️ {{t('Dessiner')}}</button>
          <button type="button" [class.primary]="pen()===0" (click)="pen.set(0)">🧽 {{t('Gommer')}}</button>
          <button type="button" (click)="clear()">📄 {{t('Nouveau')}}</button>
        </div>
      </div>
      <div class="robot-answer">
        @if(drawn()&&ranking().length){
          <p class="robot-guess">🤖 {{t('Réponse du robot :')}} <strong>{{ranking()[0].g}}</strong>@if(ranking()[0].s<=0){ <span class="unsure">{{t('(pas sûr)')}}</span>}</p>
          <ol class="robot-scores">
            @for(s of ranking();track s.g){
              <li [class.winner]="$first" [class.chosen]="s.g===selected()" [class.negative]="s.s<0">
                <button type="button" (click)="select(s.g)" [attr.aria-label]="t('Voir les poids du neurone %1',s.g)"><strong>{{s.g}}</strong><span>{{t('%1 points',s.s)}}</span></button>
              </li>
            }
          </ol>
          <small>{{t('Chaque neurone compte ses points. Le plus grand nombre de points gagne. Clique sur un chiffre pour voir les poids de son neurone.')}}</small>
          @if(ranking()[0].s<=0){<p>{{t('Aucun neurone ne dit « Oui » : le robot choisit quand même celui qui a le plus de points.')}}</p>}
          <fieldset>
            <legend>{{t('Quel chiffre as-tu dessiné ?')}}</legend>
            <div class="row">@for(k of digits;track k){<button type="button" [class.primary]="label()===k" (click)="choose(k)">{{k}}</button>}</div>
          </fieldset>
          @let d=label();
          @if(d!==null){
            @let w=ranking()[0].g;
            @if(w===d){<p class="good">✓ {{t('Le robot a juste.')}}</p>}
            @else{
              <p class="bad">✗ {{t('Le robot répond %1 au lieu de %2. Quelle correction proposes-tu ?',w,d)}}</p>
              <div class="robot-fix">
                <span>{{t('Neurone %1 (la réponse du robot)',w)}}</span>
                <div class="row">@for(c of changes;track c){<button type="button" [class.primary]="wrongFix()===c" (click)="wrongFix.set(c)">{{sign(c)}}</button>}</div>
                <span>{{t('Neurone %1 (la bonne réponse)',d)}}</span>
                <div class="row">@for(c of changes;track c){<button type="button" [class.primary]="rightFix()===c" (click)="rightFix.set(c)">{{sign(c)}}</button>}</div>
              </div>
              @if(wrongFix()!==null&&rightFix()!==null){
                <p>{{t('Neurone %1 : %2 → %3 points. Neurone %4 : %5 → %6 points.',w,score(w),fixedScore(w),d,score(d),fixedScore(d))}}</p>
                <p><strong>{{t('Le robot répondrait alors %1.',fixedRanking()[0]?.g)}}</strong> {{fixedRanking()[0]?.g===d?'✓':'✗'}}</p>
                @if(wrongFix()!==-1||rightFix()!==1){<p><small>{{t('Indice : on baisse le neurone qui a gagné à tort (−1) et on monte celui qui aurait dû gagner (+1).')}}</small></p>}
                <p><small>{{t('Pour information seulement : le robot de la classe ne change pas.')}}</small></p>
              }
            }
          }
        }@else{<p>{{t('Dessine un chiffre dans la grille.')}}</p>}
      </div>
    </div>
  </section>

  @if(neuron();as n){
  <section>
    <h2>{{t('Les poids du neurone %1',n.group)}}</h2>
    <div class="robot-layout">
      <div><pixel-grid [values]="shownWeights()" [weights]="true" [highlight]="pixels()" [editable]="false"/></div>
      <div>
        <p>{{t('Les cases entourées sont celles de ton dessin. Le neurone additionne leurs poids, plus son départ (%1).',n.bias)}}</p>
        <p class="robot-points">{{t('Est-ce un %1 ? Le neurone dit « %2 » (%3 points).',n.group,neuronPoints()>0?t('Oui'):t('Non'),neuronPoints())}}</p>
        <fieldset>
          <legend>{{t('Proposer une correction pour le neurone %1',n.group)}}</legend>
          <div class="row">@for(c of changes;track c){<button type="button" [class.primary]="trial()===c" [disabled]="!drawn()" (click)="trial.set(c)">{{c>0?'+1':c<0?'−1':'0'}}</button>}</div>
          @if(trial()!==null){
            <p>{{t('Avec %1, chaque case de ton dessin et le départ changent de %1.',sign(trial()!))}} {{t('Le neurone passerait de %1 à %2 points, et le robot répondrait %3.',neuronPoints(),trialPoints(),trialRanking()[0]?.g)}}</p>
            @if(label()!==null){<p [class.good]="trial()===expected()" [class.bad]="trial()!==expected()">{{trial()===expected()?t('C’est bien la correction prévue par la règle.'):t('La règle proposerait %1.',sign(expected()))}}</p>}
            <p><small>{{t('Pour information seulement : le robot de la classe ne change pas.')}}</small></p>
          }
        </fieldset>
      </div>
    </div>
  </section>
  }

  <section>
    <h2>{{t('La galerie de la classe')}}</h2>
    @if(gallery().length){
      <p>{{t('Le robot lit correctement %1 dessins sur %2. Clique sur un dessin pour l’essayer.',gallery().length-galleryErrors(),gallery().length)}}</p>
      <div class="robot-gallery">
        @for(g of galleryView();track $index){
          <button type="button" class="digit-thumbnail" [class.incorrect]="!g.ok" (click)="open(g.drawing)" [attr.aria-label]="t('Dessin du chiffre %1',g.drawing.digit)">
            <pixel-grid [values]="g.drawing.pixels" [editable]="false"/><span>{{g.drawing.digit}}{{g.ok?'':' ✗'}}</span>
          </button>
        }
      </div>
      <small>{{t('En rouge, les dessins que le robot lit mal.')}}</small>
    }@else{<p>{{t('La galerie est vide.')}}</p>}
  </section>
  }
  `,
  styles: [`
    .robot-layout{display:flex;flex-wrap:wrap;gap:24px;align-items:flex-start}
    .robot-layout>div{flex:1 1 260px}
    .robot-guess{font-size:1.4em;margin:0 0 .5em}.robot-guess strong{font-size:1.6em;color:#176b63}
    .robot-scores{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
    .robot-scores button{width:100%;margin:0;padding:6px;display:flex;flex-direction:column;align-items:center}
    .robot-scores strong,.robot-guess strong{background:none;padding:0;color:inherit;font-size:1.5em}
    .robot-guess strong{color:#176b63}
    .robot-scores .winner button{background:#176b63;color:white}
    .robot-scores .negative button{opacity:.45}
    .robot-scores .chosen button{outline:3px solid #ec8b00}
    .robot-points{font-weight:bold}
    .robot-solo{display:flex;align-items:center;gap:.6em;flex-wrap:wrap}
    .robot-solo small{margin:0}
    .unsure{font-size:.7em;color:#b45f06;margin-left:.4em}
    .robot-fix{display:grid;grid-template-columns:auto 1fr;gap:4px 10px;align-items:center}
    fieldset{border:1px solid #dedfd6;border-radius:12px;margin:10px 0}
    .robot-gallery{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}
    .robot-gallery button{margin:0;padding:4px;display:flex;flex-direction:column;align-items:center}
    .robot-gallery .grid{width:44px;gap:1px;pointer-events:none}
    .robot-gallery .incorrect{border-color:#b43e37;background:#fbe9e7}
  `],
})
export class Robot {
  readonly t = t;
  readonly digits = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  readonly changes = [1, 0, -1];
  code = input.required<string>();
  neurons = signal<Neuron[]>([]);
  gallery = signal<Drawing[]>([]);
  name = signal('');
  created = signal<number | null>(null);
  date = computed(() => { const c = this.created(); return c ? new Intl.DateTimeFormat(lang(), {day: '2-digit', month: '2-digit', year: 'numeric'}).format(new Date(c * 1000)) : ''; });
  loaded = signal(false);
  error = signal('');
  pixels = signal(blank());
  pen = signal(1);
  picked = signal<number | null>(null);
  label = signal<number | null>(null);
  trial = signal<number | null>(null);
  wrongFix = signal<number | null>(null);
  rightFix = signal<number | null>(null);
  drawn = computed(() => this.pixels().includes(1));
  ranking = computed(() => rank(this.neurons(), this.pixels()));
  selected = computed(() => this.picked() ?? (this.drawn() ? this.ranking()[0]?.g : this.neurons()[0]?.group) ?? null);
  neuron = computed(() => this.neurons().find(n => n.group === this.selected()) ?? null);
  neuronPoints = computed(() => { const n = this.neuron(); return n ? points(n, this.pixels()) : 0; });
  // The neuron as it would be after the proposed change (never saved).
  private changed = computed(() => {
    const n = this.neuron(), c = this.trial();
    if (!n || c === null) return null;
    return {group: n.group, weights: n.weights.map((w, i) => w + c * this.pixels()[i]), bias: n.bias + c};
  });
  shownWeights = computed(() => (this.changed() ?? this.neuron())?.weights ?? blank());
  trialPoints = computed(() => { const n = this.changed(); return n ? points(n, this.pixels()) : 0; });
  trialRanking = computed(() => { const n = this.changed(); return n ? rank(this.neurons().map(m => m.group === n.group ? n : m), this.pixels()) : []; });
  // The step 5 rule: +1 if it should say yes and says no, −1 if the reverse.
  expected = computed(() => { const n = this.neuron(), d = this.label(); return n && d !== null ? Number(d === n.group) - Number(this.neuronPoints() > 0) : 0; });
  // The robot's wrong answer lowered and the right digit raised, as proposed (never saved).
  private fixedNeurons = computed(() => {
    const d = this.label(), x = this.pixels(), w = this.ranking()[0]?.g;
    const change = (g: number) => (g === w ? this.wrongFix() ?? 0 : 0) + (g === d ? this.rightFix() ?? 0 : 0);
    return this.neurons().map(n => { const c = change(n.group); return {group: n.group, weights: n.weights.map((v, i) => v + c * x[i]), bias: n.bias + c}; });
  });
  fixedRanking = computed(() => rank(this.fixedNeurons(), this.pixels()));
  score(g: number) { const n = this.neurons().find(m => m.group === g); return n ? points(n, this.pixels()) : 0; }
  fixedScore(g: number) { const n = this.fixedNeurons().find(m => m.group === g); return n ? points(n, this.pixels()) : 0; }
  galleryView = computed(() => this.gallery().map(drawing => ({drawing, ok: rank(this.neurons(), drawing.pixels)[0]?.g === drawing.digit})));
  galleryErrors = computed(() => this.galleryView().filter(g => !g.ok).length);

  constructor() {
    queueMicrotask(() => void this.load());
  }
  async load() {
    try {
      const response = await fetch('/api/robot/' + encodeURIComponent(this.code()));
      if (!response.ok) throw Error();
      const data = await response.json();
      this.neurons.set(data.neurons);
      this.gallery.set(data.gallery);
      this.name.set(data.name ?? '');
      this.created.set(data.created ?? null);
      this.loaded.set(true);
    } catch {
      this.error.set(t('Classe introuvable. Vérifie le code dans le lien.'));
    }
  }
  sign(v: number) { return v > 0 ? '+' + v : v < 0 ? '−' + (-v) : '0'; }
  draw(p: number[]) { this.pixels.set(p); this.trial.set(null); this.picked.set(null); this.wrongFix.set(null); this.rightFix.set(null); }
  clear() { this.draw(blank()); this.label.set(null); }
  select(g: number) { this.picked.set(g); this.trial.set(null); }
  choose(d: number) { this.label.set(d); this.picked.set(d); this.trial.set(null); this.wrongFix.set(null); this.rightFix.set(null); }
  open(d: Drawing) { this.draw([...d.pixels]); this.label.set(d.digit); this.picked.set(d.digit); window.scrollTo({top: 0, behavior: 'smooth'}); }
}
