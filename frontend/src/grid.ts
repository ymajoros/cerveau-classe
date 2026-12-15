import {Component,input,output} from '@angular/core';
import {t} from './i18n';

// Fixed scale so a correction never changes the colour of an untouched cell.
const negative = ['#ffdeda','#ffb9ae','#ff9585','#ff7666','#d13d35','#b7232a','#9a1526','#7f1027','#600c22'];
const positive = ['#d3efff','#a3ddff','#6fcaff','#38b5f5','#0576bd','#005ea9','#064991','#0b3678','#102554'];
const shade = (v:number) => v===0 ? '#eff1f2' : (v<0?negative:positive)[Math.min(9,Math.abs(v))-1];

@Component({selector:'pixel-grid',template:`<div class="grid" (pointerdown)="down($event)" (pointermove)="move($event)" (pointerup)="end($event)" (pointercancel)="end($event)" (lostpointercapture)="end($event)">@for(v of values();track $index){<div class="pixel" [class.on]="!weights() && v" [class.pixel-highlight]="highlight()[$index]" [style.background-color]="weights()?shade(v):null" [class.dark-weight]="weights()&&(v>=5||v<=-5)">{{weights()?v:''}}</div>}</div>@if(weights()){
  <div class="heat-key" [attr.aria-label]="t('Rouge pour les poids négatifs, bleu pour les positifs. Plus la couleur est foncée, plus le poids est fort.')">
    <span>−9</span><span class="heat-scale">@for(v of scale;track v){<i [style.background-color]="shade(v)"></i>}</span><span>+9</span>
  </div>
}`})
export class PixelGrid {
 readonly t=t;
 values=input.required<number[]>(); weights=input(false); highlight=input<readonly number[]>([]); readonly shade=shade; readonly scale=Array.from({length:19},(_,i)=>i-9); editable=input(true); mode=input(1); changed=output<number[]>();
 private pointer:number|null=null; private last:[number,number]|null=null;
 down(e:PointerEvent){if(!this.editable()||this.weights()||this.pointer!==null)return;this.pointer=e.pointerId;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);this.paint(e);}
 move(e:PointerEvent){if(this.pointer===e.pointerId)this.paint(e);}
 end(e:PointerEvent){if(this.pointer===e.pointerId){this.pointer=null;this.last=null;}}
 private paint(e:PointerEvent){const r=(e.currentTarget as HTMLElement).getBoundingClientRect();const clamp=(v:number)=>Math.max(0,Math.min(7.999,v));const x=clamp((e.clientX-r.left)*8/r.width),y=clamp((e.clientY-r.top)*8/r.height);const [a,b]=this.last??[x,y];const n=Math.max(1,Math.ceil(Math.hypot(x-a,y-b)*8));const p=[...this.values()];for(let j=0;j<=n;j++)p[Math.floor(b+(y-b)*j/n)*8+Math.floor(a+(x-a)*j/n)]=this.mode();this.last=[x,y];this.changed.emit(p);}
}
