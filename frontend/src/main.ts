import {Component, signal, provideZonelessChangeDetection} from '@angular/core';
import {bootstrapApplication} from '@angular/platform-browser';
import QRCode from 'qrcode';
import {Exercise,Session} from './exercise';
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

@Component({selector:'app-root',imports:[Exercise],template:`<header class="brand"><img src="/assets/cerf-veau.webp" alt="Un cerf et un veau" width="72" height="72"><div><h1>Construisons un cerveau artificiel</h1>10 équipes, une IA</div></header><main>
@if(!joined()){<section><h2>{{teacher?'Créer une classe':'Rejoindre une classe'}}</h2>
@if(!teacher){
  <form (submit)="$event.preventDefault(); join(c.value)">
    <label>Code de classe <input #c [value]="code" maxlength="6" inputmode="numeric" autocomplete="off"></label>
    <button class="primary" type="submit" [disabled]="busy()">Commencer</button>
  </form>
  <p><a href="/?animateur">Espace animateur</a></p>
}
@else{
  @if(saved();as previous){<button class="primary" [disabled]="busy()" (click)="resume(previous)">Reprendre la classe {{previous.code}}</button>}
  <button [class.primary]="!saved()" [disabled]="busy()" (click)="create()">Créer une classe</button>
}
<p role="alert">{{error()}}</p></section>}
@if(qr()){<section><h2>Code : {{code}}</h2><img [src]="qr()" width="220" alt="QR code pour rejoindre la classe"><p><a [href]="link">{{link}}</a></p>
  <button (click)="copyRecovery()">Copier le lien privé de reprise</button>
  <p>Garde ce lien pour rouvrir le tableau de bord sur un autre appareil. Partage le QR code avec les élèves.</p>
  @if(showRecovery()){<label>Lien privé de reprise <input readonly [value]="recoveryLink()" (focus)="$any($event.target).select()"></label>}
  <p role="status">{{copyStatus()}}</p>
</section>}
@if(session();as s){<class-exercise [session]="s" [teacher]="teacher"/>}</main>`})
class App {
  readonly session = signal<Session | null>(null);
  readonly teacher = new URLSearchParams(location.search).has('animateur') || location.hash === '#animateur';
  readonly joined = signal(false);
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
    const fragment = new URLSearchParams(location.hash.slice(1));
    if (fragment.has('reprise')) {
      const access = parseAccess(fragment.get('reprise'), fragment.get('cle'));
      history.replaceState(history.state, '', location.pathname + location.search);
      if (access) {
        this.saved.set(access);
        void this.resume(access);
      }
      else this.error.set('Le lien de reprise est incomplet.');
    }
  }

  private async request(url: string, data: unknown) {
    const response = await fetch(url, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(data),
    });
    if (response.status === 409) throw Error('Les dix groupes de cette classe sont déjà attribués.');
    if (!response.ok) throw Error('Classe introuvable ou données invalides.');
    return response.json();
  }

  private async openTeacher(access: TeacherAccess) {
    const link = new URL('/', location.origin);
    link.searchParams.set('classe', access.code);
    const qr = await QRCode.toDataURL(link.href);
    this.code = access.code;
    this.link = link.href;
    this.qr.set(qr);
    this.session.set({...access, id: 'teacher', group: 0, name: 'Animateur'});
    this.joined.set(true);
    this.saved.set(access);
    try {
      localStorage.setItem(storageKey, JSON.stringify(access));
    } catch {
      // The copy button is available when storage is disabled.
    }
  }

  async resume(access: TeacherAccess) {
    this.busy.set(true);
    this.error.set('');
    try {
      const response = await fetch(`/api/classes/${access.code}/dashboard`, {
        headers: {Authorization: `Bearer ${access.token}`},
      });
      if (response.status === 404 || response.status === 403) {
        this.error.set('Cette classe est introuvable ou le lien de reprise est invalide.');
        return;
      }
      if (!response.ok) throw Error();
      await this.openTeacher(access);
    } catch {
      this.error.set('Reprise impossible. Vérifie la connexion et réessaie.');
    } finally {
      this.busy.set(false);
    }
  }

  recoveryLink() {
    const session = this.session();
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

  async create() {
    this.busy.set(true);
    this.error.set('');
    try {
      const access = await this.request('/api/classes', {});
      await this.openTeacher(access);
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
      this.session.set({...session, code});
      this.joined.set(true);
      try {
        localStorage.setItem(studentStorageKey, JSON.stringify({code, group: session.group}));
      } catch {
        // Joining has already succeeded.
      }
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Impossible de rejoindre la classe.');
    } finally {
      this.busy.set(false);
    }
  }
}
bootstrapApplication(App,{providers:[provideZonelessChangeDetection()]});
