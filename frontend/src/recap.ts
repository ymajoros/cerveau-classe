import {Component, ElementRef, viewChild} from '@angular/core';
import {Intro} from './intro';
import {t} from './i18n';

// Public summary of the workshop: the balance introduction, the student
// handout as a web page and the same handout as a PDF to download.
@Component({
  selector: 'class-recap',
  imports: [Intro],
  template: `
  <section>
    <h2>{{t('Récapitulatif de l’atelier')}}</h2>
    <p>{{t('Tout ce qu’il faut pour revoir l’atelier « Construisons un cerveau artificiel » : l’introduction avec la balance, la fiche à lire en ligne et la fiche à imprimer.')}}</p>
    <nav class="recap-links">
      <a href="#recap-intro">1 · {{t('L’introduction : la balance')}}</a>
      <a href="#recap-fiche">2 · {{t('La fiche')}}</a>
      <a href="/fiche/fiche-eleves.pdf" download="cerveau-artificiel-fiche.pdf">⬇ {{t('Télécharger la fiche (PDF)')}}</a>
      <a href="/?solo">{{t('Jouer en solo')}} →</a>
    </nav>
  </section>
  <h2 id="recap-intro" class="recap-title">1 · {{t('L’introduction : la balance')}}</h2>
  <class-intro/>
  <h2 id="recap-fiche" class="recap-title">2 · {{t('La fiche')}}</h2>
  <p class="recap-note">{{t('La fiche existe en français.')}} <a href="/fiche/fiche-eleves.html" target="_blank" rel="noopener">{{t('Ouvrir dans un nouvel onglet')}} ↗</a> · <a href="/fiche/fiche-eleves.pdf" download="cerveau-artificiel-fiche.pdf">⬇ {{t('Télécharger la fiche (PDF)')}}</a></p>
  <iframe #fiche class="recap-fiche" src="/fiche/fiche-eleves.html" [title]="t('La fiche')" (load)="fit()"></iframe>
  `,
  styles: [`
    .recap-links{display:flex;flex-wrap:wrap;gap:10px}
    .recap-links a{border:1px solid #a6b9b8;border-radius:12px;padding:10px 14px;background:white;text-decoration:none}
    .recap-title{margin:28px 0 0}
    .recap-note{margin:6px 0 10px}
    .recap-fiche{width:100%;border:1px solid #dedfd6;border-radius:12px;background:white;min-height:600px;display:block}
  `],
  host: {'(window:resize)': 'fit()'},
})
export class Recap {
  readonly t = t;
  private frame = viewChild.required<ElementRef<HTMLIFrameElement>>('fiche');
  // The handout is served by the same site: size the frame to its whole height.
  fit() {
    const frame = this.frame().nativeElement;
    const page = frame.contentDocument?.documentElement;
    if (page) frame.style.height = page.scrollHeight + 'px';
  }
}
