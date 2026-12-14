import {Component,computed,signal,input,OnInit,OnDestroy,afterNextRender,ElementRef,inject,Injector,viewChild} from '@angular/core';
import {PixelGrid} from './grid';
import {Bonus} from './bonus';
import {WeightTable} from './weight-table';
import {CorrectionChoices} from './correction-choices';
import {AnimalPortrait} from './animal-portrait';
import {animalFeatures, lessonAnimals} from './animals';
export interface Session {code:string;id:string;name:string;group:number;token?:string}
interface Sample {id?:string;group:number;digit:number;pixels:number[];author?:string;test:boolean}
interface Neuron {group:number;weights:number[];bias:number;count:number}
interface Progress {phase:number;done:Record<number,boolean>}
interface State {phase:number;groups:Record<number,Progress>;neurons:Record<number,Neuron>;samples:Sample[];participants:{name:string;group:number;phase:number;assignment:string}[]}
// Phase 3 starts with a model that mistakes feathers for a reason to answer Chat.
const trainingOrder = [0, 1, 3, 2];
const trainingStartingWeights = [0, 4, 0, 0, 0];
const zeros=(n:number)=>Array<number>(n).fill(0);
const sum=(w:number[],x:readonly number[],b=0)=>w.reduce((s,v,i)=>s+v*x[i],b);
const winner=(a:number[])=>a.indexOf(Math.max(...a));
@Component({selector:'class-exercise',imports:[PixelGrid,Bonus,AnimalPortrait,CorrectionChoices,WeightTable],templateUrl:'./exercise.html'})
export class Exercise implements OnInit,OnDestroy {
 session=input.required<Session>(); teacher=input(false);
 names=['Les yeux du robot','Un premier neurone','Apprendre de ses erreurs','Plusieurs neurones','Apprendre à lire','Le cerveau collectif'];
 objective=computed(()=>[
  'Quels indices vois-tu ?',
  'Est-ce un chat ?',
  'Est-ce un chat ?',
  'Quel animal est-ce ?',
  `Est-ce le chiffre ${this.group()} ?`,
  'Quel chiffre le robot reconnaît-il ?',
 ][this.phase()-1]);
 questions=['Quelles informations avons-nous gardées ou perdues ?','Comment les poids influencent-ils la décision ?','Pourquoi ne corrige-t-on que les entrées actives ?','Deux animaux différents peuvent-ils avoir les mêmes entrées ?','Pourquoi faut-il des exemples positifs et négatifs ?','Pourquoi le cerveau peut-il encore se tromper ?'];
 groups=Array.from({length:10},(_,i)=>i); features=animalFeatures;
 animals=lessonAnimals;
 state=signal<State>({phase:1,groups:{},neurons:{},samples:[],participants:[]}); phase=computed(()=>this.state().phase); group=computed(()=>this.session().group); idx=signal(0); animal=computed(()=>this.animals[this.idx()]); animalSelector=signal(false); checks=signal(zeros(this.features.length)); w=signal(zeros(this.features.length)); animalThreshold=signal(1); multi=signal(Array.from({length:4},()=>zeros(this.features.length))); multiBias=signal(zeros(4)); weightCorrection=signal<number|null>(null); thresholdCorrection=signal<number|null>(null); scores=computed(()=>this.multi().map((w,i)=>sum(w,this.animal().x,this.multiBias()[i]))); winning=computed(()=>winner(this.scores())); animalScore=computed(()=>sum(this.w(),this.animal().x)); isCat=computed(()=>this.animalScore()>=this.animalThreshold());
 bonusOpen=signal(false);
 readonly featureIndices=this.features.map((_,i)=>i);
 showAnimalResults=signal(false);
 animalTurnApplied=signal(false);
 verifiedAnimals=signal<readonly number[]>([]);
 animalRegressions=signal<string[]>([]);
 private readonly injector=inject(Injector);
 private readonly resultsHeading=viewChild<ElementRef<HTMLElement>>('animalTestHeading');
 adjustCorrectAnimal=signal(false);
 connectionNotice=signal('');
 progressNotice=signal('');
 private progressDirty=false;
 private reporting=false;
 activeCriteria=computed(()=>this.features.filter((_,index)=>this.animal().x[index]===1).join(', '));
 proposedWeights=computed(()=>this.w().map((weight,i)=>weight+(this.weightCorrection()??0)*this.animal().x[i]));
 previewThreshold=computed(()=>this.animalThreshold()+(this.thresholdCorrection()??0));
 trainingWeights=computed(()=>this.phase()===3?this.proposedWeights():this.w());
 trainingThreshold=computed(()=>this.phase()===3?this.previewThreshold():this.animalThreshold());
 trainingScore=computed(()=>sum(this.trainingWeights(),this.animal().x));
 trainingIsCat=computed(()=>this.trainingScore()>=this.trainingThreshold());
 thresholdUnlocked=computed(()=>this.verifiedAnimals().includes(1)&&this.animalChecks()[0].ok);
 trainingPrompt=computed(()=>{
  if(!this.verifiedAnimals().length&&this.idx()===0)return 'Repère les trois indices du chat. Ajoute un point à chacun.';
  if(this.idx()===1&&!this.verifiedAnimals().includes(1))return 'Le chien a des poils et des moustaches lui aussi. Que se passe-t-il si tu enlèves un point aux indices du chien ?';
  if(this.idx()===3)return 'Compare le total du lapin à celui du chat. Essaie un seuil qui demande les trois indices du chat.';
  if(this.idx()===0)return 'Les poids ont changé. Vérifie que le chat atteint encore le seuil.';
  return 'Vérifie que les plumes ne suffisent pas pour que le robot dise « Chat ».';
 });
 proposedScores=computed(()=>this.animals.map(animal=>sum(this.proposedWeights(),animal.x)));
 thresholdChoices=computed(()=>{
  const scores=this.proposedScores();
  const current=this.animalThreshold();
  const selected=current+(this.thresholdCorrection()??0);
  return [...new Set([current,selected,...Array.from({length:Math.max(current,...scores,2)+2},(_,i)=>i)])].sort((a,b)=>a-b);
 });
 exerciseHint=signal('');
 showHint(){
  const hints=[
   'Regarde ce qui couvre le corps. Le « Miaou ! » indique qui miaule et le « Ouaf ! » indique qui aboie.',
   'Cherche un indice qui distingue le chat. Seuls les critères marqués « Oui » donnent des points.',
   'Compare les nouveaux totaux. Le seuil doit laisser passer le chat, mais rester au-dessus des points des autres animaux.',
   'Nomme d’abord l’animal que tu vois. Tu peux ensuite comparer le nom que tu as choisi et celui annoncé par le robot.',
   'Ton robot surveille un seul chiffre. Il doit dire « oui » si c’est le chiffre de ton groupe et « non » pour les autres.',
   'Essaie de placer le même chiffre à un autre endroit de la grille. Compare ce que le cerveau répond.',
  ];
  this.exerciseHint.set(hints[this.phase()-1]);
 }
 animalChecks=computed(()=>this.animals.map(animal=>{
  const score=sum(this.w(),animal.x);
  const expected=animal.kind===0?'Chat':'Pas chat';
  const answer=score>=this.animalThreshold()?'Chat':'Pas chat';
  return {animal,answer,expected,score,ok:answer===expected};
 }));
 multiChecks=computed(()=>this.animals.map(animal=>{
  const kind=winner(this.multi().map((w,i)=>sum(w,animal.x,this.multiBias()[i])));
  return {animal,answer:this.animals[kind].name,expected:animal.name,score:null,ok:kind===animal.kind};
 }));
 testResults=computed(()=>{
  if(this.phase()===4)return this.multiChecks();
  const results=this.animalChecks();
  return this.phase()===3?results.filter(({animal})=>this.verifiedAnimals().includes(animal.kind)):results;
 });
 pixels=signal(zeros(64)); mode=signal(1); label=signal(0); current=signal<string|null>(null); history=computed(()=>this.state().samples.filter(s=>s.group===this.group()&&s.id)); at=computed(()=>this.history().findIndex(s=>s.id===this.current())); neuron=computed(()=>this.state().neurons[this.group()]); weights=computed(()=>this.neuron()?.weights??zeros(64)); bias=computed(()=>this.neuron()?.bias??0); digitThreshold=computed(()=>1-this.bias()); score=computed(()=>sum(this.weights(),this.pixels())); isDigit=computed(()=>this.score()>=this.digitThreshold()); bonusNeurons=computed(()=>Object.values(this.state().neurons)); ranking=computed(()=>Object.values(this.state().neurons).map(n=>({g:n.group,s:sum(n.weights,this.pixels(),n.bias)/Math.max(1,Math.hypot(...n.weights))})).sort((a,b)=>b.s-a.s));
 msg=signal(''); busy=signal(false); done=signal<Record<number,boolean>>({}); seen=0; eyesCount=0; private timer?:ReturnType<typeof setInterval>; private polling=false; private destroyed=false;
 async ngOnInit(){this.label.set(this.group());await this.poll();if(!this.destroyed)this.timer=setInterval(()=>void this.poll(),1500);}
 showBonus(open:boolean){
  this.bonusOpen.set(open);
  afterNextRender(()=>document.querySelector<HTMLElement>(open?'#bonus-heading':'#open-bonus')?.focus(),{injector:this.injector});
 }
 ngOnDestroy(){this.destroyed=true;clearInterval(this.timer);}
 private url(path:string){return `/api/classes/${encodeURIComponent(this.session().code)}/${path}`;}
 private async post(path:string,data:object){const s=this.session();const r=await fetch(this.url(path),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,participant:s.id,token:s.token,name:s.name})});if(!r.ok)throw Error(String(r.status));}
 async refresh(){const r=await fetch(this.url('state'),{headers:{Authorization:`Bearer ${this.session().token??this.session().id}`}});if(!r.ok)throw Error('Connexion perdue');const s:State=await r.json();if(this.destroyed)return;const old=this.phase();this.state.set(s);if(old!==s.phase){this.bonusOpen.set(false);this.exerciseHint.set('');this.idx.set(0);this.animalSelector.set(false);this.showAnimalResults.set(false);this.verifiedAnimals.set([]);this.animalRegressions.set([]);this.animalTurnApplied.set(false);this.adjustCorrectAnimal.set(false);this.resetCorrection();this.checks.set(zeros(this.features.length));this.msg.set('');this.fresh();if(s.phase===3){this.w.set([...trainingStartingWeights]);this.animalThreshold.set(2);this.seen=0;}if(!this.teacher())void this.report();}}
 async poll(){
  if(this.polling||this.busy())return;
  this.polling=true;
  try{
   await this.refresh();
   this.connectionNotice.set('');
   if(this.progressDirty)void this.flushProgress();
  }catch{
   this.connectionNotice.set(this.phase()===3&&!this.teacher()
    ?'Connexion à la classe interrompue. Le réglage affiché reste sur cet appareil.'
    :'Connexion à la classe interrompue. Nouvelle tentative automatique.');
  }finally{this.polling=false;}
 }
 report(){
  this.progressDirty=true;
  return this.flushProgress();
 }
 private async flushProgress(){
  if(this.reporting)return;
  this.reporting=true;
  try{
   while(this.progressDirty){
    this.progressDirty=false;
    await this.post('progress',{group:this.group(),phase:this.phase(),done:this.done(),seen:this.seen});
    this.progressNotice.set('');
   }
  }catch{
   this.progressDirty=true;
   this.progressNotice.set('Progression en attente de synchronisation.');
  }finally{this.reporting=false;}
 }
 async openPhase(phase:number){try{await this.post('phase',{phase});await this.refresh();}catch{this.msg.set('Changement de phase impossible.');}}
 async removeGroup(group:number){
  const assignment=this.participants(group)[0]?.assignment;
  if(!assignment||!confirm(`Supprimer le groupe ${group} ? Son numéro sera libéré et sa progression, ses dessins et son neurone seront effacés.`))return;
  try {
   await this.post('remove-group',{group,assignment});
   await this.refresh();
   this.msg.set(`Le groupe ${group} peut être réattribué.`);
  }catch{this.msg.set('Suppression du groupe impossible.');}
 }
 complete(){this.done.update(d=>({...d,[this.phase()]:true}));void this.report();this.msg.set('Mission terminée ! Attendez la mise en commun ou essayez le défi bonus.');}
 resetCorrection(){this.weightCorrection.set(null);this.thresholdCorrection.set(null);}
 selectAnimal(index:number){
  const nextIndex=(index+this.animals.length)%this.animals.length;
  if(this.phase()===3&&nextIndex===this.idx())return;
  this.animalTurnApplied.set(false);
  this.animalRegressions.set([]);
  this.adjustCorrectAnimal.set(false);
  this.resetCorrection();
  this.idx.set(nextIndex);
  this.checks.set(zeros(this.features.length));
  this.msg.set('');
 }
 next(){this.selectAnimal(this.idx()+1);}
 previous(){this.selectAnimal(this.idx()-1);}
 check(i:number,v:boolean){this.checks.update(a=>a.map((x,j)=>j===i?Number(v):x));}
 eyes(){if(this.checks().every((v,i)=>v===this.animal().x[i])){if(++this.eyesCount>=4)this.complete();else{this.next();this.msg.set('Bravo ! Animal suivant.');}}else{const differences=this.checks().filter((value,i)=>value!==this.animal().x[i]).length;this.msg.set(differences===1?'Il reste un critère à revoir. Essaie encore.':`Il reste ${differences} critères à revoir. Essaie encore.`);}}
 adjust(i:number,d:number){this.showAnimalResults.set(false);this.w.update(a=>a.map((v,j)=>v+(i===j?d:0)));}
 adjustThreshold(d:number){this.showAnimalResults.set(false);this.animalThreshold.update(threshold=>threshold+d);}
 testAnimals(){
  this.showAnimalResults.set(true);
  afterNextRender(()=>this.resultsHeading()?.nativeElement.scrollIntoView({block:'nearest'}),{injector:this.injector});
  if(!this.testResults().every(result=>result.ok)){
   this.msg.set('Teste les animaux un par un et corrige ceux que le robot confond.');
   return;
  }
  this.complete();
 }
 private correctionIsValid(expected:number){
  const weight=this.weightCorrection(), threshold=this.thresholdCorrection();
  if(weight===null||threshold===null){
   this.msg.set('Choisis une réponse pour les poids et une pour le seuil.');
   return false;
  }
  if(weight!==expected){
   this.msg.set(expected===0?'Le robot a déjà la bonne réponse. Garde les poids.':expected>0?'Le robot doit dire « oui » plus facilement. Ajoute des points aux indices présents.':'Le robot dit « oui » alors qu’il devrait dire « non ». Retire des points aux indices présents.');
   return false;
  }
  if(threshold!==-expected){
   this.msg.set(expected===0?'Les poids sont bons. Garde aussi le seuil.':expected>0?'Le choix des poids est bon. Baisse aussi le seuil pour aider le robot à dire « oui ».':'Le choix des poids est bon. Monte aussi le seuil pour rendre le « oui » plus difficile.');
   return false;
  }
  return true;
 }
 currentAnswerIsCorrect=computed(()=>this.isCat()===(this.animal().kind===0));
 confirmAnimal(dialog:HTMLDialogElement){
  if(this.animalTurnApplied()||!this.currentAnswerIsCorrect())return;
  this.finishAnimalTurn(dialog, 'Bonne réponse. Les poids et le seuil restent tels quels.');
 }
 learnAnimal(dialog:HTMLDialogElement){
  if(this.animalTurnApplied())return;
  const weight=this.weightCorrection(), adjustment=this.thresholdCorrection();
  if(weight===null&&adjustment===null){
   this.msg.set('Change les poids ou le seuil, puis observe le résultat.');
   return;
  }
  const animal=this.animal();
  const expectedCat=animal.kind===0;
  if((expectedCat&&(weight??0)<0)||(!expectedCat&&(weight??0)>0)){
   this.msg.set(expectedCat?'Cet animal est un chat. Garde ou augmente les poids de ses indices.'
    :'Cet animal n’est pas un chat. Garde ou baisse les poids de ses indices.');
   return;
  }
  const threshold=this.previewThreshold();
  const score=this.proposedScores()[animal.kind];
  if((score>=threshold)!==expectedCat){
   this.msg.set(expectedCat
    ?`Avec ${score} point(s), le chat doit atteindre le seuil de ${threshold}. Ajuste les poids ou le seuil.`
    :`Avec ${score} point(s), cet animal atteint le seuil de ${threshold}. Pour obtenir « Pas chat », son total doit rester en dessous.`);
   return;
  }
  const before=this.animalChecks();
  this.w.set(this.proposedWeights());
  this.animalThreshold.set(threshold);
  this.animalRegressions.set(this.animalChecks()
   .filter((result,i)=>before[i].ok&&!result.ok)
   .map(result=>result.animal.name));
  this.finishAnimalTurn(dialog, 'Correction appliquée. Le robot répond correctement pour cet animal.');
 }
 private finishAnimalTurn(dialog:HTMLDialogElement,message:string){
  this.animalTurnApplied.set(true);
  this.seen++;
  this.resetCorrection();
  const kind=this.animal().kind;
  this.verifiedAnimals.update(verified=>verified.includes(kind)?verified:[...verified,kind]);
  let feedback=message;
  if(this.verifiedAnimals().length===this.animals.length&&this.animalChecks().every(result=>result.ok)){
   const cat=this.animals[0], score=sum(this.w(),cat.x);
   const missing=this.features.find((_,i)=>cat.x[i]===1&&score-this.w()[i]>=this.animalThreshold());
   if(missing){
    feedback+=` Le robot dirait encore « Chat » sans l’indice « ${missing} ». Ajuste les réglages sur le chat.`;
   }else{
    this.complete();
    feedback+=' Mission terminée !';
   }
  }
  this.msg.set(feedback);
  void this.report();
  dialog.showModal();
 }
 continueAnimal(dialog:HTMLDialogElement){
  dialog.close();
  const results=this.animalChecks();
  const next=trainingOrder.find(kind=>kind!==this.idx()&&this.verifiedAnimals().includes(kind)&&!results[kind].ok)
   ??trainingOrder.find(kind=>!this.verifiedAnimals().includes(kind));
  if(next!==undefined)this.selectAnimal(next);
  else if(!this.done()[3])this.selectAnimal(0);
 }
 learnMulti(t:number){
  const a=this.animal(),p=this.winning();
  if(t!==a.kind){this.msg.set(`Tu as choisi « ${this.animals[t].name} ». Regarde le portrait et essaie encore.`);return;}
  if(p!==t){
   this.showAnimalResults.set(false);
   this.multi.update(m=>m.map((w,j)=>w.map((v,i)=>v+(j===t?1:j===p?-1:0)*a.x[i])));
   this.multiBias.update(b=>b.map((v,j)=>v+(j===t?1:j===p?-1:0)));
  }
  this.next();
  this.msg.set(p===t?`Exact, c’était bien « ${a.name} ». Le robot avait trouvé aussi.`:`Exact, c’était bien « ${a.name} ». Le robot a corrigé ses points.`);
 }
 fresh(){this.resetCorrection();this.current.set(null);this.pixels.set(zeros(64));this.label.set(this.group());}
 browse(d:number){const h=this.history(),i=Math.max(0,(this.at()<0?h.length:this.at())+d);if(i>=h.length||!h.length){this.fresh();return;}const e=h[i];this.current.set(e.id??null);this.pixels.set([...e.pixels]);this.label.set(e.digit);}
 async editExample(del:boolean){if(this.busy()||!this.current()||(del&&!confirm('Supprimer ce dessin ?')))return;this.busy.set(true);try{await this.post('edit-example',{id:this.current(),digit:this.label(),delete:del});await this.refresh();this.fresh();this.msg.set('Neurone recalculé.');}catch{this.msg.set('Modification non enregistrée.');}finally{this.busy.set(false);}}
 async learnDigit(){if(this.busy()||this.current())return;if(!this.pixels().some(Boolean)){this.msg.set('Dessine d’abord.');return;}const expected=Number(this.label()===this.group())-Number(this.isDigit());if(!this.correctionIsValid(expected))return;this.busy.set(true);try{await this.post('train',{digit:this.label(),pixels:this.pixels(),correction:expected});await this.refresh();this.seen++;this.fresh();this.msg.set('Exemple enregistré ! Dessine le suivant.');void this.report();}catch{await this.refresh().catch(()=>{});this.msg.set('Vérifie le nouveau score : enregistrement impossible ou neurone modifié.');}finally{this.busy.set(false);}}
 participants(g:number){return this.state().participants.filter(p=>p.group===g);}
}
