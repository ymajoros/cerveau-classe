import {Component, effect, signal, provideZonelessChangeDetection} from '@angular/core';
import {bootstrapApplication} from '@angular/platform-browser';
import QRCode from 'qrcode';
import {Exercise,Session,stepNames,liveReview} from './exercise';
import {Further} from './further';
import {Intro} from './intro';
import {Robot} from './robot';
import {Recap} from './recap';
import {lang, languages, setLang, t} from './i18n';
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

@Component({selector:'app-root',imports:[Exercise,Intro,Further,Robot,Recap],template:`<header class="brand"><img src="/assets/cerf-veau.webp" [alt]="t('Un cerf et un veau')" width="72" height="72"><div><h1>{{t('Construisons un cerveau artificiel')}}</h1>{{solo?t('Mode solo'):t('10 équipes, une IA')}}</div>
  <nav class="language-switch" [attr.aria-label]="t('Langue')">@for(language of languages;track language.code){<button type="button" [class.primary]="lang()===language.code" [attr.aria-pressed]="lang()===language.code" [attr.lang]="language.code" [title]="language.name" (click)="setLang(language.code)">{{language.label}}</button>}</nav></header><main>
@if(recap){<class-recap/>}@else if(robot){<class-robot [code]="robot"/>}@else if(further){<class-further/>}@else if(solo){
  <nav class="solo-nav" [attr.aria-label]="t('Étapes du mode solo')">
    <a href="/">{{t('Accueil')}}</a>
    <a href="/?recap">{{t('Récapitulatif')}}</a>
    @if(!soloStep()){<a href="/?intro" target="_blank" rel="noopener">{{t('Introduction générale')}} ↗</a>}
    <label>{{t('Étape')}}
      <select [value]="soloStep()" (change)="chooseStep(+$any($event.target).value)">
        <option value="0">{{t('Toutes les étapes')}}</option>
        @for(title of titles;track title){<option [value]="$index+1" [selected]="soloStep()===$index+1">{{$index+1}} · {{t(title)}}</option>}
      </select>
    </label>
  </nav>
  @if(!soloStep()){
    <section><h2>{{t('Jouer en solo')}}</h2><p>{{t('Choisis une étape. Tu peux en changer à tout moment. Tes essais restent dans cet onglet jusqu’à ce que tu actualises ou quittes la page.')}}</p>
    <div class="solo-choices">@for(title of titles;track title){
      <button (click)="chooseStep($index+1)">{{$index+1}} · {{t(title)}}</button>
    }</div><p><a href="/?exercice=7" target="_blank" rel="noopener">7 · {{t('Pour aller plus loin (facultatif)')}} ↗</a></p><p><a href="/?recap">📄 {{t('Récapitulatif de l’atelier')}}</a> · <a href="/fiche/fiche-eleves.pdf" download="cerveau-artificiel-fiche.pdf">⬇ {{t('Télécharger la fiche (PDF)')}}</a></p></section>
  }
  @for(step of visited();track step){
    <div [hidden]="soloStep()!==step">
      <class-exercise [session]="demoSession" [previewPhase]="step" [solo]="true" [active]="soloStep()===step"/>
    </div>
  }
}@else if(intro){<class-intro/>}@else if(previewPhase){
  <p>{{t('Mode démonstration')}} · <a href="/?animateur">{{t('Tableau de bord')}}</a></p>
  <class-exercise [session]="demoSession" [previewPhase]="previewPhase"/>
}@else{
@if(!joined()){<section><h2>{{teacher?t('Espace animateur'):pendingGroup()?t('Nom de l’équipe'):t('Rejoindre une classe')}}</h2>
@if(!teacher){
  @if(pendingGroup(); as team){
    <p>{{t('Groupe %1',team.group)}}</p>
    <form (submit)="$event.preventDefault(); confirmGroup(n.value)">
      <label>{{t('Nom du groupe')}} <input #n [value]="team.name" maxlength="40" required autocomplete="off"></label>
      <button class="primary" type="submit" [disabled]="busy()"><span class="button-icon" aria-hidden="true">→</span>{{t('Commencer l’atelier')}}</button>
    </form>
  } @else {
    <form (submit)="$event.preventDefault(); join(c.value)">
      <label>{{t('Code de classe')}} <input #c [value]="code" maxlength="6" inputmode="numeric" autocomplete="off"></label>
      <button class="primary" type="submit" [disabled]="busy()"><span class="button-icon" aria-hidden="true">→</span>{{t('Commencer')}}</button>
      <button type="button" (click)="openRobot(c.value)"><span class="button-icon" aria-hidden="true">🤖</span>{{t('Tester le robot')}}</button>
    </form>
    <p><small>{{t('Tester le robot : après l’atelier, dessine des chiffres pour le robot de ta classe. Rien n’est modifié.')}}</small></p>
    <p class="home-links"><a class="solo-link" href="/?solo">{{t('Jouer en solo')}} →</a>
      <a class="solo-link" href="/?animateur">{{t('Espace animateur')}} →</a>
      <a class="solo-link" href="/?recap">📄 {{t('Récapitulatif')}}</a></p>
    <p><small>{{t('Espace animateur : créer une classe ou reprendre la sienne, puis projeter le QR code que les élèves scannent.')}}</small></p>
    @if(!code){<p><a href="/?intro">{{t('Introduction à projeter')}}</a></p>}
  }
}
@else{
  @if(saved();as previous){
    <form (submit)="$event.preventDefault(); resume(previous, pass.value)">
      <h3>{{t('Reprendre la classe %1',previous.code)}}</h3>
      @if(setup()){<p>{{t('Cette classe a été créée avant les mots de passe. Choisis maintenant son mot de passe animateur.')}}</p>}
      <label>{{setup()?t('Choisir un mot de passe (8 caractères minimum)'):t('Mot de passe animateur')}}
        <input #pass type="password" minlength="8" maxlength="128" required [attr.autocomplete]="setup()?'new-password':'current-password'">
      </label>
      <button class="primary" [disabled]="busy()">{{setup()?t('Enregistrer et ouvrir'):t('Ouvrir le tableau de bord')}}</button>
    </form>
  }
  <form (submit)="$event.preventDefault(); create(newPass.value)">
    <h3>{{t('Créer une classe')}}</h3>
    <label>{{t('Choisir un mot de passe animateur (8 caractères minimum)')}}
      <input #newPass type="password" required minlength="8" maxlength="128" autocomplete="new-password">
    </label>
    <p>{{t('Garde ce mot de passe pour reprendre la classe. Les élèves utilisent uniquement le code à six chiffres.')}}</p>
    <button [class.primary]="!saved()" [disabled]="busy()">{{t('Créer une classe')}}</button>
  </form>
  <p><a href="/?intro">{{t('Introduction à projeter')}}</a> · <a href="/">{{t('Accueil')}}</a></p>
}
<p role="alert">{{error()}}</p></section>}
@if(qr()&&!liveReview()){<section><button class="lock-class" (click)="lock()">{{t('Verrouiller')}}</button><p><a href="/?intro" target="_blank" rel="noopener">{{t('Introduction à projeter')}}</a></p><h2>{{t('Code : %1',code)}}</h2><img [src]="qr()" width="220" [alt]="t('QR code pour rejoindre la classe')"><p><a [href]="link">{{link}}</a></p>
  <button (click)="copyRecovery()"><span class="button-icon" aria-hidden="true">⧉</span>{{t('Copier le lien privé de reprise')}}</button>
  <p>{{t('Pour reprendre la classe sur un autre appareil, utilise ce lien privé et ton mot de passe. Partage le QR code avec les élèves.')}}</p>
  <p>{{t('À partager avec les élèves après l’atelier, pour tester le robot de la classe (lecture seule) :')}} <a [href]="robotLink()" target="_blank" rel="noopener">{{robotLink()}}</a></p>
  @if(showRecovery()){<label>{{t('Lien privé de reprise')}} <input readonly [value]="recoveryLink()" (focus)="$any($event.target).select()"></label>}
  <p role="status">{{copyStatus()}}</p>
</section>}
@if(session();as s){<class-exercise [session]="s" [teacher]="teacher"/>}}</main>`})
class App {
  readonly t=t;
  readonly lang=lang;
  readonly languages=languages;
  readonly setLang=setLang;
  readonly further = new URLSearchParams(location.search).get("exercice")==="7";
  readonly solo = new URLSearchParams(location.search).has('solo');
  readonly robot = new URLSearchParams(location.search).get('robot') ?? '';
  readonly recap = new URLSearchParams(location.search).has('recap');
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
  readonly demoSession:Session = {code:'',id:'',get name(){return t('Démonstration');},group:0};
  readonly intro = new URLSearchParams(location.search).has('intro');
  readonly teacher = new URLSearchParams(location.search).has('animateur') || location.hash === '#animateur';
  readonly joined = signal(false);
  readonly pendingGroup = signal<Session | null>(null);
  readonly error = signal('');
  readonly qr = signal('');
  readonly liveReview = liveReview;
  // The class review takes the whole page width.
  private readonly fullWidth = effect(() => document.body.classList.toggle('live-review', liveReview()));
  readonly saved = signal<TeacherAccess | null>(null);
  readonly busy = signal(false);
  readonly copyStatus = signal('');
  readonly showRecovery = signal(false);
  code = new URLSearchParams(location.search).get('classe') || '';
  link = '';
  private readonly participantIds = new Map<string, string>();

