import {Component, signal, provideZonelessChangeDetection} from '@angular/core';
import {bootstrapApplication} from '@angular/platform-browser';
import QRCode from 'qrcode';
import {Exercise,Session,stepNames} from './exercise';
import {Further} from './further';
import {Intro} from './intro';
interface TeacherAccess {
  code: string;
  token: string;
}

const storageKey = 'cerveau.teacher';
const studentStorageKey = 'cerveau.student';
function parseAccess(code: unknown, token: unknown): TeacherAccess | null {
  return typeof code === 'string' && /^\d{6}$/.test(code)
    && typeof token === 'string' && /^[a-f0-9-]{36}$/.test(token)
    ? {code, token}
    : null;
}

@Component({selector:'app-root',imports:[Exercise,Intro,Further],template:`<header class="brand"><img src="/assets/cerf-veau.webp" alt="Un cerf et un veau" width="72" height="72"><div><h1>Construisons un cerveau artificiel</h1>{{solo?"Mode solo":"10 équipes, une IA"}}</div></header><main>
@if(further){<class-further/>}@else if(solo){
  <nav class="solo-nav" aria-label="Étapes du mode solo">
    <a href="/">Accueil</a>
    @if(!soloStep()){<a href="/?intro" target="_blank" rel="noopener">Introduction générale ↗</a>}
    <label>Étape
      <select [value]="soloStep()" (change)="chooseStep(+$any($event.target).value)">
        <option value="0">Toutes les étapes</option>
        @for(title of titles;track title){<option [value]="$index+1">{{$index+1}} · {{title}}</option>}
      </select>
    </label>
  </nav>
  @if(!soloStep()){
    <section><h2>Jouer en solo</h2><p>Choisis une étape. Tu peux en changer à tout moment. Tes essais restent dans cet onglet jusqu’à ce que tu actualises ou quittes la page.</p>
    <div class="solo-choices">@for(title of titles;track title){
      <button (click)="chooseStep($index+1)">{{$index+1}} · {{title}}</button>
    }</div><p><a href="/?exercice=7" target="_blank" rel="noopener">7 · Pour aller plus loin (facultatif) ↗</a></p></section>
  }
  @for(step of visited();track step){
    <div [hidden]="soloStep()!==step">
      <class-exercise [session]="demoSession" [previewPhase]="step" [solo]="true" [active]="soloStep()===step"/>
    </div>
  }
}@else if(intro){<class-intro/>}@else if(previewPhase){
  <p>Mode démonstration · <a href="/?animateur">Tableau de bord</a></p>
  <class-exercise [session]="demoSession" [previewPhase]="previewPhase"/>
}@else{
@if(!joined()){<section><h2>{{teacher?'Espace animateur':pendingGroup()?'Nom de l’équipe':'Rejoindre une classe'}}</h2>
@if(!teacher){
  @if(pendingGroup(); as team){
    <p>Groupe {{team.group}}</p>
    <form (submit)="$event.preventDefault(); confirmGroup(n.value)">
      <label>Nom du groupe <input #n [value]="team.name" maxlength="40" required autocomplete="off"></label>
      <button class="primary" type="submit" [disabled]="busy()"><span class="button-icon" aria-hidden="true">→</span>Commencer l’atelier</button>
    </form>
  } @else {
    <form (submit)="$event.preventDefault(); join(c.value)">
      <label>Code de classe <input #c [value]="code" maxlength="6" inputmode="numeric" autocomplete="off"></label>
      <button class="primary" type="submit" [disabled]="busy()"><span class="button-icon" aria-hidden="true">→</span>Commencer</button>
    </form>
    <p><a class="solo-link" href="/?solo">Jouer en solo →</a></p>
    <p><a href="/?animateur">Espace animateur</a></p>
    @if(!code){<p><a href="/?intro">Introduction à projeter</a></p>}
  }
}
@else{
  @if(saved();as previous){
    <form (submit)="$event.preventDefault(); resume(previous, pass.value)">
      <h3>Reprendre la classe {{previous.code}}</h3>
      @if(setup()){<p>Cette classe a été créée avant les mots de passe. Choisis maintenant son mot de passe animateur.</p>}
      <label>{{setup()?'Choisir un mot de passe (8 caractères minimum)':'Mot de passe animateur'}}
        <input #pass type="password" minlength="8" maxlength="128" required [attr.autocomplete]="setup()?'new-password':'current-password'">
      </label>
      <button class="primary" [disabled]="busy()">{{setup()?'Enregistrer et ouvrir':'Ouvrir le tableau de bord'}}</button>
    </form>
  }
  <form (submit)="$event.preventDefault(); create(newPass.value)">
    <h3>Créer une classe</h3>
    <label>Choisir un mot de passe animateur (8 caractères minimum)
      <input #newPass type="password" required minlength="8" maxlength="128" autocomplete="new-password">
    </label>
    <p>Garde ce mot de passe pour reprendre la classe. Les élèves utilisent uniquement le code à six chiffres.</p>
    <button [class.primary]="!saved()" [disabled]="busy()">Créer une classe</button>
  </form>
  <p><a href="/?intro">Introduction à projeter</a> · <a href="/">Accueil</a></p>
}
<p role="alert">{{error()}}</p></section>}
@if(qr()){<section><button class="lock-class" (click)="lock()">Verrouiller</button><p><a href="/?intro" target="_blank" rel="noopener">Introduction à projeter</a></p><h2>Code : {{code}}</h2><img [src]="qr()" width="220" alt="QR code pour rejoindre la classe"><p><a [href]="link">{{link}}</a></p>
  <button (click)="copyRecovery()"><span class="button-icon" aria-hidden="true">⧉</span>Copier le lien privé de reprise</button>
  <p>Pour reprendre la classe sur un autre appareil, utilise ce lien privé et ton mot de passe. Partage le QR code avec les élèves.</p>
  @if(showRecovery()){<label>Lien privé de reprise <input readonly [value]="recoveryLink()" (focus)="$any($event.target).select()"></label>}
  <p role="status">{{copyStatus()}}</p>
</section>}
@if(session();as s){<class-exercise [session]="s" [teacher]="teacher"/>}}</main>`})
class App {
  readonly further = new URLSearchParams(location.search).get("exercice")==="7";
  readonly solo = new URLSearchParams(location.search).has('solo');
  readonly titles=stepNames;
  readonly soloStep=signal(0);
  readonly visited=signal<number[]>([]);
  readonly setup=signal(false);
  chooseStep(step:number){
    if(step&&!this.visited().includes(step))this.visited.update(items=>[...items,step]);
    this.soloStep.set(step);
    window.scrollTo(0,0);
  }
  readonly session = signal<Session | null>(null);
  readonly previewPhase = [1,2,3,4,5,6].find(phase=>String(phase)===new URLSearchParams(location.search).get('exercice'))??0;
  readonly demoSession:Session = {code:'',id:'',name:'Démonstration',group:0};
  readonly intro = new URLSearchParams(location.search).has('intro');
  readonly teacher = new URLSearchParams(location.search).has('animateur') || location.hash === '#animateur';
  readonly joined = signal(false);
  readonly pendingGroup = signal<Session | null>(null);
  readonly error = signal('');
  readonly qr = signal('');
  readonly saved = signal<TeacherAccess | null>(null);
  readonly busy = signal(false);
  readonly copyStatus = signal('');
  readonly showRecovery = signal(false);
  code = new URLSearchParams(location.search).get('classe') || '';
  link = '';
  private readonly participantIds = new Map<string, string>();

