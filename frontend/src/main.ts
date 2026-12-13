import {Component, signal, provideZonelessChangeDetection} from '@angular/core';
import {bootstrapApplication} from '@angular/platform-browser';
import QRCode from 'qrcode';
import {Exercise,Session} from './exercise';
@Component({selector:'app-root',imports:[Exercise],template:`<header class="brand"><img src="/assets/cerf-veau.webp" alt="Un cerf et un veau" width="72" height="72"><div><h1>Construisons un cerveau artificiel</h1>10 équipes, une IA</div></header><main>
@if(!joined()){<section><h2>{{teacher?'Créer une classe':'Rejoindre une classe'}}</h2>
@if(!teacher){<label>Code de classe <input #c [value]="code" maxlength="12" autocomplete="off"></label><label>Pseudonyme <input #n maxlength="40" autocomplete="off"></label><label>Groupe <select #g>@for(i of groups;track i){<option>{{i}}</option>}</select></label><button class="primary" (click)="join(c.value,n.value,+g.value)">Commencer</button><p><a href="/?animateur">Espace animateur</a></p>}
@else{<button class="primary" (click)="create()">Créer une classe</button>}
<p role="alert">{{error()}}</p></section>}
@if(qr()){<section><h2>Code : {{code}}</h2><img [src]="qr()" width="220" alt="QR code pour rejoindre la classe"><p><a [href]="link">{{link}}</a></p></section>}
@if(session();as s){<class-exercise [session]="s" [teacher]="teacher"/>}</main>`})
class App {session=signal<Session|null>(null);teacher=new URLSearchParams(location.search).has('animateur')||location.hash==='#animateur';code=new URLSearchParams(location.search).get('classe')||'';groups=Array.from({length:10},(_,i)=>i);joined=signal(false);error=signal('');qr=signal('');link='';
async request(url:string,data:unknown){const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});if(!r.ok)throw Error('Classe introuvable ou données invalides.');return r.json();}
async create(){try{const s=await this.request('/api/classes',{});this.code=s.code;this.link=location.origin+'/?classe='+s.code;this.qr.set(await QRCode.toDataURL(this.link));this.joined.set(true);this.session.set({...s,group:0,name:'Animateur'});}catch(e){this.error.set(String(e));}}
async join(code:string,name:string,group:number){try{code=code.trim().toUpperCase();const s=await this.request('/api/classes/'+encodeURIComponent(code)+'/join',{name,group});this.joined.set(true);this.session.set({...s,code,name,group});}catch(e){this.error.set(String(e));}}}
bootstrapApplication(App,{providers:[provideZonelessChangeDetection()]});