  constructor() {
    if (this.recap || this.robot || this.further || this.solo || this.intro || this.previewPhase) return;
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
      else this.error.set(t('Le lien de reprise est incomplet.'));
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
    if (response.status === 409) throw Error(t(conflict));
    if (!response.ok) throw Error(t('Classe introuvable ou données invalides.'));
    return response.json();
  }

  private async openTeacher(access: TeacherAccess, sessionToken:string) {
    const link = new URL('/', location.origin);
    link.searchParams.set('classe', access.code);
    link.searchParams.set('lang', lang());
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
      if(response.status===429){this.error.set(t('Trop de tentatives. Réessaie dans une minute.'));return;}
      if(!response.ok){this.error.set(t('Mot de passe ou lien de reprise incorrect.'));return;}
      await this.openTeacher(access,(await response.json()).session);
    } catch {
      this.error.set(t('Reprise impossible. Vérifie la connexion et réessaie.'));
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
    }catch{this.error.set(t('Écran verrouillé. La fermeture de la session sur le serveur n’a pas pu être confirmée.'));}
  }

  robotLink() { return new URL('/?robot=' + this.code, location.origin).href; }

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
      this.copyStatus.set(t('Lien privé copié.'));
    } catch {
      this.showRecovery.set(true);
      this.copyStatus.set(t('Sélectionne le lien pour le copier.'));
    }
  }

  async create(password:string) {
    this.busy.set(true);
    this.error.set('');
    try {
      const {code,token,session} = await this.request('/api/classes', {password});
      await this.openTeacher({code,token},session);
    } catch {
      this.error.set(t('Création de la classe impossible.'));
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

  openRobot(value: string) {
    const code = value.trim();
    if (!/^\d{6}$/.test(code)) { this.error.set(t('Entre le code de ta classe (6 chiffres).')); return; }
    location.href = '/?robot=' + code;
  }

  async join(value: string) {
    if (this.busy()) return;
    this.error.set('');
    const code = value.trim();
    if (!/^\d{6}$/.test(code)) {
      this.error.set(t('Saisis le code à six chiffres de la classe.'));
      return;
    }
    this.busy.set(true);
    try {
      const session = await this.request(`/api/classes/${code}/join`, {
        participant: this.participantId(code),
        lang: lang(),
      });
      const team = {...session, code};
      this.rememberGroup(team);
      if (session.confirmed) this.openGroup(team);
      else this.pendingGroup.set(team);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : t('Impossible de rejoindre la classe.'));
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
      this.error.set(t('Saisis un nom de groupe.'));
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
      this.error.set(error instanceof Error ? error.message : t('Impossible d’enregistrer le nom.'));
    } finally {
      this.busy.set(false);
    }
  }
}
bootstrapApplication(App,{providers:[provideZonelessChangeDetection()]});
