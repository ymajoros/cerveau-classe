import {Component,effect,computed,signal,input,OnInit,OnDestroy,afterNextRender,ElementRef,inject,Injector,viewChild} from '@angular/core';
import {PixelGrid} from './grid';
import {Bonus} from './bonus';
import {WeightTable} from './weight-table';
import {AnimalPortrait} from './animal-portrait';
import {AnimalToolbar} from './animal-toolbar';
import {RobotSpeech} from './robot-speech';
import {animalFeatureKeys, featureNames, lessonAnimals} from './animals';
import {t} from './i18n';
import {exampleDigits} from './examples';
import {playFailure, playReveal, playSuccess, playSuspense, setSoundEnabled, soundEnabled} from './suspense';
export const stepNames=['Les yeux du robot','Un premier neurone','Apprendre de ses erreurs','Plusieurs neurones','Apprendre à lire','Le cerveau collectif'];
export interface Session {code:string;id:string;name:string;group:number;token?:string}
/** True while the facilitator runs the class review: the page then hides the class code and QR code. */
export const liveReview=signal(false);
interface Sample {id?:string;from_group?:number;review?:boolean;deleted?:boolean;group:number;digit:number;pixels:number[];author?:string;test:boolean;repeat_of?:string;collective?:boolean}
interface Neuron {group:number;weights:number[];bias:number;count:number}
interface Progress {phase:number;done:Record<number,boolean>}
interface State {name?:string|null;phase:number;groups:Record<number,Progress>;neurons:Record<number,Neuron>;samples:Sample[];participants:{name:string;group:number;phase:number;assignment:string}[]}
// The first correction makes shared features strong enough to mistake the dog for a cat.
const trainingOrder = [0, 1, 3, 2];
const trainingStartingWeights = [1, 0, -1, -1, 1];
// Lapin shares the cat's fur and whiskers, while miaowing distinguishes the cat.
const multiStartingWeights = [[2,0,0,4,1],[0,0,7,0,0],[0,4,0,0,0],[2,0,0,0,0]];
const zeros=(n:number)=>Array<number>(n).fill(0);
const sum=(w:readonly number[],x:readonly number[],b=0)=>w.reduce((s,v,i)=>s+v*x[i],b);
const winner=(a:number[])=>a.indexOf(Math.max(...a));
@Component({selector:'class-exercise',imports:[PixelGrid,Bonus,AnimalPortrait,AnimalToolbar,RobotSpeech,WeightTable],templateUrl:'./exercise.html',host:{'(window:keydown)':'digitKey($event)'}})
export class Exercise implements OnInit,OnDestroy {
 session=input.required<Session>(); teacher=input(false); previewPhase=input(0);
 private host=inject<ElementRef<HTMLElement>>(ElementRef);
 names=stepNames;
 readonly t=t;
 solo=input(false); active=input(true);
 started=signal(false);
 reviewingIntro=signal(false);
 reviewIntro(review:boolean){
  this.reviewingIntro.set(review);
  window.scrollTo(0,0);
 }
 introVisible=computed(()=>(!this.started()||this.reviewingIntro())&&(!this.teacher()||this.liveCollective()));
 intro=computed(()=>[
  [t('Décris quatre animaux au robot.'), t('Le robot ne voit pas le dessin. Il connaît seulement les indices que tu lui donnes.'), t('Observe chaque animal et son cri. Coche les indices présents, puis appuie sur « Vérifier ».')],
  [t('Fais dire « Chat » au robot uniquement pour le chat.'), t('Plusieurs animaux ont des poils. Comment aider le robot à les distinguer ?'), t('Change les points des indices avec + et −. Règle le minimum à atteindre, puis teste les quatre animaux.')],
  [t('Corrige les erreurs du robot.'), t('Pour apprendre automatiquement, le robot ajuste ensemble tous les poids marqués « Oui ». Un changement peut donc toucher plusieurs animaux.'), t('Compare sa réponse à celle attendue. Choisis −1, 0 ou +1. Regarde si les animaux déjà vus restent bien classés.')],
  [t('Devine ce que le robot va répondre.'), t('Quatre neurones proposent chacun un animal. Le plus grand total gagne, même si la réponse est fausse.'), t('Compare les totaux et choisis le gagnant. Si le robot se trompe, indique à qui donner des points et à qui en retirer.')],
  [t('Apprends au robot à reconnaître le %1.',this.group()), t('Le robot doit dire « Oui » au %1 et « Non » à tous les autres chiffres. Il lui faut des exemples des deux sortes.',this.group()), t('Dessine chaque chiffre et indique lequel tu as tracé. Essaie deux écritures du %1. Corrige les erreurs jusqu’à ce que tous les dessins soient bien classés.',this.group())],
  [t('Fais lire un chiffre au cerveau collectif.'), this.previewPhase()?t('Chaque neurone cherche son chiffre. Ensemble, ils peuvent lire les chiffres de 0 à 9.'):t('Chaque équipe a entraîné un neurone pour un seul chiffre. Que se passe-t-il quand on les réunit ?'), this.canTeachCollective()?t('Dessine un chiffre et compare les scores. Indique le chiffre dessiné, puis corrige les neurones qui se trompent.'):t('Dessine un chiffre et compare les scores. Le robot a-t-il reconnu ton dessin ? Essaie une autre écriture.')],
 ][this.phase()-1]);
 get conclusions(){return [
  t('Demandez ce que le robot ignore encore. Une IA traite des nombres. Ici, chaque « Oui » devient 1 et chaque « Non » devient 0.'),
  t('Comparez deux réglages réussis. Dans un neurone artificiel, les poids déterminent la contribution de chaque indice à la décision.'),
  t('Revenez sur le chat après la correction du chien. Pendant l’entraînement, une IA ajuste des poids partagés. Une correction peut dégrader une réponse précédente.'),
  t('Distinguez le gagnant de la bonne réponse. Pour classer une image, une IA peut calculer un score par catégorie et choisir le plus élevé.'),
  t('Essayez une écriture inédite. En apprentissage supervisé, les dessins sont associés à la réponse attendue. Réussir les exemples vus ne garantit pas de réussir les nouveaux.'),
  t('Comparez deux écritures du même chiffre. Les systèmes de reconnaissance combinent plusieurs neurones. Ici, chaque neurone donne un score à un chiffre et le score le plus élevé gagne.'),
 ];}
 objective=computed(()=>[
  t('Quels indices vois-tu ?'),
  t('Est-ce un chat ?'),
  t('Est-ce un chat ?'),
  t('Que va répondre le robot ?'),
  t('Est-ce le chiffre %1 ?',this.group()),
  t('Quel chiffre le robot reconnaît-il ?'),
 ][this.phase()-1]);
 get questions(){return [t('Quelles informations avons-nous gardées ou perdues ?'),t('Comment les poids influencent-ils la décision ?'),t('Pourquoi ne corrige-t-on que les entrées actives ?'),t('Deux animaux différents peuvent-ils avoir les mêmes entrées ?'),t('Pourquoi faut-il des exemples positifs et négatifs ?'),t('Pourquoi le cerveau peut-il encore se tromper ?')];}
 groups=Array.from({length:10},(_,i)=>i); features=computed(featureNames);
 animals=lessonAnimals;
 state=signal<State>({phase:1,groups:{},neurons:{},samples:[],participants:[]}); phase=computed(()=>this.state().phase); group=computed(()=>this.session().group); idx=signal(0); animal=computed(()=>this.animals[this.idx()]); checks=signal(zeros(animalFeatureKeys.length)); w=signal(zeros(animalFeatureKeys.length)); animalThreshold=signal(1); multi=signal(Array.from({length:4},()=>zeros(animalFeatureKeys.length))); multiBias=signal(zeros(4)); scores=computed(()=>this.multi().map((w,i)=>sum(w,this.animal().x,this.multiBias()[i]))); winning=computed(()=>winner(this.scores())); animalScore=computed(()=>sum(this.w(),this.animal().x)); isCat=computed(()=>this.animalScore()>=this.animalThreshold());
 bonusOpen=signal(false);
 readonly featureIndices=animalFeatureKeys.map((_,i)=>i);
 multiRevealed=signal(false);
 multiChecked=signal<readonly number[]>([]);
 multiHelp=signal(-1);
 multiHinder=signal(-1);
 multiCorrected=signal(false);
 activeCount=computed(()=>this.animal().x.filter(Boolean).length);
 multiRegression=signal(-1);
 multiNext=computed(()=>this.testResults().find(r=>!r.ok)?.animal.kind
  ??this.animals.find(a=>!this.multiChecked().includes(a.kind))?.kind);
 multiDelta(kind:number){
  return this.multiCorrected()?Number(this.multiHelp()===kind)-Number(this.multiHinder()===kind):0;
 }
 showAnimalResults=signal(false);
 animalSummaryOpen=signal(false);
 animalTurnApplied=signal(false);
 verifiedAnimals=signal<readonly number[]>([]);
 animalRegressions=signal<{kind:number;before:number;after:number}[]>([]);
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
  if(!this.verifiedAnimals().length&&this.idx()===0)return t('Observe les trois indices du chat. Comment aider le robot à dire « Chat » ?');
  if(this.idx()===1)return t('Le chien a des poils et des moustaches lui aussi. Choisis comment ajuster ses poids, puis regarde ce qui arrive au chat.');
  return t('Compare la réponse du robot à la réponse attendue. Que faut-il faire des poids ?');
 });
 exerciseHint=signal('');
 showHint(){
  const hints=[
   t('Regarde ce qui couvre le corps. Le « Miaou ! » indique qui miaule et le « Ouaf ! » indique qui aboie.'),
   t('Cherche un indice qui distingue le chat. Seuls les critères marqués « Oui » donnent des points.'),
   t('Si le robot se trompe, il ajoute un point aux indices d’un chat ou retire un point aux indices d’un autre animal. Le seuil reste à 3.'),
   t('Lis la ligne Total. Le neurone qui a le plus de points donne la réponse. En cas d’erreur, aide le neurone de l’animal montré et freine celui qui a gagné.'),
   this.solo()?t('Le robot doit dire « Oui » au 0 et « Non » aux autres chiffres.'):t('Ton robot surveille un seul chiffre. Il doit dire « oui » si c’est le chiffre de ton groupe et « non » pour les autres.'),
   t('Essaie de placer le même chiffre à un autre endroit de la grille. Compare ce que le cerveau répond.'),
  ];
  this.exerciseHint.set(hints[this.phase()-1]);
 }
 private checkAnimals(weights:readonly number[],threshold:number){return this.animals.map(animal=>{
  const score=sum(weights,animal.x);
  const expected=animal.kind===0?t('Chat'):t('Pas chat');
  const answer=score>=threshold?t('Chat'):t('Pas chat');
  return {animal,answer,expected,score,ok:answer===expected};
 });}
 animalChecks=computed(()=>this.checkAnimals(this.w(),this.animalThreshold()));
 multiChecks=computed(()=>this.animals.map(animal=>{
  const kind=winner(this.multi().map((w,i)=>sum(w,animal.x,this.multiBias()[i])));
  return {animal,answer:this.animals[kind].name,expected:animal.name,score:null,ok:kind===animal.kind};
 }));
 testResults=computed(()=>{
  if(this.phase()===4)return this.multiChecked().map(kind=>this.multiChecks()[kind]);
  const results=this.animalChecks();
  return this.phase()===3?results.filter(({animal})=>this.verifiedAnimals().includes(animal.kind)):results;
 });
 pixels=signal(zeros(64)); mode=signal(1); label=signal(-1); current=signal<string|null>(null); history=computed(()=>this.state().samples.filter(s=>s.group===this.group()&&s.id&&!s.test&&!s.repeat_of&&!s.collective)); at=computed(()=>this.history().findIndex(s=>s.id===this.current())); neuron=computed(()=>this.state().neurons[this.group()]); weights=computed(()=>this.neuron()?.weights??zeros(64)); bias=computed(()=>this.neuron()?.bias??0); pixelPoints=computed(()=>sum(this.weights(),this.pixels())); score=computed(()=>this.pixelPoints()+this.bias()); isDigit=computed(()=>this.score()>0);
 liveCollective=signal(false);
 collectiveLabel=signal(-1);
 collectiveGroup=signal(0);
 collectiveNeuron=computed(()=>{
  const group=this.collectiveGroup();
  return this.state().neurons[group]??{group,weights:zeros(64),bias:0,count:0};
 });
 collectiveAnswers=computed(()=>{
  const digit=this.collectiveLabel();
  if(!this.hasDrawing()||digit<0)return [];
  return this.groups.map(group=>{
   const neuron=this.state().neurons[group];
   const expected=group===digit;
   const answer=neuron?sum(neuron.weights,this.pixels(),neuron.bias)>0:null;
   const change=Number(expected)-Number(answer===true);
   return {group,expected,answer,change};
  });
 });
 collectivePlan=computed(()=>this.collectiveAnswers().filter(item=>item.answer!==null||item.expected));
 collectiveScore=computed(()=>{
  const neuron=this.collectiveNeuron();
  return neuron?sum(neuron.weights,this.pixels(),neuron.bias):0;
 });
 canTeachCollective=computed(()=>this.liveCollective()||this.previewPhase()===6);
 // During the live class review the robot's answer stays hidden until it is revealed
 // for this exact drawing (reveal button, or a correction the class just made on it).
 // Any change to the drawing hides it again. "Reveal automatically" shows it at once.
 revealedFor=signal('');
 revealing=signal(false);
 sound=signal(soundEnabled());
 autoReveal=signal(localStorage.getItem('cerveau.autoreveal')==='1');
 private drawingKeyNow(){return this.pixels().join('');}
 // Nothing to reveal while no neuron answers yet: the class can then train the first one.
 answerHidden=computed(()=>this.liveCollective()&&!this.autoReveal()&&this.pixels().includes(1)&&this.ranking().length>0&&this.revealedFor()!==this.pixels().join(''));
 toggleAutoReveal(){const on=!this.autoReveal();this.autoReveal.set(on);localStorage.setItem('cerveau.autoreveal',on?'1':'0');}
 toggleSound(){const on=!this.sound();this.sound.set(on);setSoundEnabled(on);}
 async reveal(){
  if(this.revealing())return;
  this.revealing.set(true);
  const drawing=this.drawingKeyNow();
  try{await playSuspense();}finally{this.revealing.set(false);}
  if(drawing!==this.drawingKeyNow())return;
  this.revealedFor.set(drawing);
  // Digit already chosen: the sound tells at once whether the robot got it right.
  const digit=this.collectiveLabel();
  if(digit<0)playReveal();
  else if(this.ranking()[0]?.g===digit)playSuccess();
  else playFailure();
  // Read correctly on the first try: the drawing is validated as it is.
  if(this.collectiveLabel()>=0)await this.keepIfCorrect(this.collectiveLabel());
 }
 readonly blankDigit=zeros(64);
 digitSaved=signal(false);
 hasDrawing=computed(()=>this.pixels().includes(1));
 digitExpected=computed(()=>this.label()===this.group());
 private strip=viewChild<ElementRef<HTMLElement>>('thumbnailStrip');
 private capacity=signal(1);
 private observeStrip=effect(cleanup=>{
  const strip=this.strip()?.nativeElement;
  if(!strip)return;
  const observer=new ResizeObserver(([entry])=>{
   const width=strip.firstElementChild?.getBoundingClientRect().width;
   if(!width)return;
   const gap=parseFloat(getComputedStyle(strip).columnGap);
   this.capacity.set(Math.max(1,Math.floor((entry.contentRect.width+gap)/(width+gap))));
  });
  observer.observe(strip);
  cleanup(()=>observer.disconnect());
 });
 private thumbnailWindow(drawings:Sample[],current:number,incorrect:(sample:Sample)=>boolean){
  const count=Math.min(12,this.capacity());
  const end=Math.max(0,drawings.length-count);
  const start=current<0?end:Math.min(end,Math.max(0,current-Math.floor((count-1)/2)));
  return drawings.slice(start,start+count).map((drawing,index)=>({drawing,number:start+index+1,incorrect:incorrect(drawing)}));
 }
 digitThumbnails=computed(()=>{const incorrect=this.digitChecklist().incorrect;return this.thumbnailWindow(this.history(),this.at(),sample=>incorrect.includes(sample));});
 // Step 6 review: every drawing saved by the groups in step 5.
 collectivePool=computed(()=>this.state().samples.filter(s=>s.id&&!s.test&&!s.repeat_of&&!s.collective&&!s.deleted&&s.pixels));
 collectiveCurrent=signal<string|null>(null);
 private shareLiveReview=effect(()=>{const live=this.liveCollective();if(this.teacher())liveReview.set(live);});
 canAddToGallery=computed(()=>this.liveCollective()&&this.hasDrawing()&&this.collectiveLabel()>=0&&!this.collectiveCurrent());
 private drawingKey(digit:number,pixels:number[]){return digit+':'+pixels.join('');}
 examplesLeft=computed(()=>{const known=new Set(this.state().samples.filter(sample=>sample.review&&sample.pixels).map(sample=>this.drawingKey(sample.digit,sample.pixels)));return exampleDigits.filter(example=>!known.has(this.drawingKey(example.digit,example.pixels)));});
 private async addToGallery(drawings:{digit:number;pixels:number[]}[],show=true){
  this.busy.set(true);
  try{
   const result=await this.post('collective-add',{drawings});
   await this.refresh();
   this.busy.set(false);
   const first=this.collectivePool().find(sample=>sample.id===result.ids[0]);
   if(first&&show)this.showCollectiveDrawing(first);
   else if(first)this.collectiveCurrent.set(first.id??null);
   return true;
  }catch{this.msg.set(t('Modification non enregistrée.'));return false;}finally{this.busy.set(false);}
 }
 async addCurrentToGallery(){
  if(!this.canAddToGallery()||this.busy())return;
  if(await this.addToGallery([{digit:this.collectiveLabel(),pixels:[...this.pixels()]}]))this.msg.set(t('Dessin ajouté à la galerie.'));
 }
 // Step 6 on a student tablet: send the drawing to the class review gallery.
 canSendToGallery=computed(()=>!this.teacher()&&!this.previewPhase()&&this.phase()===6);
 async sendToGallery(){
  const digit=this.collectiveLabel();
  if(!this.canSendToGallery()||!this.hasDrawing()||digit<0||this.busy())return;
  this.busy.set(true);
  try{
   await this.post('collective-add',{drawings:[{digit,pixels:[...this.pixels()]}]});
   this.fresh();this.collectiveLabel.set(-1);
   this.msg.set(t('Dessin envoyé à la mise en commun. Merci !'));
  }catch(error){
   this.msg.set(String(error).includes('429')?t('Tu as déjà envoyé beaucoup de dessins.'):t('Modification non enregistrée.'));
  }finally{this.busy.set(false);}
 }
 exampleBatch=computed(()=>Math.min(20,this.examplesLeft().length));
 async addExamples(){
  const left=[...this.examplesLeft()];
  if(!left.length||this.busy())return;
  for(let i=left.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[left[i],left[j]]=[left[j],left[i]];}
  const batch=left.slice(0,20);
  if(await this.addToGallery(batch))this.msg.set(t('%1 chiffres manuscrits ajoutés à la galerie.',batch.length));
 }
 collectiveAt=computed(()=>this.collectivePool().findIndex(s=>s.id===this.collectiveCurrent()));
 collectiveErrors=computed(()=>{
  if(!this.bonusNeurons().length)return [];
  return this.collectivePool().filter(sample=>this.rank(sample.pixels)[0]?.g!==sample.digit);
 });
 collectiveThumbnails=computed(()=>{const errors=this.collectiveErrors();return this.thumbnailWindow(this.collectivePool(),this.collectiveAt(),sample=>errors.includes(sample));});
 showCollectiveDrawing(sample:Sample){
  if(this.busy())return;
  this.msg.set('');
  this.collectiveCurrent.set(sample.id??null);
  this.pixels.set([...sample.pixels]);
  this.collectiveLabel.set(sample.digit);
 }
 drawCollective(pixels:number[]){this.collectiveCurrent.set(null);this.pixels.set(pixels);}
 browseCollective(offset:number){
  const drawings=this.collectivePool(), index=this.collectiveAt();
  const next=(index<0?(offset>0?-1:drawings.length):index)+offset;
  if(next>=0&&next<drawings.length)this.showCollectiveDrawing(drawings[next]);
 }
 reviewCollectiveError(){
  const errors=this.collectiveErrors();
  if(!errors.length)return;
  const pool=this.collectivePool(), at=this.collectiveAt();
  this.showCollectiveDrawing(errors.find(sample=>pool.indexOf(sample)>at)??errors[0]);
 }
 async deleteCollectiveDrawing(){
  const id=this.collectiveCurrent();
  if(!id||this.busy()||!confirm(t('Supprimer ce dessin ?')))return;
  const deleted=this.collectivePool().find(sample=>sample.id===id);
  this.busy.set(true);
  try{
   await this.post('edit-example',{id,delete:true});
   await this.refresh();
   this.collectiveCurrent.set(null);this.pixels.set(zeros(64));this.collectiveLabel.set(-1);
   this.msg.set(deleted?.group!==undefined&&deleted.group<0?t('Dessin supprimé.'):t('Dessin supprimé. Le neurone de son groupe est recalculé.'));
  }catch{this.msg.set(t('Modification non enregistrée.'));}finally{this.busy.set(false);}
 }
 async fixAll(group:number|null){
  const question=group===null?t('Corriger automatiquement les 10 neurones sur tous les dessins de la classe ?'):t('Corriger automatiquement le neurone %1 sur tous les dessins de la classe ?',group);
  if(this.busy()||!confirm(question))return;
  this.busy.set(true);
  try{
   const result=await this.post('collective-fix',group===null?{all:true}:{group});
   await this.refresh();
   this.msg.set(result.remaining?t('%1 corrections appliquées. Il reste %2 réponse(s) impossible(s) à corriger : des dessins identiques ont des chiffres différents.',result.changed,result.remaining)
    :result.changed?t('%1 corrections appliquées. Chaque neurone répond correctement à tous les dessins de la classe.',result.changed)
    :t('Rien à corriger : chaque neurone répond déjà correctement à tous les dessins de la classe.'));
  }catch{this.msg.set(t('Correction automatique impossible.'));}finally{this.busy.set(false);}
 }
 savedDigit=computed(()=>this.history().find(sample=>sample.id===this.current()));
 digitChecklist=computed(()=>{
  const samples=this.history();
  const uniquePositive=new Set(samples.filter(sample=>sample.digit===this.group()).map(sample=>sample.pixels.join(''))).size;
  const seen=new Set(samples.map(sample=>sample.digit));
  const missing=this.groups.filter(digit=>!seen.has(digit));
  const incorrect=samples.filter(sample=>(sum(this.weights(),sample.pixels,this.bias())>0)!==(sample.digit===this.group()));
  return {uniquePositive,missing,incorrect,ready:uniquePositive>=2&&!missing.length&&!incorrect.length};
 }); bonusNeurons=computed(()=>Object.values(this.state().neurons)); rank(pixels:readonly number[]){return Object.values(this.state().neurons).map(n=>({g:n.group,s:sum(n.weights,pixels,n.bias)/Math.max(1,Math.hypot(...n.weights))})).sort((a,b)=>b.s-a.s);}
 ranking=computed(()=>this.rank(this.pixels()));
 msg=signal(''); busy=signal(false); done=signal<Record<number,boolean>>({}); seen=0; eyesCount=0; private timer?:ReturnType<typeof setInterval>; private polling=false; private destroyed=false;
 async ngOnInit(){
  if(this.previewPhase()){
   this.applyState({...this.state(),phase:this.previewPhase()});
   if(this.previewPhase()===6)this.seedPreviewDigits();
   return;
  }
await this.poll();if(!this.destroyed)this.timer=setInterval(()=>void this.poll(),1500);}
 showBonus(open:boolean){
  this.bonusOpen.set(open);
  afterNextRender(()=>this.host.nativeElement.querySelector<HTMLElement>(open?'#bonus-heading':'#open-bonus')?.focus(),{injector:this.injector});
 }
 ngOnDestroy(){this.destroyed=true;clearInterval(this.timer);clearTimeout(this.toastTimer);}
 private url(path:string){return `/api/classes/${encodeURIComponent(this.session().code)}/${path}`;}
 private async post(path:string,data:object){const s=this.session();const r=await fetch(this.url(path),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({participant:s.id,token:s.token,name:s.name,...data})});if(!r.ok)throw Error(String(r.status));if(path.startsWith('collective-'))return await r.json();}
 async refresh(){const r=await fetch(this.url('state'),{headers:{Authorization:`Bearer ${this.session().token??this.session().id}`}});if(r.status===403&&this.teacher()&&!this.destroyed){location.reload();return;}if(!r.ok)throw Error('Connexion perdue');const s:State=await r.json();if(!this.destroyed)this.applyState(s);}
 private applyState(s:State){const old=this.phase();this.state.set(s);if(old!==s.phase){this.started.set(false);this.reviewingIntro.set(false);this.liveCollective.set(false);this.collectiveLabel.set(-1);this.bonusOpen.set(false);this.exerciseHint.set('');this.idx.set(s.phase===4?3:0);this.resetMultiTurn();this.multiChecked.set([]);this.showAnimalResults.set(false);this.animalSummaryOpen.set(false);this.verifiedAnimals.set([]);this.animalRegressions.set([]);this.animalWeightChange.set(0);this.previousAnimalScores.set([]);this.trainingToast.set('');this.animalTurnApplied.set(false);this.checks.set(zeros(animalFeatureKeys.length));this.msg.set('');this.fresh();if(s.phase===4){this.multi.set(multiStartingWeights.map(weights=>[...weights]));this.multiBias.set(zeros(4));}if(s.phase===2){this.w.set(zeros(animalFeatureKeys.length));this.animalThreshold.set(1);}if(s.phase===3){this.w.set([...trainingStartingWeights]);this.animalThreshold.set(3);this.seen=0;}if(!this.teacher())void this.report();}}
 async poll(){
  if(this.polling||this.busy())return;
  this.polling=true;
  try{
   await this.refresh();
   this.connectionNotice.set('');
   if(this.progressDirty)void this.flushProgress();
  }catch{
   this.connectionNotice.set(this.phase()===3&&!this.teacher()
    ?t('Connexion à la classe interrompue. Le réglage affiché reste sur cet appareil.')
    :t('Connexion à la classe interrompue. Nouvelle tentative automatique.'));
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
   this.progressNotice.set(t('Progression en attente de synchronisation.'));
  }finally{this.reporting=false;}
 }
 async openPhase(phase:number){try{await this.post('phase',{phase});await this.refresh();}catch{this.msg.set(t('Changement de phase impossible.'));}}
 teamName=computed(()=>this.participants(this.group())[0]?.name??this.session().name);
 async renameClass(){
  const current=this.state().name??'';
  const name=prompt(t('Nom de la classe (par exemple P5A) :'),current);
  if(name===null||name.trim()===current)return;
  try {
   await this.post('rename-class',{name:name.trim()});
   await this.refresh();
   this.msg.set(name.trim()?t('La classe s’appelle maintenant « %1 ».',name.trim()):t('Nom de la classe effacé.'));
  } catch {this.msg.set(t('Impossible d’enregistrer le nom.'));}
 }
 async renameGroup(group:number){
  const current=this.participants(group)[0]?.name??'';
  const name=prompt(t('Nouveau nom pour le groupe %1 :',group),current)?.trim();
  if(!name||name===current)return;
  try {
   await this.post('rename-group',{group,name});
   await this.refresh();
   this.msg.set(t('Le groupe %1 s’appelle maintenant « %2 ».',group,name));
  } catch(error){
   this.msg.set(String(error).includes('409')?t('Ce nom est déjà utilisé par une autre équipe. Choisis-en un autre.'):t('Impossible d’enregistrer le nom.'));
  }
 }
 async removeGroup(group:number){
  const assignment=this.participants(group)[0]?.assignment;
  if(!assignment||!confirm(t('Supprimer le groupe %1 ? Son numéro sera libéré et sa progression, ses dessins et son neurone seront effacés.',group)))return;
  try {
   await this.post('remove-group',{group,assignment});
   await this.refresh();
   this.msg.set(t('Le groupe %1 peut être réattribué.',group));
  }catch{this.msg.set(t('Suppression du groupe impossible.'));}
 }
 complete(){if(this.phase()===5&&!this.digitChecklist().ready)return;this.done.update(d=>({...d,[this.phase()]:true}));void this.report();this.msg.set(this.solo()?t('Mission terminée ! Choisis une autre étape ou essaie les défis bonus.'):t('Mission terminée ! Attendez la mise en commun ou essayez le défi bonus.'));}
 selectAnimal(index:number){
  const nextIndex=(index+this.animals.length)%this.animals.length;
  if((this.phase()===3||this.phase()===4)&&nextIndex===this.idx())return;
  this.resetMultiTurn();
  this.animalTurnApplied.set(false);
  this.animalRegressions.set([]);this.animalWeightChange.set(0);this.trainingToast.set('');


  this.idx.set(nextIndex);
  this.checks.set(zeros(animalFeatureKeys.length));
  this.msg.set('');
 }
 next(){this.selectAnimal(this.idx()+1);}
 check(i:number,v:boolean){this.checks.update(a=>a.map((x,j)=>j===i?Number(v):x));}
 eyes(){if(this.checks().every((v,i)=>v===this.animal().x[i])){if(++this.eyesCount>=4)this.complete();else{this.next();this.msg.set(t('Bravo ! Animal suivant.'));}}else{const differences=this.checks().filter((value,i)=>value!==this.animal().x[i]).length;this.msg.set(differences===1?t('Il reste un critère à revoir. Essaie encore.'):t('Il reste %1 critères à revoir. Essaie encore.',differences));}}
 adjust(i:number,d:number){this.showAnimalResults.set(false);this.w.update(a=>a.map((v,j)=>v+(i===j?d:0)));}
 adjustThreshold(d:number){this.showAnimalResults.set(false);this.animalThreshold.update(threshold=>threshold+d);}
 testAnimals(){
  if(this.phase()===4&&this.multiChecked().length!==this.animals.length)return;
  this.showAnimalResults.set(true);
  afterNextRender(()=>this.resultsHeading()?.nativeElement.scrollIntoView({block:'nearest'}),{injector:this.injector});
  if(!this.testResults().every(result=>result.ok)){
   this.msg.set(t('Teste les animaux un par un et corrige ceux que le robot confond.'));
   return;
  }
  this.complete();
 }
 teachAnimal(change:number){
  if(this.animalTurnApplied())return;
  const animal=this.animal();
  const expectedChange=Number(animal.kind===0)-Number(this.isCat());
  if(change!==expectedChange){
   this.msg.set(expectedChange>0?t('Le robot devrait dire « Chat ». Quel choix augmente le total ?')
    :expectedChange<0?t('Le robot devrait dire « Pas chat ». Quel choix diminue le total ?')
    :t('Le robot a déjà la bonne réponse. Quel choix garde les mêmes poids ?'));
   return;
  }
  const before=this.animalChecks();
  this.previousAnimalScores.set(before.map(result=>result.score));
  this.animalWeightChange.set(change);
  if(change)this.w.update(weights=>weights.map((weight,i)=>weight+change*animal.x[i]));
  const results=this.animalChecks();
  this.animalRegressions.set(results.flatMap((result,i)=>
   this.verifiedAnimals().includes(i)&&before[i].ok&&!result.ok
    ?[{kind:result.animal.kind,before:before[i].score,after:result.score}]:[]));
  this.animalTurnApplied.set(true);
  this.seen++;
  this.verifiedAnimals.update(verified=>verified.includes(animal.kind)?verified:[...verified,animal.kind]);
  let feedback=change>0?t('Le robot ajoute 1 point à chaque indice marqué « Oui ».')
   :change<0?t('Le robot retire 1 point à chaque indice marqué « Oui ».')
   :t('Le robot avait déjà la bonne réponse. Les poids restent les mêmes.');
  this.done.update(done=>({...done,3:this.verifiedAnimals().length===this.animals.length&&results.every(result=>result.ok)}));
  if(this.done()[3])feedback+=" "+t('Mission terminée !');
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
 private resetMultiTurn(){
  this.multiRevealed.set(false);
  this.multiHelp.set(-1);
  this.multiHinder.set(-1);
  this.multiCorrected.set(false);this.multiRegression.set(-1);
 }
 predictMulti(kind:number){
  if(this.multiRevealed())return;
  if(kind!==this.winning()){
   this.msg.set(t('Relis la ligne Total. Quel neurone a le plus de points ? En cas d’égalité, le premier à gauche gagne.'));
   return;
  }
  this.multiRevealed.set(true);
  const animal=this.animal();
  this.multiChecked.update(checked=>checked.includes(animal.kind)?checked:[...checked,animal.kind]);
  this.msg.set(kind===animal.kind?t('Bien vu ! Le robot a aussi reconnu l’animal.'):t('Bien vu, tu as prédit la réponse du robot. Elle est différente de l’animal montré.'));
 }
 correctMulti(){
  const target=this.animal().kind,winner=this.winning();
  if(!this.multiRevealed()||this.multiCorrected()||target===winner)return;
  if(this.multiHelp()<0||this.multiHinder()<0)return;
  if(this.multiHelp()!==target||this.multiHinder()!==winner){
   this.msg.set(t('Aide le neurone de l’animal illustré et freine le neurone qui a donné la mauvaise réponse.'));
   return;
  }
  const entries=this.animal().x;
  const before=this.scores(), previous=this.testResults();
  this.multi.update(models=>models.map((weights,i)=>weights.map((weight,j)=>weight+(Number(i===target)-Number(i===winner))*entries[j])));
  this.multiBias.update(points=>points.map((point,i)=>point+Number(i===target)-Number(i===winner)));
  this.multiCorrected.set(true);
  const lost=previous.find(r=>r.ok&&!this.multiChecks()[r.animal.kind].ok);
  if(lost)this.multiRegression.set(lost.animal.kind);
  this.msg.set(t('%1 passe de %2 à %3 points.',this.animals[target].name,before[target],this.scores()[target])+" "+t('%1 passe de %2 à %3 points.',this.animals[winner].name,before[winner],this.scores()[winner]));
 }
 fresh(){this.collectiveCurrent.set(null);this.mode.set(1);this.digitSaved.set(false);this.msg.set('');this.current.set(null);this.pixels.set(zeros(64));this.label.set(-1);}
 browse(offset:number){
  if(this.busy())return;
  const drawings=this.history(), index=this.at();
  const next=(index<0?drawings.length:index)+offset;
  if(next<0||next>=drawings.length)return;
  this.showDigit(drawings[next]);
 }
 showDigit(sample:Sample){
  if(this.busy())return;
  this.digitSaved.set(false);
  this.msg.set('');
  this.current.set(sample.id??null);
  this.pixels.set([...sample.pixels]);
  this.label.set(sample.digit);
 }
 reviewDigitError(){
  const sample=this.digitChecklist().incorrect[0];
  if(sample&&!this.busy())this.showDigit(sample);
 }
 digitKey(event:KeyboardEvent){
  const review=this.liveCollective()&&this.phase()===6;
  if(!this.active()||this.introVisible()||(this.teacher()&&!review)||(this.phase()!==5&&!review)||this.bonusOpen()||event.defaultPrevented||
   event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||
   (event.target instanceof HTMLElement&&event.target.closest('input,select,textarea,[contenteditable]')))return;
  if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
  event.preventDefault();
  if(review)this.browseCollective(event.key==='ArrowLeft'?-1:1);
  else this.browse(event.key==='ArrowLeft'?-1:1);
 }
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
 async editExample(del:boolean){if(this.busy()||!this.current()||(del&&!confirm(t('Supprimer ce dessin ?'))))return;
  if(this.previewPhase()){
   const id=this.current();
   const samples=this.state().samples;
   this.updatePreviewSamples(del?samples.filter(sample=>sample.id!==id&&sample.repeat_of!==id):
    samples.map(sample=>sample.id===id||sample.repeat_of===id?{...sample,digit:this.label()}:sample));
   if(del)this.fresh();
   this.msg.set(t('Neurone recalculé.'));return;
  }
  this.busy.set(true);try{await this.post('edit-example',{id:this.current(),digit:this.label(),delete:del});await this.refresh();if(del)this.fresh();this.msg.set(t('Neurone recalculé.'));}catch{this.msg.set(t('Modification non enregistrée.'));}finally{this.busy.set(false);}}
 async learnDigit(change:number){
  const original=this.savedDigit();
  if(this.busy()||this.digitSaved()||!this.hasDrawing()||this.label()<0||
   (original&&(this.label()!==original.digit||!change)))return;
  const expected=Number(this.digitExpected())-Number(this.isDigit());
  if(change!==expected){
   this.msg.set(expected>0?t('Le robot devrait dire « Oui ». Quel choix augmente le total ?')
    :expected<0?t('Le robot devrait dire « Non ». Quel choix fait baisser le total ?')
    :t('Le robot a déjà la bonne réponse. Quel choix garde les poids ?'));
   return;
  }
  if(this.previewPhase()){
   const sample={id:crypto.randomUUID(),group:this.group(),digit:this.label(),pixels:[...this.pixels()],test:false,repeat_of:original?.id};
   this.updatePreviewSamples([...this.state().samples,sample]);
   this.finishDigit(change,!!original);
   return;
  }
  this.busy.set(true);
  try{
   await this.post('train',{digit:this.label(),pixels:this.pixels(),correction:change,repeat_of:original?.id});
   this.finishDigit(change,!!original);
   await this.refresh();
   void this.report();
  }catch{
   await this.refresh().catch(()=>{});
   this.msg.set(this.digitSaved()?t('Dessin enregistré. Les nouveaux poids se synchronisent.'):t('Vérifie le nouveau score avant de réessayer.'));
  }finally{this.busy.set(false);}
 }
 private finishDigit(change:number, repeated:boolean){
  if(!repeated)this.seen++;
  this.digitSaved.set(!repeated);
  if(repeated){this.msg.set(t('Poids corrigés avec ce dessin.'));return;}
  this.msg.set(change>0?t('Dessin enregistré. Les cases coloriées gagnent 1 et le point de départ augmente de 1.')
   :change<0?t('Dessin enregistré. Les cases coloriées perdent 1 et le point de départ baisse de 1.')
   :t('Dessin enregistré. Le robot garde ses poids.'));
 }
 openCollective(open:boolean){
  this.liveCollective.set(open);
  this.collectiveLabel.set(-1);
  this.collectiveGroup.set(this.bonusNeurons()[0]?.group??0);
  this.fresh();
  if(open)afterNextRender(()=>{
   const heading=document.getElementById('collective-heading');
   heading?.focus({preventScroll:true});
   heading?.scrollIntoView({block:'start'});
  },{injector:this.injector});
 }
 async teachCollective(change:number|null){
  const neuron=this.collectiveNeuron(), digit=this.collectiveLabel();
  if(!this.canTeachCollective()||!neuron||digit<0||!this.hasDrawing()||this.busy())return;
  const all=change===null;
  const plan=all?this.collectivePlan():this.collectiveAnswers().filter(item=>item.group===neuron.group);
  const expected=plan.find(item=>item.group===neuron.group)?.change??0;
  if(!all&&change!==expected){
   this.msg.set(expected>0?t('Ce neurone devrait dire « Oui ». Il faut augmenter son total.')
    :expected<0?t('Ce neurone devrait dire « Non ». Il faut diminuer son total.')
    :t('Ce neurone répond déjà correctement. Choisissez 0.'));
   return;
  }
  let changed=plan.filter(item=>item.change).length;
  if(this.previewPhase()){
   this.state.update(state=>{
    const neurons={...state.neurons};
    for(const item of plan){
     const current=neurons[item.group];
     neurons[item.group]={...current,weights:current.weights.map((weight,i)=>weight+item.change*this.pixels()[i]),bias:current.bias+item.change};
    }
    return {...state,neurons};
   });
  }else if(all||change){
   this.busy.set(true);
   try{
    // The class has just seen and corrected this drawing: keep its answer visible.
    this.revealedFor.set(this.drawingKeyNow());
    const result=await this.post('collective-train',{all,group:neuron.group,digit,pixels:this.pixels(),correction:change});
    changed=result.changed;
    await this.refresh();
   }catch{
    await this.refresh().catch(()=>{});
    this.msg.set(t('Les poids ont peut-être changé. Vérifiez le score avant de réessayer.'));
    return;
   }finally{this.busy.set(false);}
  }
  this.msg.set(all?(changed?(changed===1?t('1 neurone corrigé. Regardez le nouveau classement.'):t('%1 neurones corrigés. Regardez le nouveau classement.',changed)):t('Tous les neurones présents répondent correctement à ce dessin.'))
   :change?t('Poids du neurone %1 mis à jour. Regardez le nouveau classement.',neuron.group)
   :t('Le neurone %1 garde ses poids.',neuron.group));
  await this.keepIfCorrect(digit);
 }
 // Once the robot reads a new drawing correctly, it joins the gallery on its own,
 // so the automatic correction keeps it right later on.
 // Choosing the digit once the answer is visible validates a drawing the robot already reads correctly.
 async chooseCollectiveLabel(digit:number){
  // A gallery drawing with the wrong digit: the new digit is saved for it everywhere.
  const shown=this.collectivePool().find(sample=>sample.id===this.collectiveCurrent());
  if(this.liveCollective()&&shown&&shown.digit!==digit){await this.relabelCollective(shown,digit);return;}
  this.collectiveLabel.set(digit);
  if(this.liveCollective()&&!this.answerHidden())await this.keepIfCorrect(digit);
 }
 private async relabelCollective(sample:Sample,digit:number){
  if(this.busy())return;
  this.busy.set(true);
  try{
   await this.post('edit-example',{id:sample.id,digit});
   this.collectiveLabel.set(digit);
   await this.refresh();
   this.msg.set(sample.group>=0?t('Chiffre corrigé : %1. Le neurone du groupe %2 est recalculé.',digit,sample.group):t('Chiffre corrigé : %1.',digit));
  }catch{this.msg.set(t('Modification non enregistrée.'));}finally{this.busy.set(false);}
 }
 private async keepIfCorrect(digit:number){
  if(this.previewPhase()||!this.canAddToGallery()||this.collectiveLabel()!==digit||this.ranking()[0]?.g!==digit)return;
  const key=this.drawingKey(digit,this.pixels());
  const known=this.collectivePool().find(sample=>this.drawingKey(sample.digit,sample.pixels)===key);
  if(known){this.collectiveCurrent.set(known.id??null);return;}
  const message=this.msg();
  if(await this.addToGallery([{digit,pixels:[...this.pixels()]}],false))this.msg.set((message?message+' ':'')+t('Dessin ajouté à la galerie.'));
 }
 participants(g:number){return this.state().participants.filter(p=>p.group===g);}
 // A neuron the class created in step 6 for a digit that no group holds.
 classMade(g:number){return !this.previewPhase()&&!!this.state().neurons[g]&&!this.state().participants.some(p=>p.group===g);}
 classMadeCount=computed(()=>this.groups.filter(g=>this.classMade(g)).length);
}