  constructor() {
    if (this.further || this.solo || this.intro || this.previewPhase) return;
    if (!this.teacher) {
      this.restoreStudentSelection();
      return;
    }
    try {
      const previous = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
      this.saved.set(parseAccess(previous?.code, previous?.token));
    } catch {
      // A private recovery link works even if browser storage is unavailable.
    }
    window.addEventListener('pageshow', event=>{if(event.persisted && this.joined())location.reload();});
    const fragment = new URLSearchParams(location.hash.slice(1));
    if (fragment.has('reprise')) {
      const access = parseAccess(fragment.get('reprise'), fragment.get('cle'));
      history.replaceState(history.state, '', location.pathname + location.search);
      if (access) {
        this.saved.set(access);

      }
      else this.error.set('Le lien de reprise est incomplet.');
    }
    const saved=this.saved();
    if(saved)void this.request('/api/classes/'+saved.code+'/dashboard',{token:saved.token,check_setup:true})
      .then(result=>{if(!this.joined()&&saved===this.saved())this.setup.set(result.setup);})
      .catch(()=>{});
  }

  private async request(url: string, data: unknown, conflict = 'Les dix groupes de cette classe sont déjà attribués.') {
    const response = await fetch(url, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(data),
    });
    if (response.status === 409) throw Error(conflict);
    if (!response.ok) throw Error('Classe introuvable ou données invalides.');
    return response.json();
  }

  private async openTeacher(access: TeacherAccess, sessionToken:string) {
    const link = new URL('/', location.origin);
    link.searchParams.set('classe', access.code);
    const qr = await QRCode.toDataURL(link.href);
    this.code = access.code;
    this.link = link.href;
    this.qr.set(qr);
    this.session.set({code:access.code,token:sessionToken, id: 'teacher', group: 0, name: 'Animateur'});
    this.joined.set(true);
    this.saved.set(access);
    try {
      localStorage.setItem(storageKey, JSON.stringify(access));
    } catch {
      // The copy button is available when storage is disabled.
    }
  }

  async resume(access: TeacherAccess,password:string) {
    this.busy.set(true);
    this.error.set('');
    try {
      const response = await fetch(`/api/classes/${access.code}/dashboard`, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({token:access.token,password,setup:this.setup()})
      });
      if(response.status===428){this.setup.set(true);return;}
      if(response.status===429){this.error.set('Trop de tentatives. Réessaie dans une minute.');return;}
      if(!response.ok){this.error.set('Mot de passe ou lien de reprise incorrect.');return;}
      await this.openTeacher(access,(await response.json()).session);
    } catch {
      this.error.set('Reprise impossible. Vérifie la connexion et réessaie.');
    } finally { this.busy.set(false); }
  }

  async lock(){
    const session=this.session();
    if(!session)return;
    this.session.set(null);
    this.joined.set(false);
    this.qr.set('');
    this.showRecovery.set(false);
    this.copyStatus.set('');
    this.setup.set(false);
    try{
      await fetch(`/api/classes/${session.code}/lock`,{method:'POST',headers:{Authorization:'Bearer '+session.token},keepalive:true});
    }catch{this.error.set('Écran verrouillé. La fermeture de la session sur le serveur n’a pas pu être confirmée.');}
  }

  recoveryLink() {
    const session = this.saved();
    if (!session?.token || !this.teacher) return '';
    const url = new URL('/?animateur', location.origin);
    url.hash = new URLSearchParams({reprise: session.code, cle: session.token}).toString();
    return url.href;
  }

  async copyRecovery() {
    try {
      await navigator.clipboard.writeText(this.recoveryLink());
      this.copyStatus.set('Lien privé copié.');
    } catch {
      this.showRecovery.set(true);
      this.copyStatus.set('Sélectionne le lien pour le copier.');
    }
  }

  async create(password:string) {
    this.busy.set(true);
    this.error.set('');
    try {
      const {code,token,session} = await this.request('/api/classes', {password});
      await this.openTeacher({code,token},session);
    } catch {
      this.error.set('Création de la classe impossible.');
    } finally {
      this.busy.set(false);
    }
  }

  private restoreStudentSelection() {
    try {
      const previous = JSON.parse(localStorage.getItem(studentStorageKey) ?? 'null');
      if (typeof previous?.code !== 'string' || !/^\d{6}$/.test(previous.code)) return;
      this.code ||= previous.code;
    } catch {
      // The form remains available when browser storage is disabled.
    }
  }

  private participantId(code: string) {
    const key = `${studentStorageKey}.${code}`;
    const current = this.participantIds.get(code);
    if (current) return current;

    let participant: string = crypto.randomUUID();
    try {
      participant = localStorage.getItem(key) || participant;
      localStorage.setItem(key, participant);
    } catch {
      // Preserve the same request ID for retries in this tab.
    }
    this.participantIds.set(code, participant);
    return participant;
  }

  async join(value: string) {
    if (this.busy()) return;
    this.error.set('');
    const code = value.trim();
    if (!/^\d{6}$/.test(code)) {
      this.error.set('Saisis le code à six chiffres de la classe.');
      return;
    }
    this.busy.set(true);
    try {
      const session = await this.request(`/api/classes/${code}/join`, {
        participant: this.participantId(code),
      });
      const team = {...session, code};
      this.rememberGroup(team);
      if (session.confirmed) this.openGroup(team);
      else this.pendingGroup.set(team);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Impossible de rejoindre la classe.');
    } finally {
      this.busy.set(false);
    }
  }

  private rememberGroup(team: Session) {
    try {
      localStorage.setItem(studentStorageKey, JSON.stringify({code: team.code, group: team.group}));
    } catch {
      // The form still works without browser storage.
    }
  }

  private openGroup(team: Session) {
    this.session.set(team);
    this.joined.set(true);
    this.pendingGroup.set(null);
  }

  async confirmGroup(value: string) {
    const team = this.pendingGroup();
    if (!team || this.busy()) return;
    this.error.set('');
    const name = value.trim();
    if (!name) {
      this.error.set('Saisis un nom de groupe.');
      return;
    }
    this.busy.set(true);
    try {
      const updated = await this.request(`/api/classes/${team.code}/rename-group`, {
        participant: team.id,
        name,
      }, 'Ce nom est déjà utilisé par une autre équipe. Choisis-en un autre.');
      this.openGroup({...team, name: updated.name});
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Impossible d’enregistrer le nom.');
    } finally {
      this.busy.set(false);
    }
  }
}
bootstrapApplication(App,{providers:[provideZonelessChangeDetection()]});
