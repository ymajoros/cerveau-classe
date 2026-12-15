import {Component, computed, signal} from '@angular/core';
import {t} from './i18n';

const digits = {
  0: ['111','101','101','101','101','111'],
  6: ['111','100','111','101','101','111'],
};
const motif = '101101111';

@Component({
  selector: 'class-further',
  template: `
    <section>
      <small>{{t('Étape 7 · Facultatif · 2 minutes ensemble')}}</small>
      <h2>{{t('Pour aller plus loin — Un 0 ou un 6 ?')}}</h2>
      <p>{{t('Si on déplace le 0, est-ce toujours un 0 pour le robot ?')}}</p>
      <div class="experiment">
        <div>
          <div class="board" role="img" [attr.aria-label]="t('Chiffre %1 décalé de %2 cases',digit(),offset())">
            @for(bit of pixels();track $index){<i [class.ink]="bit==='1'"></i>}
            @if(scanning()){
              <div class="window" [class.found]="match()" [style.left.%]="(position()%6)*12.5" [style.top.%]="row()*12.5"></div>
            }
          </div>
          <button (click)="move()" [disabled]="running()">{{offset()?'← '+t('Replacer'):t('Décaler de 2 cases')+' →'}}</button>
        </div>
        <div>
          <h3>1 · {{t('Des cases fixes')}}</h3>
          <p>{{t('Notre robot d’exemple donne un point par case allumée à la même place que dans le 0 de départ.')}}</p>
          <strong aria-live="polite">{{t('%1 / 14 points',score())}} · {{score()>=12?t('« Zéro »'):t('« Pas zéro »')}}</strong>
          <small>{{t('Il faut 12 points pour dire « Zéro ».')}}</small>
          <h3>2 · {{t('Une fenêtre mobile')}}</h3>
          <div class="pattern">
            <div class="mini" role="img" [attr.aria-label]="t('Motif en U')">
              @for(bit of pattern;track $index){<i [class.ink]="bit==='1'"></i>}
            </div>
            <span>{{t('Retrouvera-t-on ce petit U en bas du chiffre ?')}}</span>
          </div>
          <button class="primary" (click)="scan()" [disabled]="running()">{{t('Chercher le U')}}</button>
          <button (click)="compare()" [disabled]="running()">{{t('Essayer le %1',digit()===0?6:0)}}</button>
          <strong role="status">{{running()?t('Recherche…'):match()?'✓ '+t('U retrouvé !'):''}}</strong>
        </div>
      </div>
      @if(both()){
        <h3>{{t('Le U suffit-il pour reconnaître le chiffre ?')}}</h3>
        <p>{{t('Les deux chiffres ont un U. Regardez plus haut. Où se ferme la boucle du 6 ? Et celle du 0 ?')}}</p>
        <p>{{t('Dans un réseau de neurones convolutif, le même détecteur cherche un motif à plusieurs endroits. Les couches suivantes combinent les motifs pour distinguer les chiffres. Ici, nous avons choisi le U. Le réseau, lui, apprend ses motifs avec des exemples.')}}</p>
      }
      <button (click)="reset()">{{t('Recommencer')}}</button>
    </section>
  `,
  styles: [`
    .experiment,.pattern{display:flex;align-items:center;gap:1em;flex-wrap:wrap}
    .experiment>div:last-child{flex:1 1 16em}
    .board,.mini{display:grid;grid-template-columns:repeat(8,1fr);position:relative;width:min(73vw,17em);margin-bottom:.55em}
    .mini{grid-template-columns:repeat(3,1fr);width:4em}
    .pattern span{flex:1}.pattern{margin-bottom:.6em}
    i{aspect-ratio:1;background:#e6eeeb;border:1px solid white}
    .ink{background:#183f48}
    .window{position:absolute;width:37.5%;height:37.5%;box-sizing:border-box;border:4px solid #ec8b00;background:#ffbc3126}
    .found{border-color:#00864b;background:#24e79640}
    strong,small{display:block;color:#126557;margin:.4em 0}
    h3,p{margin:.5em 0}
  `]
})
export class Further {
  readonly t=t;
  pattern=motif;
  digit=signal<0|6>(0);
  offset=signal(0);
  position=signal(-1);
  running=signal(false);
  both=signal(false);
  private seen=new Set<number>();
  private timer?:ReturnType<typeof setInterval>;
  private grid(digit:0|6,offset:number){
    return Array.from({length:64},(_,i)=>digits[digit][Math.floor(i/8)-1]?.[i%8-1-offset]??'0');
  }
  private reference=this.grid(0,0);
  pixels=computed(()=>this.grid(this.digit(),this.offset()));
  score=computed(()=>this.pixels().filter((bit,i)=>bit==='1'&&this.reference[i]==='1').length);
  scanning=computed(()=>this.position()>=0);
  row=computed(()=>Math.floor(this.position()/6));
  match=computed(()=>this.scanning()&&[...motif].every((bit,i)=>
    this.pixels()[(this.row()+Math.floor(i/3))*8+this.position()%6+i%3]===bit));
  move(){this.offset.update(x=>2-x);this.position.set(-1);}
  compare(){this.digit.update(d=>d===0?6:0);this.scan();}
  scan(){
    clearInterval(this.timer);
    this.position.set(0);
    this.running.set(true);
    this.timer=setInterval(()=>{
      if(this.match()||this.position()===35){
        clearInterval(this.timer);
        this.running.set(false);
        if(this.match())this.seen.add(this.digit());
        this.both.set(this.seen.size===2);
      }else this.position.update(i=>i+1);
    },100);
  }
  reset(){
    clearInterval(this.timer);
    this.running.set(false);this.position.set(-1);this.offset.set(0);this.digit.set(0);
    this.seen.clear();this.both.set(false);
  }
  ngOnDestroy(){clearInterval(this.timer);}
}
