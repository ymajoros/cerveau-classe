import {Component,computed,signal,input,OnInit,OnDestroy,afterNextRender,ElementRef,inject,Injector,viewChild} from '@angular/core';
import {PixelGrid} from './grid';
import {Bonus} from './bonus';
import {WeightTable} from './weight-table';
import {CorrectionChoices} from './correction-choices';
import {AnimalPortrait} from './animal-portrait';
import {AnimalToolbar} from './animal-toolbar';
import {RobotSpeech} from './robot-speech';
import {animalFeatures, lessonAnimals} from './animals';
export interface Session {code:string;id:string;name:string;group:number;token?:string}
interface Sample {id?:string;group:number;digit:number;pixels:number[];author?:string;test:boolean}
interface Neuron {group:number;weights:number[];bias:number;count:number}
interface Progress {phase:number;done:Record<number,boolean>}
interface State {phase:number;groups:Record<number,Progress>;neurons:Record<number,Neuron>;samples:Sample[];participants:{name:string;group:number;phase:number;assignment:string}[]}
// The first correction makes shared features strong enough to mistake the dog for a cat.
const trainingOrder = [0, 1, 3, 2];
const trainingStartingWeights = [1, 0, -1, -1, 1];
const zeros=(n:number)=>Array<number>(n).fill(0);
const sum=(w:readonly number[],x:readonly number[],b=0)=>w.reduce((s,v,i)=>s+v*x[i],b);
const winner=(a:number[])=>a.indexOf(Math.max(...a));
@Component({selector:'class-exercise',imports:[PixelGrid,Bonus,AnimalPortrait,AnimalToolbar,RobotSpeech,CorrectionChoices,WeightTable],templateUrl:'./exercise.html'})
export class Exercise implements OnInit,OnDestroy {
 session=input.required<Session>(); teacher=input(false); previewPhase=input(0);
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
 state=signal<State>({phase:1,groups:{},neurons:{},samples:[],participants:[]}); phase=computed(()=>this.state().phase); group=computed(()=>this.session().group); idx=signal(0); animal=computed(()=>this.animals[this.idx()]); checks=signal(zeros(this.features.length)); w=signal(zeros(this.features.length)); animalThreshold=signal(1); multi=signal(Array.from({length:4},()=>zeros(this.features.length))); multiBias=signal(zeros(4)); weightCorrection=signal<number|null>(null); thresholdCorrection=signal<number|null>(null); scores=computed(()=>this.multi().map((w,i)=>sum(w,this.animal().x,this.multiBias()[i]))); winning=computed(()=>winner(this.scores())); animalScore=computed(()=>sum(this.w(),this.animal().x)); isCat=computed(()=>this.animalScore()>=this.animalThreshold());
 bonusOpen=signal(false);
 readonly featureIndices=this.features.map((_,i)=>i);
 showAnimalResults=signal(false);
 animalSummaryOpen=signal(false);
 animalTurnApplied=signal(false);
 verifiedAnimals=signal<readonly number[]>([]);
 animalRegressions=signal<{name:string;before:number;after:number}[]>([]);
 animalWeightChange=signal(0);
 previousAnimalScores=signal<readonly number[]>([]);
 trainingToast=signal('');
 private toastTimer?:ReturnType<typeof setTimeout>;
 private readonly injector=inject(Injector);
 private readonly resultsHeading=viewChild<ElementRef<HTMLElement>>('animalTestHeading');
 connectionNotice=signal('');
 progressNotice=signal('');
 private progressDirty=false;
 private reporting=false;
 trainingPrompt=computed(()=>{
  if(!this.verifiedAnimals().length&&this.idx()===0)return 'Observe les trois indices du chat. Comment aider le robot à dire « Chat » ?';
  if(this.idx()===1)return 'Le chien a des poils et des moustaches lui aussi. Choisis comment ajuster ses poids, puis regarde ce qui arrive au chat.';
  return 'Compare la réponse du robot à la réponse attendue. Que faut-il faire des poids ?';
 });
 exerciseHint=signal('');
 showHint(){
  const hints=[
   'Regarde ce qui couvre le corps. Le « Miaou ! » indique qui miaule et le « Ouaf ! » indique qui aboie.',
   'Cherche un indice qui distingue le chat. Seuls les critères marqués « Oui » donnent des points.',
   'Si le robot se trompe, il ajoute un point aux indices d’un chat ou retire un point aux indices d’un autre animal. Le seuil reste à 3.',
   'Nomme d’abord l’animal que tu vois. Tu peux ensuite comparer le nom que tu as choisi et celui annoncé par le robot.',
   'Ton robot surveille un seul chiffre. Il doit dire « oui » si c’est le chiffre de ton groupe et « non » pour les autres.',
   'Essaie de placer le même chiffre à un autre endroit de la grille. Compare ce que le cerveau répond.',
  ];
  this.exerciseHint.set(hints[this.phase()-1]);
 }
 private checkAnimals(weights:readonly number[],threshold:number){return this.animals.map(animal=>{
  const score=sum(weights,animal.x);
  const expected=animal.kind===0?'Chat':'Pas chat';
  const answer=score>=threshold?'Chat':'Pas chat';
  return {animal,answer,expected,score,ok:answer===expected};
 });}
 animalChecks=computed(()=>this.checkAnimals(this.w(),this.animalThreshold()));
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
 async ngOnInit(){this.label.set(this.group());
  if(this.previewPhase()){
   this.applyState({...this.state(),phase:this.previewPhase()});
   if(this.previewPhase()===6)this.seedPreviewDigits();
   return;
  }
await this.poll();if(!this.destroyed)this.timer=setInterval(()=>void this.poll(),1500);}
 showBonus(open:boolean){
  this.bonusOpen.set(open);
  afterNextRender(()=>document.querySelector<HTMLElement>(open?'#bonus-heading':'#open-bonus')?.focus(),{injector:this.injector});
 }
 ngOnDestroy(){this.destroyed=true;clearInterval(this.timer);clearTimeout(this.toastTimer);}
 private url(path:string){return `/api/classes/${encodeURIComponent(this.session().code)}/${path}`;}
 private async post(path:string,data:object){const s=this.session();const r=await fetch(this.url(path),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,participant:s.id,token:s.token,name:s.name})});if(!r.ok)throw Error(String(r.status));}
 async refresh(){const r=await fetch(this.url('state'),{headers:{Authorization:`Bearer ${this.session().token??this.session().id}`}});if(!r.ok)throw Error('Connexion perdue');const s:State=await r.json();if(!this.destroyed)this.applyState(s);}
 private applyState(s:State){const old=this.phase();this.state.set(s);if(old!==s.phase){this.bonusOpen.set(false);this.exerciseHint.set('');this.idx.set(0);this.showAnimalResults.set(false);this.animalSummaryOpen.set(false);this.verifiedAnimals.set([]);this.animalRegressions.set([]);this.animalWeightChange.set(0);this.previousAnimalScores.set([]);this.trainingToast.set('');this.animalTurnApplied.set(false);this.resetCorrection();this.checks.set(zeros(this.features.length));this.msg.set('');this.fresh();if(s.phase===2){this.w.set(zeros(this.features.length));this.animalThreshold.set(1);}if(s.phase===3){this.w.set([...trainingStartingWeights]);this.animalThreshold.set(3);this.seen=0;}if(!this.teacher())void this.report();}}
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
  if(this.previewPhase())return;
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
  this.animalRegressions.set([]);this.animalWeightChange.set(0);this.trainingToast.set('');

  this.resetCorrection();
  this.idx.set(nextIndex);
  this.checks.set(zeros(this.features.length));
  this.msg.set('');
 }
 next(){this.selectAnimal(this.idx()+1);}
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
 teachAnimal(change:number){
  if(this.animalTurnApplied())return;
  const animal=this.animal();
  const expectedChange=Number(animal.kind===0)-Number(this.isCat());
  if(change!==expectedChange){
   this.msg.set(expectedChange>0?'Le robot devrait dire « Chat ». Quel choix augmente le total ?'
    :expectedChange<0?'Le robot devrait dire « Pas chat ». Quel choix diminue le total ?'
    :'Le robot a déjà la bonne réponse. Quel choix garde les mêmes poids ?');
   return;
  }
  const before=this.animalChecks();
  this.previousAnimalScores.set(before.map(result=>result.score));
  this.animalWeightChange.set(change);
  if(change)this.w.update(weights=>weights.map((weight,i)=>weight+change*animal.x[i]));
  const results=this.animalChecks();
  this.animalRegressions.set(results.flatMap((result,i)=>
   this.verifiedAnimals().includes(i)&&before[i].ok&&!result.ok
    ?[{name:result.animal.name,before:before[i].score,after:result.score}]:[]));
  this.animalTurnApplied.set(true);
  this.seen++;
  this.verifiedAnimals.update(verified=>verified.includes(animal.kind)?verified:[...verified,animal.kind]);
  let feedback=change>0?'Le robot ajoute 1 point à chaque indice marqué « Oui ».'
   :change<0?'Le robot retire 1 point à chaque indice marqué « Oui ».'
   :'Le robot avait déjà la bonne réponse. Les poids restent les mêmes.';
  this.done.update(done=>({...done,3:this.verifiedAnimals().length===this.animals.length&&results.every(result=>result.ok)}));
  if(this.done()[3])feedback+=' Mission terminée !';
  this.msg.set('');
  clearTimeout(this.toastTimer);
  this.trainingToast.set(feedback);
  this.toastTimer=setTimeout(()=>this.trainingToast.set(''),4500);
  void this.report();
 }
 continueAnimal(){
  if(!this.animalTurnApplied())return;
  if(this.done()[3]){
   this.animalSummaryOpen.set(true);
   this.trainingToast.set('');
   afterNextRender(()=>{
    const heading=this.resultsHeading()?.nativeElement;
    heading?.focus({preventScroll:true});
    heading?.scrollIntoView({block:'center'});
   },{injector:this.injector});
   return;
  }
  const results=this.animalChecks();
  const next=trainingOrder.find(kind=>kind!==this.idx()&&this.verifiedAnimals().includes(kind)&&!results[kind].ok)
   ??trainingOrder.find(kind=>!this.verifiedAnimals().includes(kind))
   ??trainingOrder.find(kind=>!results[kind].ok);
  if(next!==undefined)this.selectAnimal(next);
  if(next===this.idx())this.animalTurnApplied.set(false);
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
 private updatePreviewSamples(samples:Sample[]){
  const group=this.group();
  const weights=zeros(64);
  let bias=0;
  for(const sample of samples){
   const change=Number(sample.digit===group)-Number(sum(weights,sample.pixels,bias)>=1);
   sample.pixels.forEach((pixel,index)=>weights[index]+=change*pixel);
   bias+=change;
  }
  this.state.update(state=>({...state,samples,neurons:samples.length?{[group]:{group,weights,bias,count:samples.length}}:{}}));
 }
 private seedPreviewDigits(){
  const patterns=[
   '111/101/101/101/111','010/110/010/010/111','111/001/111/100/111','111/001/111/001/111','101/101/111/001/001',
   '111/100/111/001/111','111/100/111/101/111','111/001/010/010/010','111/101/111/101/111','111/101/111/001/111'
  ];
  const neurons=Object.fromEntries(patterns.map((pattern,group)=>{
   const weights=zeros(64);
   pattern.split('/').forEach((row,y)=>[...row].forEach((pixel,x)=>weights[(y+1)*8+x+2]=Number(pixel)===1?1:-1));
   return [group,{group,weights,bias:0,count:1}];
  }));
  this.state.update(state=>({...state,neurons}));
 }
 async editExample(del:boolean){if(this.busy()||!this.current()||(del&&!confirm('Supprimer ce dessin ?')))return;
  if(this.previewPhase()){
   const id=this.current();
   const samples=this.state().samples;
   this.updatePreviewSamples(del?samples.filter(sample=>sample.id!==id):samples.map(sample=>sample.id===id?{...sample,digit:this.label()}:sample));
   this.fresh();this.msg.set('Neurone recalculé.');return;
  }
  this.busy.set(true);try{await this.post('edit-example',{id:this.current(),digit:this.label(),delete:del});await this.refresh();this.fresh();this.msg.set('Neurone recalculé.');}catch{this.msg.set('Modification non enregistrée.');}finally{this.busy.set(false);}}
 async learnDigit(){if(this.busy()||this.current())return;if(!this.pixels().some(Boolean)){this.msg.set('Dessine d’abord.');return;}const expected=Number(this.label()===this.group())-Number(this.isDigit());if(!this.correctionIsValid(expected))return;
  if(this.previewPhase()){
   const sample={id:crypto.randomUUID(),group:this.group(),digit:this.label(),pixels:[...this.pixels()],test:false};
   this.updatePreviewSamples([...this.state().samples,sample]);
   this.fresh();this.msg.set('Exemple enregistré ! Dessine le suivant.');return;
  }
  this.busy.set(true);try{await this.post('train',{digit:this.label(),pixels:this.pixels(),correction:expected});await this.refresh();this.seen++;this.fresh();this.msg.set('Exemple enregistré ! Dessine le suivant.');void this.report();}catch{await this.refresh().catch(()=>{});this.msg.set('Vérifie le nouveau score : enregistrement impossible ou neurone modifié.');}finally{this.busy.set(false);}}
 participants(g:number){return this.state().participants.filter(p=>p.group===g);}
}
