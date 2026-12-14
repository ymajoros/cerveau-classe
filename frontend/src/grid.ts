import {Component,computed,input,output} from '@angular/core';
@Component({selector:'pixel-grid',template:`<div class="grid" (pointerdown)="down($event)" (pointermove)="move($event)" (pointerup)="end($event)" (pointercancel)="end($event)" (lostpointercapture)="end($event)">@for(v of values();track $index){<div class="pixel" [class.on]="!weights() && v" [class.pixel-highlight]="highlight()[$index]" [class.pixel-muted]="hasHighlights()&&!highlight()[$index]" [class.weight-positive]="weights()&&v>0" [class.weight-negative]="weights()&&v<0">{{weights()?v:''}}</div>}</div>`})
export class PixelGrid {
 values=input.required<number[]>(); weights=input(false); highlight=input<readonly number[]>([]); hasHighlights=computed(()=>this.highlight().includes(1)); editable=input(true); mode=input(1); changed=output<number[]>();
 private pointer:number|null=null; private last:[number,number]|null=null;
 down(e:PointerEvent){if(!this.editable()||this.weights()||this.pointer!==null)return;this.pointer=e.pointerId;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);this.paint(e);}
 move(e:PointerEvent){if(this.pointer===e.pointerId)this.paint(e);}
 end(e:PointerEvent){if(this.pointer===e.pointerId){this.pointer=null;this.last=null;}}
 private paint(e:PointerEvent){const r=(e.currentTarget as HTMLElement).getBoundingClientRect();const clamp=(v:number)=>Math.max(0,Math.min(7.999,v));const x=clamp((e.clientX-r.left)*8/r.width),y=clamp((e.clientY-r.top)*8/r.height);const [a,b]=this.last??[x,y];const n=Math.max(1,Math.ceil(Math.hypot(x-a,y-b)*8));const p=[...this.values()];for(let j=0;j<=n;j++)p[Math.floor(b+(y-b)*j/n)*8+Math.floor(a+(x-a)*j/n)]=this.mode();this.last=[x,y];this.changed.emit(p);}
}
