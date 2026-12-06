import Phaser from 'phaser';
import { GARDEN } from '../../src/config/gardenConfig';
import { gardenEditionRegions } from './editions';
import { selectorLevelSlots, selectorMoveVertical } from './selectorFocus';
import { getDebugControlValue, fractionToControlValue, controlValueToFraction } from './debugControls';
import { safeAreaInsets } from '../../shared/safeArea';
import { ScrollList } from './ui/ScrollList';
import { roundedTexture } from '../workshop/ui/style';
import type { DeviceAction } from '../../shared/input/deviceInput';
import type { GardenPlayScene } from './GardenPlayScene';
import { PLANT_ILLUSTRATION_FRAME } from './plantAssets';
import { drawGardenStatsSidebar } from './gardenStatsSidebar';
import type { GardenAction } from './rules';
import advanceDayIcon from '../../images/garden/ui-icons/advance-day.png';
import cultivateIcon from '../../images/garden/ui-icons/cultivate.png';
import waterIcon from '../../images/garden/ui-icons/water.png';
import collectSeedsIcon from '../../images/garden/ui-icons/collect-seeds.png';
import { gardenIntegerFitScale, gardenDockLayout, gardenDockWidth, gardenQuestionLayout, gardenWorldControlsLayout, type DockRect, type GardenWorldControlsLayout } from './gardenDockLayout';

export interface GardenChoice {
  id: string;
  label: string;
  action?: () => void;
  slider?: {value:number;onChange:(value:number)=>void};
  tone?: 'good' | 'bad' | 'accent';
  muted?: boolean;
  pressed?: 'wilted' | 'focus';
  toggled?: boolean;
  swatch?: number;
  icon?: string;
  iconCaption?: string;
}
export interface GardenPanel {
  id: string;
  title: string;
  caption?: string;
  prompt?: string;
  body?: string;
  choices: GardenChoice[];
  studyGrid?: { rows: {label:string; choices: GardenChoice[]}[]; ranges: GardenChoice[]; cycling: GardenChoice };
  illustration?: string;
  status?: string[];
  onIllustration?: () => void;
  retryAnswer?: boolean;
  effect?: GardenAction;
  seedProgress?: number;
  seedCollected?: boolean;
  subtitle?: string;
  hero?: Array<{ texture: string; frame: string; label?: string }>;
  instruction?: string;
  plantName?: string;
  plantDetail?: string;
  stats?: string[];
  required?: boolean;
  hideClose?: boolean;
  onBack?: () => void;
}
export interface GardenHudInfo {
  name: string;
  day: number;
  area: string;
  detail?: string;
  action?: GardenChoice;
  navigation?: { questionId?: number; questionIds: readonly number[]; hasWilted: boolean; pulseWater: boolean;
    wiltedActive: boolean; focusActive: boolean };
}

const INK = '#ffedc0';
const DARK = 0x17352b;
const SHADOW = 0x10261f;
const GOLD = 0xe9b965;
const BODY = 'Trebuchet MS, Arial, sans-serif';
const HEAD = 'Georgia, serif';
const EFFECT_LABEL: Record<GardenAction, string> = {
  cultivate: 'Planted', replant: 'Planted', water: 'Watered',
};

const ICONS: Readonly<Record<string,string>> = {
  'main-menu':'settings', 'advance-day':'advance-day',
  cultivate:'cultivate', 'plant-seed':'collect-seeds', water:'water', redo:'redo',
  'nav-water':'water', 'nav-wilted':'nav-wilted', 'nav-focus':'nav-sparkle',
};
const ICON_ART = {
  'advance-day':advanceDayIcon, cultivate:cultivateIcon, water:waterIcon, 'collect-seeds':collectSeedsIcon,
};

export class GardenHudScene extends Phaser.Scene {
  private play!: GardenPlayScene;
  private layout!: Phaser.GameObjects.Container;
  private panel?: GardenPanel;
  private questionDock?: GardenPanel;
  private quizChoices?: GardenChoice[];
  private wateringPrevious?: string;
  private info?: GardenHudInfo;
  private focus = 0;
  private visibleChoices: Phaser.GameObjects.Rectangle[] = [];
  private columns=1;
  private lists: ScrollList[] = [];
  private banner?: Phaser.GameObjects.Container;
  private bannerTimer?: Phaser.Time.TimerEvent;
  private worldChromeObjects: Phaser.GameObjects.GameObject[] = [];
  private sliderDrag?: {pointerId:number;move:(x:number)=>void};
  private hudFocus=1;
  private navFocused=false;
  private selectorFocus=4;
  private selector?: { stage:'decades'|'questions'; points:number; decade?:number };
  get sliderDragging() { return this.sliderDrag !== undefined; }
  private startSlider(pointer:Phaser.Input.Pointer,move:(x:number)=>void) {
    if (this.sliderDrag) return;
    this.sliderDrag={pointerId:pointer.id,move};
    move(pointer.x);
  }
  private sliderMove(pointer:Phaser.Input.Pointer) {
    if (pointer.id===this.sliderDrag?.pointerId) this.sliderDrag.move(pointer.x);
  }
  private sliderEnd(pointer:Phaser.Input.Pointer) {
    // The map also handles pointerup and must still see the slider drag on this tick.
    const drag=this.sliderDrag;
    if (pointer.id===drag?.pointerId) {
      drag.move(pointer.x);
      this.time.delayedCall(0,()=>{if (this.sliderDrag===drag) this.sliderDrag=undefined;});
    }
  }


  constructor() { super('GardenHud'); }

  preload() {
    for (const [id,url] of Object.entries(ICON_ART)) {
      if (!this.textures.exists(`garden-icon:${id}`)) this.load.image(`garden-icon:${id}`,url);
    }
  }

  create(data: { play: GardenPlayScene }) {
    if (!this.textures.exists('garden-icon:settings')) {
      const menu=this.textures.createCanvas('garden-icon:settings',24,24)!;
      const ctx=menu.getContext();
      for (const y of [4,10,16]) {
        ctx.fillStyle='#a96d32';
        ctx.fillRect(3,y+1,18,4);
        ctx.fillStyle='#e9b965';
        ctx.fillRect(3,y,18,3);
        ctx.fillStyle='#ffedc0';
        ctx.fillRect(4,y,16,1);
      }
      menu.refresh();
    }
    if (!this.textures.exists('garden-icon:nav-sparkle')) {
      const sparkle=this.textures.createCanvas('garden-icon:nav-sparkle',32,32)!;
      const ctx=sparkle.getContext();
      ctx.fillStyle='#ffe3a0';ctx.beginPath();ctx.moveTo(16,1);ctx.lineTo(19,12);ctx.lineTo(31,16);ctx.lineTo(19,20);ctx.lineTo(16,31);ctx.lineTo(13,20);ctx.lineTo(1,16);ctx.lineTo(13,12);ctx.closePath();ctx.fill();
      ctx.fillStyle='#fff4cc';ctx.fillRect(15,4,2,24);ctx.fillRect(4,15,24,2);sparkle.refresh();
    }
    if (!this.textures.exists('garden-icon:redo')) {
      const redo=this.textures.createCanvas('garden-icon:redo',32,32)!;
      const ctx=redo.getContext();
      ctx.strokeStyle='#ffedc0';
      ctx.fillStyle=ctx.strokeStyle;
      ctx.lineWidth=3.5;
      ctx.lineCap='round';
      ctx.beginPath();
      ctx.arc(16,16,10,.2,Math.PI*1.84);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(28,7);ctx.lineTo(27,15);ctx.lineTo(19,12);ctx.closePath();ctx.fill();
      redo.refresh();
    }
    if (!this.textures.exists('garden-icon:nav-wilted')) {
      const wilted=this.textures.createCanvas('garden-icon:nav-wilted',32,32)!;
      const ctx=wilted.getContext();
      ctx.lineWidth=3;
      ctx.lineCap='round';
      ctx.strokeStyle='#e9cf96';
      ctx.beginPath();ctx.moveTo(13,27);ctx.quadraticCurveTo(6,6,15,7);ctx.quadraticCurveTo(21,7,22,13);ctx.stroke();
      ctx.fillStyle='#d9b779';
      ctx.beginPath();ctx.moveTo(19,9);ctx.quadraticCurveTo(31,10,25,27);ctx.quadraticCurveTo(15,21,19,9);ctx.fill();
      wilted.refresh();
    }
    this.play = data.play;
    this.panel = undefined;
    this.questionDock = undefined;
    this.quizChoices = undefined;
    this.info = undefined;
    this.focus = 0;
    this.hudFocus=1;
    this.navFocused=false;
    this.selector=undefined;
    this.layout = this.add.container();
    this.banner = undefined;
    this.bannerTimer = undefined;
    this.sliderDrag=undefined;
    this.input.on('pointermove',this.sliderMove,this);
    this.input.on('pointerup',this.sliderEnd,this);
    this.input.on('pointerupoutside',this.sliderEnd,this);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.draw, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.draw, this);
      this.input.off('pointermove',this.sliderMove,this);
      this.input.off('pointerup',this.sliderEnd,this);
      this.input.off('pointerupoutside',this.sliderEnd,this);
      this.sliderDrag=undefined;
      this.bannerTimer?.remove();
      this.lists.forEach(list=>list.destroy());
    });
    this.play.readyHud(this);
  }

  get modal() { return !!this.selector || (!!this.panel && !['tend','zone','feature'].includes(this.panel.id)); }
  get tending() { return this.panel?.id === 'tend' || this.panel?.id === 'zone' || this.panel?.id === 'feature'; }
  get plantPanelOpen() { return this.panel?.id === 'tend'; }
  get zonePanelOpen() { return this.panel?.id === 'zone'; }
  get featurePanelOpen() { return this.panel?.id === 'feature'; }

  setInfo(info: GardenHudInfo) {
    this.info = info;
    if (!this.panel || this.tending) this.draw();
  }

  show(panel: GardenPanel, retainFocus = false) {
    if (this.panel?.id === 'tend' || this.panel?.id === 'zone') this.questionDock = this.panel;
    this.quizChoices = panel.id === 'quiz' ? panel.choices : panel.id === 'answer' ? this.quizChoices : undefined;
    this.wateringPrevious = panel.effect === 'water' ? this.questionDock?.illustration : undefined;
    if (panel.id === 'tend' || panel.id === 'zone') this.questionDock = undefined;
    const previous = retainFocus ? this.selectedChoice()?.id : undefined;
    this.panel = panel;
    const study=panel.id==='study' || panel.id==='study-answer';
    this.play.setDockOpen(this.tending || study && !!this.questionDock || this.play.zoneActive());
    const choices = this.enabledChoices();
    this.focus = Math.max(0, choices.findIndex(choice => choice.id === previous));
    this.draw();
    if (panel.seedCollected) this.time.delayedCall(GARDEN.seedPipFillMs,()=>{
      panel.seedCollected=false;
      if (this.panel===panel) this.draw(false);
    });
    if (!retainFocus && panel.id !== 'answer' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.tweens.add({ targets: this.layout, alpha: { from: .74, to: 1 }, duration: 140, ease: 'Quad.Out' });
    }
  }

  close() {
    if (!this.panel) return;
    this.panel = undefined;
    this.questionDock = undefined;
    this.quizChoices = undefined;
    this.play.setDockOpen(false);
    this.draw();
  }

  handle(action: DeviceAction) {
    if (action === 'back' || action === 'menu') {
      if (this.panel?.required) return;
      if (this.panel?.onBack) this.panel.onBack();
      else this.close();
      return;
    }
    if (this.panel?.id==='answer' && action==='confirm') {
      if (this.panel.retryAnswer) this.selectedChoice()?.action?.();
      else this.panel.onBack?.();
      return;
    }
    const selected=this.selectedChoice();
    if (action === 'confirm') { selected?.action?.(); return; }
    if (selected?.slider && (action==='left' || action==='right')) {
      const delta=action==='left'?-GARDEN.volumeStep:GARDEN.volumeStep;
      this.setSliderValue(selected.slider,selected.slider.value+delta);
      this.draw(false);
      return;
    }
    if (!this.panel) return;
    const count = this.enabledChoices().length;
    if (!count) return;
    if (this.panel.studyGrid) {
      this.moveStudyFocus(action,this.panel.studyGrid);
      return;
    }
    if (this.panel.id==='quiz' && this.columns===2 && ['up','down','left','right'].includes(action)) {
      const col=this.focus%2, row=Math.floor(this.focus/2);
      const nextCol=action==='left'?Math.max(0,col-1):action==='right'?Math.min(1,col+1):col;
      const nextRow=action==='up'?Math.max(0,row-1):action==='down'?Math.min(1,row+1):row;
      this.focus=Math.min(count-1,nextRow*2+nextCol);
      this.draw(false);
      return;
    }
    let step = action==='up' ? -this.columns : action==='down' ? this.columns : action==='left' ? -1 : action==='right' ? 1 : 0;
    if (step) {
      this.focus = Phaser.Math.Clamp(this.focus + step, 0, count - 1);
      this.draw(false);
    }
  }

  private moveStudyFocus(action:DeviceAction,grid:NonNullable<GardenPanel['studyGrid']>) {
    const rows=[...grid.rows.map(row=>row.choices),grid.ranges,[grid.cycling]];
    const selected=this.selectedChoice();
    if (!selected) return;
    const row=rows.findIndex(choices=>choices.includes(selected));
    if (row<0) return;
    const horizontal=action==='left'?-1:action==='right'?1:0;
    const vertical=action==='up'?-1:action==='down'?1:0;
    if (!horizontal && !vertical) return;
    const column=rows[row].indexOf(selected);
    const nextRow=rows[Phaser.Math.Clamp(row+vertical,0,rows.length-1)];
    const aligned=Math.round((column+.5)*nextRow.length/rows[row].length-.5);
    const next=nextRow[Phaser.Math.Clamp(aligned+horizontal,0,nextRow.length-1)];
    this.focus=this.enabledChoices().indexOf(next);
    this.draw(false);
  }

  /** Called before normal world input; outside HUD focus, world and sidebar actions stay available. */
  handleNavigation(action:DeviceAction):boolean {
    if (this.selector) {
      if (action==='back'||action==='menu') { this.backFromSelector();return true; }
      if (action==='confirm') { this.activateSelectorFocus();return true; }
      if (action==='left') { this.moveSelectorFocus(-1);return true; }
      if (action==='right') { this.moveSelectorFocus(1);return true; }
      if (action==='up') { this.moveSelectorVertical(-1);return true; }
      if (action==='down') { this.moveSelectorVertical(1);return true; }
      return true;
    }
    if (this.panel && !this.tending) return false;
    if (action==='leftFace') { this.navFocused=!this.navFocused;this.hudFocus=1;this.draw();return true; }
    if (!this.navFocused) return false;
    if (action==='back'||action==='menu') { this.navFocused=false;this.draw();return true; }
    const controls=this.navigationChoices();
    if (action==='left') { this.hudFocus=(this.hudFocus+controls.length-1)%controls.length;this.draw();return true; }
    if (action==='right') { this.hudFocus=(this.hudFocus+1)%controls.length;this.draw();return true; }
    if (action==='confirm') { controls[this.hudFocus]?.action?.();return true; }
    return false;
  }

  notice(text: string,duration=3200) {
    this.banner?.destroy();
    this.bannerTimer?.remove();
    const { width, height } = this.scale;
    const mapWidth=width-gardenDockWidth(width,this.tending,safeAreaInsets().right,height);
    const font = width < 620 ? 16 : 23;
    const label = this.add.text(0,0,text,{ fontFamily: BODY, fontStyle:'bold',fontSize:font,color:INK,
      align:'center',wordWrap:{width:Math.min(width-48,720),useAdvancedWrap:true} }).setOrigin(.5);
    const backdrop = this.add.rectangle(0,0,label.width+34,label.height+22,DARK,.95).setStrokeStyle(2,GOLD,.8);
    const y = height < 360 ? height*.6 : height-104;
    this.banner = this.add.container(mapWidth/2,y,[backdrop,label]).setDepth(20).setName('garden-notice');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.tweens.add({targets:this.banner,alpha:{from:.2,to:1},y:{from:y+10,to:y},duration:180,ease:'Quad.Out'});
    }
    const current=this.banner;
    this.bannerTimer=this.time.delayedCall(duration,()=>{current.destroy();if(this.banner===current)this.banner=undefined;});
  }

  snapshot() {
    return { panel: this.panel?.id, choices: this.panel?.choices.map(({id,label,tone,muted,toggled,slider})=>({id,label,tone,muted,toggled,value:slider?.value})) ?? [],
      focused: this.selectedChoice()?.id, title: this.panel?.title, body: this.panel?.body,
      subtitle:this.panel?.subtitle,
      status: this.panel?.status ?? [] };
  }

  private enabledChoices() { return this.panel?.choices.filter(choice => choice.action || choice.slider) ?? []; }
  private selectedChoice() { return this.enabledChoices()[this.focus]; }

  private label(x: number,y: number, text: string, size:number, options:Partial<Phaser.Types.GameObjects.Text.TextStyle>={}) {
    const label=this.add.text(x,y,text,{fontFamily:BODY,fontSize:size,color:INK,...options}).setOrigin(.5);
    this.layout.add(label);
    return label;
  }

  private plate(x:number,y:number,w:number,h:number,color:number,stroke?:number,alpha=1) {
    const shadow=this.add.rectangle(x,y+4,w,h,SHADOW,.58);
    const object=this.add.rectangle(x,y,w,h,color,alpha);
    if (stroke !== undefined) object.setStrokeStyle(2,stroke);
    this.layout.add([shadow,object]);
    return object;
  }

  private control(x:number,y:number,w:number,h:number,choice:GardenChoice,size:number,selected=false) {
    const active=choice.pressed==='wilted'?{fill:0x255552,border:0x9cddd5}
      :choice.pressed==='focus'?{fill:0x684922,border:0xf7cc78}
      :choice.toggled?choice.tone==='bad'?{fill:0x78463d,border:0xf59979}:{fill:0x5b4b28,border:0xf7cc78}:undefined;
    const fill=active?.fill ?? (choice.muted?0x38453e:choice.tone==='good'?0x346744:choice.tone==='bad'?0x78463d:selected&&choice.toggled!==false?0x6b522d:choice.tone==='accent'?0x405b34:0x254535);
    const border=active?(selected?0xfff3cf:active.border)
      :choice.muted&&!selected?0x69756d:choice.tone==='good'?0x94d27a:choice.tone==='bad'?0xf59979:selected?0xffd481:0x739567;
    const offset=choice.toggled?2:0;
    const depth=choice.toggled?0:choice.toggled===false?5:3;
    const texture=roundedTexture(this,Math.max(1,Math.round(w)),Math.max(1,Math.round(h)),fill,{stroke:border,strokeW:2,radius:9,shadow:depth,gloss:false});
    this.layout.add(this.add.image(x,y+offset,texture));
    const face=this.add.rectangle(x,y,w,h,fill,0);
    this.layout.add(face);
    face.setName(choice.id);
    face.setData('label',choice.label);
    if (choice.toggled!==undefined) face.setData('pressed',choice.toggled);
    if (choice.id==='nav-wilted' || choice.id==='nav-focus') face.setData('pressed',!!active);
    const icon=choice.icon ?? ICONS[choice.id];
    if (icon) {
      const extent=Math.floor(Math.min(w,h)*(choice.iconCaption?.68:.88));
      const image=this.add.image(x,y+(choice.iconCaption?-h*.1:active?2:0),`garden-icon:${icon}`).setDisplaySize(extent,extent);
      this.layout.add(image);
      if (choice.iconCaption) this.label(x,y+h*.35,choice.iconCaption,Math.min(16,h*.23),{fontStyle:'bold'});
    } else {
      if (choice.swatch!==undefined) {
        const swatch=this.add.rectangle(x-w/2+20,y,15,15,choice.swatch).setStrokeStyle(1,0xffedc0,.85);
        this.layout.add(swatch);
      }
      const singleLine=choice.id==='nav-select';
      const label=this.label(choice.swatch===undefined?x:x+10,y+offset,choice.label,size,
        {color:choice.muted?'#c0c6bf':INK,fontStyle:'bold',align:'center',wordWrap:singleLine?undefined:
          {width:Math.max(1,w-(choice.id.startsWith('nav-')?4:choice.swatch===undefined?22:52)),useAdvancedWrap:true}});
      if (singleLine) {
        label.setName('nav-select-label');
        label.setScale(Math.min(1,Math.max(1,w-6)/label.width));
      }
    }
    if (choice.action) {
      face.setInteractive({useHandCursor:true});
      face.on('pointerover',()=>face.setStrokeStyle(3,0xffd481));
      face.on('pointerout',()=>face.setStrokeStyle(2,border));
      face.on('pointerup',(pointer:Phaser.Input.Pointer)=>{
        if (this.sliderDragging) return;
        const list=this.lists.find(item=>item.content.list.includes(face));
        if (!list || list.acceptsTap(pointer)) choice.action?.();
      });
    }
    return face;
  }

  private draw(animateEffect=true) {
    if (!this.layout?.active) return;
    this.tweens.killTweensOf(this.layout);
    this.layout.each((child:Phaser.GameObjects.GameObject)=>this.tweens.killTweensOf(child));
    this.layout.setAlpha(1);
    this.lists.forEach(list=>list.destroy());
    this.lists=[];
    this.layout.removeAll(true);
    this.sliderDrag=undefined;
    this.worldChromeObjects=[];
    this.visibleChoices=[];
    this.columns=1;
    const { width,height } = this.scale;
    const compact = width < 640 || height < 560;
    if (!this.panel) {
      const controls=this.drawMapHud(width,height);
      this.raiseWorldChrome();
      if (controls) this.drawNavigationControls(controls);
      if (this.selector) this.drawNavigationSelector(width,height,compact);
      return;
    }
    const panel=this.panel;
    if (panel.studyGrid) {
      this.drawStudyGrid(panel,panel.studyGrid,width,height);
      return;
    }
    if (panel.id==='tend' || panel.id==='zone' || panel.id==='feature') {
      const controls=this.drawMapHud(width,height);
      if (panel.id==='zone') this.drawZonePanel(panel,width,height);
      else if (panel.id==='feature') this.drawFeaturePanel(panel,width,height);
      else this.drawTendingPanel(panel,width,height,animateEffect);
      this.raiseWorldChrome();
      if (controls) this.drawNavigationControls(controls);
      if (this.selector) this.drawNavigationSelector(width,height,compact);
      return;
    }
    if (panel.id==='quiz' || panel.id==='answer') {
      if (this.questionDock?.id==='tend') this.drawTendingPanel(this.questionDock,width,height,false);
      this.drawQuestionOverlay(panel,width,height,animateEffect);
      return;
    }
    const margin=compact?12:32;
    const menu=panel.id==='world-menu';
    const studyAnswer=panel.id==='study-answer';
    const study=panel.id==='study' || studyAnswer;
    const dock=study?this.questionDock:undefined;
    const worldWidth=width-(dock?gardenDockWidth(width,true,safeAreaInsets().right,height):0);
    const totalWidth=Math.min(worldWidth-margin*2,menu?1060:study?980:760);
    const sideWidth=menu?Math.min(330,totalWidth*.46):0;
    const sideGap=menu?Math.min(18,totalWidth*.028):0;
    const w=totalWidth-sideWidth-sideGap;
    const padding=compact?14:28;
    const x=(worldWidth-totalWidth+w)/2;
    const actionWidth=w-padding*2;
    const topText=(panel.caption?1:0);
    const clipHeight=height-2*margin;
    const title=study?undefined:this.label(x,0,panel.title,compact?29:54,{fontFamily:HEAD,fontStyle:'bold',align:'center',
      wordWrap:{width:actionWidth-(!compact?46:16),useAdvancedWrap:true}});
    const prompt=panel.prompt?this.label(x,0,panel.prompt,compact?24:44,{fontFamily:HEAD,fontStyle:'bold',align:'center',
      wordWrap:{width:actionWidth-12,useAdvancedWrap:true}}).setName('question-prompt'):undefined;
    const answerSize=compact?25:48;
    const sections=[panel.body].filter((section):section is string=>!!section).map(text=>this.label(x,0,text,studyAnswer?answerSize:compact?15:24,
      {align:'center',lineSpacing:2,wordWrap:{width:actionWidth-12,useAdvancedWrap:true}}));
    const dividerGap=studyAnswer?14:0;
    const baseHeader=padding+(title?title.height+9:0)+(prompt?prompt.height+9:0)+topText*(compact?24:35)+3+dividerGap;
    const gap=compact?6:9;
    const size=compact?17:30;
    const minHeight=compact?45:58;
    if (studyAnswer && sections[0]) {
      const answer=sections[0].setName('study-answer-text');
      const available=Math.max(1,clipHeight-baseHeader-padding-minHeight-gap-9);
      let font=answerSize;
      while (answer.height>available && font>14) answer.setFontSize(--font);
    }
    const header=baseHeader+sections.reduce((sum,line)=>sum+line.height+9,0);
    const probe=this.add.text(0,0,'',{fontFamily:BODY,fontStyle:'bold',wordWrap:{width:actionWidth-22,useAdvancedWrap:true}}).setVisible(false);
    const heights=()=>{
      probe.setFontSize(size);
      return panel.choices.map(choice=>choice.slider?minHeight+14:Math.max(minHeight,probe.setText(choice.label).height+12));
    };
    const rows=heights();
    const sum=(start:number,end:number)=>rows.slice(start,end).reduce((total,row)=>total+row+gap,0);
    probe.destroy();
    const enabled=this.selectedChoice();
    const selectedIndex=enabled ? panel.choices.indexOf(enabled) : 0;
    const pageRoom=clipHeight-header-padding;
    const room=Math.max(minHeight,pageRoom);
    const listHeight=Math.min(room,sum(0,rows.length));
    const h=Math.min(clipHeight,header+listHeight+padding);
    const top=(height-h)/2;
    const dim=this.add.rectangle(worldWidth/2,height/2,worldWidth,height,0x101e18,.71).setInteractive();
    this.layout.addAt(dim,0);
    const studyTap=(pointer:Phaser.Input.Pointer)=>{
      if (pointer.getDistance()<8) panel.choices[0]?.action?.();
    };
    if (study) dim.on('pointerup',studyTap);
    const tray=this.plate(x,height/2,w,h,DARK,GOLD);
    const underside=this.layout.getAt(this.layout.length-2);
    this.layout.moveTo(underside,1); this.layout.moveTo(tray,2);
    if (menu) {
      const sideHeight=Math.min(clipHeight,420);
      const sidebar=this.add.container().setName('garden-statistics');
      this.layout.add(sidebar);
      drawGardenStatsSidebar(this,sidebar,this.play.statistics(),
        {x:x+w/2+sideGap,y:(height-sideHeight)/2,width:sideWidth,height:sideHeight}, gardenEditionRegions(this.play.edition));
    }
    let cursor=top+padding;
    if (panel.caption) {
      this.label(x,cursor+(compact?10:15),panel.caption,compact?12:18,{color:'#f7cf84',fontStyle:'bold',align:'center'})
        .setName('question-caption');
      cursor+=compact?24:35;
    }
    if (title) { title.setY(cursor+title.height/2);cursor+=title.height+9; }
    if (prompt) { prompt.setY(cursor+prompt.height/2);cursor+=prompt.height+9; }
    if (studyAnswer) {
      this.layout.add(this.add.rectangle(x,cursor+dividerGap/2,actionWidth-12,2,GOLD,.8).setName('study-answer-divider'));
      cursor+=dividerGap;
    }
    for (const line of sections) { line.setY(cursor+line.height/2);cursor+=line.height+9; }
    cursor+=3;
    if (!study && !panel.required && !panel.hideClose) this.control(x+w/2-25,top+23,compact?40:46,compact?39:43,
      {id:'close',label:'×',action:()=>panel.onBack?panel.onBack():this.close()},compact?24:27);
    const list=new ScrollList(this,{x:x-actionWidth/2,y:cursor,width:actionWidth,height:Math.max(1,listHeight),contentHeight:sum(0,rows.length)});
    this.lists.push(list);
    let rowY=0;
    panel.choices.forEach((choice,i)=>{
      const start=this.layout.length;
      if (choice.slider) {
        this.volumeSlider(list,choice.label,choice.id,choice.slider,rowY,rows[i],actionWidth-12,size,choice===enabled);
      } else {
        const face=this.control(actionWidth/2,rowY+rows[i]/2,actionWidth-12,rows[i],choice,size,choice===enabled);
        this.visibleChoices.push(face);
      }
      while(this.layout.length>start) list.content.add(this.layout.getAt(start));
      if(i===selectedIndex) list.scrollIntoView(rowY,rows[i]);
      rowY+=rows[i]+gap;
    });
    if (dock) {
      if (dock.id==='zone') this.drawZonePanel(dock,width,height);
      else this.drawTendingPanel(dock,width,height,false);
      const dockWidth=width-worldWidth;
      this.layout.add(this.add.rectangle(worldWidth+dockWidth/2,height/2,dockWidth,height,0,0)
        .setInteractive().on('pointerup',studyTap));
    }
  }

  private setSliderValue(slider:NonNullable<GardenChoice['slider']>,value:number) {
    const level=Phaser.Math.Clamp(Math.round(value),0,100);
    if (slider.value===level) return;
    slider.value=level;
    slider.onChange(level);
  }

  private volumeSlider(list:ScrollList,label:string,id:string,slider:NonNullable<GardenChoice['slider']>,
    rowY:number,height:number,width:number,font:number,selected:boolean) {
    const inset=18;
    const left=6+inset;
    const trackWidth=width-2*inset;
    const center=left+trackWidth/2;
    const trackY=rowY+height*.71;
    this.plate(center,rowY+height/2,width,height,0x203e31,selected?GOLD:0x739567);
    this.label(left,rowY+height*.27,label,font,{fontStyle:'bold'}).setOrigin(0,.5);
    const format=()=>slider.value===0?'Muted':`${slider.value}%`;
    const readout=this.label(left+trackWidth,rowY+height*.27,format(),font).setOrigin(1,.5);
    const thumbX=()=>left+trackWidth*slider.value/100;
    const track=this.add.rectangle(center,trackY,trackWidth,5,SHADOW).setName(id);
    const fill=this.add.rectangle(left,trackY,thumbX()-left,5,GOLD).setOrigin(0,.5);
    const knob=this.add.circle(thumbX(),trackY,8,GOLD);
    const hit=this.add.rectangle(center,trackY,width,height*.54,0,0).setInteractive({useHandCursor:true});
    this.layout.add([track,fill,knob,hit]);
    hit.on('pointerdown',(pointer:Phaser.Input.Pointer,_x:number,_y:number,event:Phaser.Types.Input.EventData)=>{
      if (pointer.button!==0 || pointer.y<list.options.y || pointer.y>list.options.y+list.options.height) return;
      event.stopPropagation();
      this.startSlider(pointer,x=>{
        this.setSliderValue(slider,100*(x-list.content.x-left)/trackWidth);
        fill.setSize(thumbX()-left,5);
        knob.x=thumbX();
        readout.setText(format());
      });
    });
  }

  private drawStudyGrid(panel:GardenPanel,grid:NonNullable<GardenPanel['studyGrid']>,width:number,height:number) {
    const inset=safeAreaInsets();
    const x=(width+inset.left-inset.right)/2;
    const y=(height+inset.top-inset.bottom)/2;
    const paneWidth=Math.min(720,width-inset.left-inset.right-24);
    const rowHeight=Math.min(66,(height-inset.top-inset.bottom-24)/7.8);
    const padding=rowHeight*.28, gap=rowHeight*.14;
    const titleHeight=rowHeight*.95, columnHeight=rowHeight*.55;
    const paneHeight=padding*2+titleHeight+columnHeight+rowHeight*(grid.rows.length+2)+gap*(grid.rows.length+2);
    const top=y-paneHeight/2, left=x-paneWidth/2;
    const labelWidth=(paneWidth-padding*2)*.31;
    const controlLeft=left+padding+labelWidth;
    const controlWidth=paneWidth-padding*2-labelWidth;
    const font=Math.min(24,rowHeight*.41,labelWidth*.17);
    const closeSize=Math.min(44,rowHeight*.84);
    this.layout.add(this.add.rectangle(width/2,height/2,width,height,0x101e18,.71).setInteractive());
    this.plate(x,y,paneWidth,paneHeight,DARK,GOLD);
    this.label(x,top+padding+titleHeight/2,panel.title,Math.min(42,rowHeight*.68),{fontFamily:HEAD,fontStyle:'bold'});
    this.dockClose(panel,{x:left+paneWidth-padding-closeSize/2,y:top+padding+closeSize/2,size:closeSize});
    const headings=top+padding+titleHeight+columnHeight/2;
    const rowStart=headings+columnHeight/2+gap+rowHeight/2;
    const label=(text:string,at:number)=>this.label(left+padding+labelWidth/2,at,text,font,{fontStyle:'bold'});
    const buttons=(choices:GardenChoice[],at:number)=>{
      const cellWidth=controlWidth/choices.length;
      choices.forEach((choice,index)=>this.control(controlLeft+(index+.5)*cellWidth,at,cellWidth-gap,rowHeight,
        choice,font,choice===this.selectedChoice()));
    };
    if (grid.rows.length) this.label(controlLeft+controlWidth*.25,headings,'Focus',font,{fontStyle:'bold',color:'#f7cf84'});
    if (grid.rows.length) this.label(controlLeft+controlWidth*.75,headings,'Disable',font,{fontStyle:'bold',color:'#f7cf84'});
    grid.rows.forEach((row,index)=>{
      const at=rowStart+index*(rowHeight+gap);
      label(row.label,at);
      buttons(row.choices,at);
    });
    const rangeY=rowStart+grid.rows.length*(rowHeight+gap);
    label('Focus Range',rangeY);
    buttons(grid.ranges,rangeY);
    const cyclingY=rangeY+rowHeight+gap;
    label('Cycling',cyclingY);
    buttons([grid.cycling],cyclingY);
  }

  private dockLabel(area:DockRect,text:string,size:number,style:Partial<Phaser.Types.GameObjects.Text.TextStyle>={}) {
    const label=this.label(area.x+area.w/2,area.y+area.h/2,text,Math.floor(size),{
      align:'center',wordWrap:{width:Math.max(1,area.w),useAdvancedWrap:true},...style,
    });
    while ((label.height>area.h || label.width>area.w) && size>10) label.setFontSize(Math.floor(--size));
    return label;
  }

  private dockHeading(g:ReturnType<typeof gardenDockLayout>,title:string,size:number) {
    const right=g.close.x-g.close.size/2-6;
    const width=Math.max(1,Math.min(g.header.w,right-g.header.x));
    this.dockLabel({...g.header,w:width},title,size,{fontFamily:HEAD,fontStyle:'bold'}).setName('dock-title');
  }

  private zoneHeading(g:ReturnType<typeof gardenDockLayout>,title:string,size:number) {
    const {header,close}=g;
    const center=header.x+header.w/2;
    const besideClose=2*Math.max(1,close.x-close.size/2-center-6);
    const closeBottom=close.y+close.size/2+4;
    let fits=true;
    const wrap=(text:string,label:Phaser.GameObjects.Text)=>{
      const lineHeight=label.style.getTextMetrics().fontSize+label.lineSpacing;
      const lines:string[]=[];
      const width=()=>header.y+lines.length*lineHeight<closeBottom?besideClose:header.w;
      const measure=(line:string)=>label.context.measureText(line).width;
      let line='';
      fits=true;
      for (const word of text.split(' ')) {
        const next=line?`${line} ${word}`:word;
        if (line && measure(next)>width()) {
          lines.push(line);
          line=word;
        } else {
          line=next;
        }
        if (measure(line)>width()) fits=false;
      }
      return [...lines,line];
    };
    let fontSize=Math.floor(size);
    const heading=this.label(center,header.y,title,fontSize,{
      fontFamily:HEAD,fontStyle:'bold',align:'center',wordWrap:{callback:wrap},
    }).setOrigin(.5,0).setName('dock-title');
    while ((!fits || heading.height>header.h*1.55) && fontSize>10) heading.setFontSize(--fontSize);
    return heading;
  }

  private drawTendingPanel(panel:GardenPanel,width:number,height:number,animateEffect:boolean) {
    const inset=safeAreaInsets();
    const g=gardenDockLayout(width,height,inset.right,inset.top,inset.bottom);
    this.plate(g.dock.x+g.dock.w/2,height/2,g.dock.w,height,DARK,GOLD).setInteractive();
    const headerCenter=g.header.x+g.header.w/2;
    const titleWidth=2*Math.max(1,g.close.x-g.close.size/2-6-headerCenter);
    const title=this.dockLabel({x:headerCenter-titleWidth/2,y:g.header.y,w:titleWidth,h:g.header.h*.62},
      panel.title,Math.min(42,height*.055),{fontFamily:HEAD,fontStyle:'bold',wordWrap:undefined});
    title.setOrigin(.5,0).setY(g.header.y).setName('dock-title');
    if (panel.subtitle) {
      const topicY=g.header.y+title.height+2;
      this.dockLabel({...g.header,y:topicY,h:Math.max(1,g.header.y+g.header.h-topicY)},
        panel.subtitle,Math.min(22,parseFloat(String(title.style.fontSize))*.72),{color:'#f7cf84'}).setName('dock-topic');
    }
    this.dockClose(panel,g.close);
    const summary=g.summary;
    const nameH=summary.h*.46, detailH=summary.h-nameH;
    if (panel.plantName) this.dockLabel({...summary,h:nameH},panel.plantName,Math.min(30,height*.051),{
      fontStyle:'bold',color:'#f7cf84',
    });
    if (panel.plantDetail) this.dockLabel({...summary,y:summary.y+nameH,h:detailH},panel.plantDetail,Math.min(23,height*.042));
    const lineH=Math.min(28,height*.056);
    const messages=[
      ...(panel.body?[{text:panel.body,style:{}}]:[]),
      ...(panel.status ?? []).map(text=>({text,style:{fontStyle:'bold',color:'#ff6258',stroke:'#301c19',strokeThickness:3}})),
      ...(panel.effect?[{text:EFFECT_LABEL[panel.effect],style:{fontStyle:'bold'}}]:[]),
    ];
    const messageBottom=g.instruction.y+g.instruction.h;
    const messageTop=messageBottom-3*lineH;
    messages.forEach(({text,style},index)=>this.dockLabel({
      ...g.instruction,y:messageBottom-(messages.length-index)*lineH,h:lineH,
    },text,Math.min(21,height*.039),style));

    const art={...g.artwork,h:Math.max(1,Math.min(g.artwork.h,messageTop-g.artwork.y-4))};
    if (panel.illustration && this.textures.exists(panel.illustration)) {
      const image=this.add.image(0,0,panel.illustration,PLANT_ILLUSTRATION_FRAME).setName('plant-illustration');
      const placeImage=(texture:string)=>{
        image.setTexture(texture,PLANT_ILLUSTRATION_FRAME);
        // Fit the common drawing canvas. The frame bounds crop transparency differently for each plant stage.
        const {width,height:sourceH}=image.frame.source;
        const fit=Math.min(art.w/width,art.h/sourceH);
        const scale=height<600 || fit<1 ? fit : gardenIntegerFitScale(width,sourceH,art.w,art.h);
        const offsetX=image.frame.cutX+image.width/2-width/2;
        const offsetY=image.frame.cutY+image.height/2-sourceH/2;
        image.setPosition(art.x+art.w/2+offsetX*scale,art.y+art.h/2+offsetY*scale).setScale(scale);
      };
      placeImage(panel.illustration);
      if (panel.onIllustration && this.panel===panel && panel.id==='tend') {
        image.setInteractive({useHandCursor:true}).on('pointerup',()=>panel.onIllustration?.());
      }
      this.layout.add(image);
      if (panel.effect==='water' && animateEffect) this.sprinkleIllustration(image,panel.illustration,art,placeImage);
      else if (panel.effect && animateEffect) this.popIllustration(image);
    }
    const replant=panel.choices.find(choice=>choice.id==='plant-seed');
    const contextual=panel.choices.find(choice=>['redo','cultivate','water'].includes(choice.id));
    const {replant:left,contextual:right}=g.actions;
    const hasPips=panel.seedProgress!==undefined;
    const pipSpan=Math.min(56,g.header.w*.25);
    const actionWidth=hasPips ? Math.max(1,Math.min(left.width ?? left.size,(g.header.w-pipSpan-12)/2)) : left.width;
    const buttonLeft={...left,x:g.header.x+(actionWidth ?? left.size)/2,width:actionWidth};
    const buttonRight={...right,x:g.header.x+g.header.w-(actionWidth ?? right.size)/2,width:actionWidth};
    if (replant) this.fixedAction(replant,buttonLeft,height);
    if (contextual) this.fixedAction(contextual,buttonRight,height);

    if (panel.seedProgress!==undefined) {
      const count=GARDEN.matureWateringsForSeed;
      const filled=panel.seedCollected?count:panel.seedProgress;
      const size=Math.min(14,pipSpan/count);
      const center=g.header.x+g.header.w/2;
      for (let index=0;index<count;index++) {
        const full=index<filled;
        const x=center+(index-(count-1)/2)*pipSpan/count;
        this.layout.add(this.add.ellipse(x,left.y,size*.68,size,full?0xf3c977:0x647168)
          .setAngle(30).setStrokeStyle(1,full?0xffe6a3:0x97a395)
          .setName(`seed-pip:${index}`).setData('filled',full));
      }
    }
    if (height>=600) {
      const dev=panel.choices.filter(choice=>choice.id.startsWith('dev-plant-'));
      const gap=g.actions.contextual.x-g.actions.replant.x-(g.actions.replant.width ?? 0);
      const size=Math.min(g.actions.replant.size*.58,gap/2-5);
      dev.forEach((choice,index)=>{
        const x=(g.actions.contextual.x+g.actions.replant.x)/2+(index===0?-1:1)*(size/2+3);
        const y=g.actions.replant.y-(hasPips ? (g.actions.replant.size+size)/2+4 : 0);
        this.control(x,y,size,size,{...choice,label:index===0?'+':'?'},size*.58,choice===this.selectedChoice());
      });
    }
  }

  private drawZonePanel(panel:GardenPanel,width:number,height:number) {
    const inset=safeAreaInsets();
    const g=gardenDockLayout(width,height,inset.right,inset.top,inset.bottom);
    this.plate(g.dock.x+g.dock.w/2,height/2,g.dock.w,height,DARK,GOLD).setInteractive();
    const heading=this.zoneHeading(g,panel.title,Math.min(44,height*.055));
    this.dockClose(panel,g.close);

    const stats=panel.stats ?? [];
    const headingExtra=Math.max(0,heading.height+6-g.header.h);
    const summaryExtra=height<600?height*.045:0;
    const summary={...g.summary,y:g.summary.y+headingExtra};
    const rowH=(g.summary.h+summaryExtra)/(stats.length+1);
    if (panel.subtitle) this.dockLabel({...summary,h:rowH},panel.subtitle,Math.min(29,height*.044),{
      fontStyle:'bold',color:'#f7cf84',
    });
    stats.forEach((text,index)=>this.dockLabel({...summary,y:summary.y+rowH*(index+1),h:rowH},text,Math.min(23,height*.038)));

    const artwork={...g.artwork,y:g.artwork.y+summaryExtra+headingExtra,h:g.artwork.h-summaryExtra-headingExtra+g.instruction.h*.7};
    const columnW=artwork.w/3;
    const nameH=Math.min(46,height*.094);
    const size=Math.min(columnW*.93,(artwork.h-nameH)*.92);
    for (const [index,item] of (panel.hero ?? []).entries()) {
      const x=artwork.x+index*columnW;
      const center=x+columnW/2;
      const y=artwork.y+(artwork.h-nameH)/2;
      const image=this.add.image(center,y,item.texture,item.frame);
      image.setScale(size/Math.max(image.width,image.height));
      this.layout.add(image);
      if (item.label) this.dockLabel({x:x+2,y:y+size/2+3,w:columnW-4,h:nameH},item.label,
        Math.min(22,height*.043),{fontStyle:'bold',color:'#f7cf84',
          wordWrap:{width:Math.max(1,columnW-4),useAdvancedWrap:false}});
    }

    const instruction={...g.instruction,y:g.instruction.y+g.instruction.h*.5,h:g.instruction.h+g.actions.replant.size*.5};
    this.dockLabel(instruction,panel.instruction ?? 'Select a plant tile to tend it.',Math.min(30,height*.048),{fontStyle:'bold'});
  }

  private drawFeaturePanel(panel:GardenPanel,width:number,height:number) {
    const inset=safeAreaInsets();
    const g=gardenDockLayout(width,height,inset.right,inset.top,inset.bottom);
    this.plate(g.dock.x+g.dock.w/2,height/2,g.dock.w,height,DARK,GOLD).setInteractive();
    this.dockHeading(g,panel.title,Math.min(44,height*.054));
    this.dockClose(panel,g.close);
    if (panel.subtitle) this.dockLabel(g.summary,panel.subtitle,Math.min(29,height*.045),{
      fontStyle:'bold',color:panel.subtitle==='Locked'?'#ff6258':'#9ddd82',
      stroke:'#301c19',strokeThickness:3,
    });
    if (panel.illustration && this.textures.exists(panel.illustration)) {
      const artH=g.instruction.y-g.artwork.y;
      const image=this.add.image(g.artwork.x+g.artwork.w/2,g.artwork.y+artH/2,panel.illustration).setName('feature-illustration');
      image.setScale(Math.min(g.artwork.w/image.width,artH/image.height));
      this.layout.add(image);
    }
    if (panel.body) this.dockLabel(g.instruction,panel.body,Math.min(24,height*.042));
    const action=panel.choices[0];
    if (action) {
      const w=Math.min(g.dock.w*.9,Math.max(135,height*.23));
      this.fixedAction(action,{x:g.header.x+g.header.w-w/2,y:g.actions.contextual.y,size:g.actions.contextual.size,width:w},height);
    }
  }

  private dockClose(panel:GardenPanel,point:{x:number;y:number;size:number}) {
    this.control(point.x,point.y,point.size,point.size,{id:'close',label:'X',action:()=>panel.onBack?panel.onBack():this.close()},Math.min(30,point.size*.36));
  }

  private drawQuestionOverlay(panel:GardenPanel,width:number,height:number,animateEffect:boolean) {
    const review=panel.id==='answer';
    const choices=this.quizChoices ?? panel.choices;
    const inset=safeAreaInsets();
    const dock=gardenDockWidth(width,true,inset.right,height);
    const worldW=width-dock;
    const pad=Math.max(18,Math.min(48,height*.035));
    const questionParts=[
      panel.caption ? {text:panel.caption,field:'caption'} : undefined,
      panel.prompt ? {text:panel.prompt,field:'prompt'} : undefined,
      panel.body ? {text:panel.body,field:'body'} : undefined,
    ].filter((part):part is {text:string;field:string}=>!!part);
    const questionSize=(field:string)=>field==='prompt'?Math.min(46,height*.048):Math.min(29,height*.03);
    const questionStyle=(field:string)=>({
      fontFamily:field==='prompt'?HEAD:BODY,
      fontStyle:'bold' as const,
      color:field==='caption'?'#f7cf84':INK,
      align:'center' as const,
      lineSpacing:3,
    });
    const qProbe=this.add.text(0,0,'',{fontFamily:BODY,fontSize:1,fontStyle:'bold',
      wordWrap:{width:Math.max(1,worldW-pad*2),useAdvancedWrap:true},align:'center',lineSpacing:3}).setVisible(false);
    const answerProbe=this.add.text(0,0,'',{fontFamily:BODY,fontSize:1,fontStyle:'bold',
      wordWrap:{width:1,useAdvancedWrap:true},align:'center',lineSpacing:2}).setVisible(false);
    let questionSizes=questionParts.map(part=>questionSize(part.field));
    let answerSize=Math.min(40,height*.045);
    let questionHeights:number[]=[];
    let answerHeights:number[]=[];
    let questionH=0;
    let g=gardenQuestionLayout(width,height,dock,1,[1,1,1,1],inset.left,inset.top,0,inset.bottom);
    const measure=()=>{
      questionHeights=questionParts.map((part,index)=>{
        const style=questionStyle(part.field);
        qProbe.setStyle({...style,fontFamily:style.fontFamily,fontSize:questionSizes[index],
          wordWrap:{width:g.question.w-pad,useAdvancedWrap:true}});
        return qProbe.setText(part.text).height;
      });
      questionH=questionHeights.reduce((sum,value)=>sum+value,0)+Math.max(0,questionParts.length-1)*8;
      answerHeights=choices.map((choice,index)=>{
        answerProbe.setStyle({fontFamily:BODY,fontSize:answerSize,fontStyle:'bold',align:'center',lineSpacing:2,
          wordWrap:{width:Math.max(1,g.answers[index].w-22),useAdvancedWrap:true}});
        return Math.max(height*.18,answerProbe.setText(choice.label).height+Math.min(24,height*.055));
      });
      g=gardenQuestionLayout(width,height,dock,questionH,answerHeights,inset.left,inset.top,0,inset.bottom);
    };
    measure();
    while(questionH>g.question.h && questionSizes.some(size=>size>12)) {
      questionSizes=questionSizes.map(size=>Math.max(12,size-1));
      measure();
    }
    while(choices.some((choice,index)=>{
      answerProbe.setStyle({fontFamily:BODY,fontSize:answerSize,fontStyle:'bold',align:'center',lineSpacing:2,
        wordWrap:{width:Math.max(1,g.answers[index].w-22),useAdvancedWrap:true}});
      return answerProbe.setText(choice.label).height+Math.min(20,height*.05)>g.answers[index].h;
    }) && answerSize>14) {
      answerSize--;
      measure();
    }
    qProbe.destroy();answerProbe.destroy();
    const shield=this.add.rectangle(width/2,height/2,width,height,0x101e18,0).setInteractive();
    this.layout.add(shield);
    if (review) shield.on('pointerup',()=>panel.onBack?.());
    const worldShade=this.add.rectangle(g.world.x+g.world.w/2,g.world.y+g.world.h/2,g.world.w,g.world.h,0x101e18,.84);
    this.layout.add(worldShade);
    this.dockClose(panel,gardenDockLayout(width,height,inset.right,inset.top,inset.bottom).close);
    const prompt=this.add.rectangle(g.question.x+g.question.w/2,g.question.y+g.question.h/2,g.question.w,g.question.h,DARK,.94)
      .setStrokeStyle(3,GOLD,.95);
    this.layout.add(prompt);
    let y=g.question.y+Math.max(0,(g.question.h-questionH)/2);
    questionParts.forEach((part,index)=>{
      const style=questionStyle(part.field);
      this.label(g.question.x+g.question.w/2,y+questionHeights[index]/2,part.text,questionSizes[index],{
        fontFamily:style.fontFamily,fontStyle:style.fontStyle,color:style.color,align:style.align,
        wordWrap:{width:g.question.w-pad,useAdvancedWrap:true},lineSpacing:style.lineSpacing}).setName(`question-${part.field}`);
      y+=questionHeights[index]+8;
    });
    if (review && panel.choices[0]) {
      const correct=panel.choices[0];
      const start=g.answers[Math.max(0,choices.findIndex(choice=>choice.id===correct.id))];
      const first=g.answers[0], last=g.answers[3];
      const bounds={x:first.x,y:first.y,w:last.x+last.w-first.x,h:last.y+last.h-first.y};
      const x=bounds.x+bounds.w/2, y=bounds.y+bounds.h/2;
      const group=this.add.container(x,y);
      const index=this.layout.length;
      this.control(0,0,bounds.w,bounds.h,{...correct,action:panel.retryAnswer?correct.action:undefined,tone:'good'},
        Math.min(answerSize*1.45,height*.06));
      while (this.layout.length>index) group.add(this.layout.getAt(index));
      this.layout.add(group);
      if (animateEffect && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        group.setPosition(start.x+start.w/2,start.y+start.h/2).setScale(start.w/bounds.w,start.h/bounds.h);
        this.tweens.add({targets:group,x,y,scaleX:1,scaleY:1,duration:320,ease:'Cubic.Out'});
      }
      return;
    }
    this.columns=2;
    panel.choices.forEach((choice,index)=>{
      const rect=g.answers[index];
      this.visibleChoices.push(this.control(rect.x+rect.w/2,rect.y+rect.h/2,rect.w,rect.h,choice,
        answerSize,choice===this.selectedChoice()));
    });
  }

  private fixedAction(choice:GardenChoice,point:{x:number;y:number;size:number;width?:number},height:number,iconCaption?:string) {
    const w=point.width ?? point.size*1.65;
    this.visibleChoices.push(this.control(point.x,point.y,w,point.size,{...choice,iconCaption},Math.min(28,height*.044),choice===this.selectedChoice()));
  }
  private sprinkleIllustration(image:Phaser.GameObjects.Image,updated:string,area:DockRect,placeImage:(texture:string)=>void) {
    const previous=this.wateringPrevious;
    this.wateringPrevious=undefined;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (previous && this.textures.exists(previous)) placeImage(previous);
    const cfg=GARDEN.wateringSprinkle;
    for (let i=0;i<cfg.dropCount;i++) {
      const x=area.x+area.w*(.18+((i*37)%65)/100);
      const y=area.y+area.h*(.06+((i*23)%50)/100);
      const drop=this.add.rectangle(Math.round(x),Math.round(y),cfg.dropSize,cfg.dropSize*2,
        i%2 ? 0xb3d9d2 : 0xd4eddb).setName('watering-drop');
      this.layout.add(drop);
      this.tweens.add({targets:drop,y:y+area.h*cfg.fallFraction,alpha:{from:1,to:0},
        duration:cfg.durationMs,delay:(i%4)*cfg.durationMs*.05,onComplete:()=>drop.destroy()});
    }
    this.tweens.add({targets:image,alpha:1,duration:cfg.durationMs*cfg.swapFraction,
      onComplete:()=>{
        if (!image.active) return;
        placeImage(updated);
      }});
  }

  private popIllustration(illustration:Phaser.GameObjects.Image) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.tweens.add({targets:illustration,alpha:{from:.65,to:1},duration:360,ease:'Quad.Out'});
  }

  private drawMapHud(width:number,height:number) {
    if (!this.info) return;
    const inset=safeAreaInsets();
    const mobile=height<600;
    const openDock=this.tending;
    const dockWidth=gardenDockWidth(width,openDock,inset.right,height);
    const worldWidth=width-dockWidth;
    const controls=gardenWorldControlsLayout(worldWidth,height,inset.left,inset.top,openDock?0:inset.right,inset.bottom);
    const start=this.layout.length;
    this.control(controls.menu.x,controls.menu.y,controls.menu.size,controls.menu.size,
      {id:'main-menu',label:'Garden menu',action:()=>this.openWorldMenu()},1);
    this.control(controls.advanceDay.x,controls.advanceDay.y,controls.advanceDay.size,controls.advanceDay.size,
      {id:'advance-day',label:'Advance Day',action:()=>this.confirmAdvanceDay()},1);
    const devChoices=openDock&&mobile
      ? this.panel?.choices.filter(choice=>choice.id.startsWith('dev-plant-')) ?? []
      : !openDock ? this.play.mapDevChoices() : [];
    devChoices.forEach((choice,index)=>{
      const point=index===0?controls.devGrow:controls.devDecrease;
      this.control(point.x,point.y,point.size,point.size,{...choice,label:index===0?'+':'-'},Math.max(22,point.size*.55));
    });
    this.worldChromeObjects=this.layout.list.slice(start);
    const pad=mobile?GARDEN.worldControls.mobileEdgePadding:GARDEN.worldControls.edgePadding;
    const left=controls.menu.x-controls.menu.size/2;
    const compact=width<900 || height<560;
    const debug=this.play.debugControl();
    if (debug) {
      const cfg=GARDEN.debugSlider;
      const trackW=Math.max(1,Math.min(cfg.width,controls.devGrow.x-controls.devGrow.size/2-left-pad-cfg.knob));
      const nav=controls.navigation[0];
      const trackLeft=left+cfg.knob/2, trackY=nav.y-nav.size/2-cfg.knob/2-cfg.gap;
      const value=getDebugControlValue(debug.id);
      const label=this.label(trackLeft,trackY-cfg.knob/2-cfg.gap,`${debug.label}  ${debug.format(value)}`,compact?cfg.compactLabelSize:cfg.labelSize,{fontStyle:'bold',stroke:'#132c23',strokeThickness:4});
      label.setOrigin(0,1);
      const track=roundedTexture(this,Math.round(trackW),cfg.height,cfg.track,{stroke:cfg.border,strokeW:2,radius:9,shadow:0,gloss:false});
      const knob=roundedTexture(this,cfg.knob,cfg.knob,cfg.knobColor,{stroke:cfg.border,strokeW:2,radius:cfg.knob/2,shadow:0,gloss:false});
      this.layout.add(this.add.image(trackLeft+trackW/2,trackY,track));
      const thumb=this.add.image(trackLeft+trackW*controlValueToFraction(debug,value),trackY,knob);
      this.layout.add(thumb);
      const hit=this.add.rectangle(trackLeft+trackW/2,trackY,trackW+cfg.knob,cfg.knob,0,0).setInteractive();
      this.layout.add(hit);
      hit.on('pointerdown',(pointer:Phaser.Input.Pointer)=>this.startSlider(pointer,x=>{
        const level=fractionToControlValue(debug,(x-trackLeft)/trackW);
        this.play.setDebugValue(level);
        thumb.x=trackLeft+trackW*controlValueToFraction(debug,level);
        label.setText(`${debug.label}  ${debug.format(level)}`);
      }));
    }
    return controls;
  }

  private raiseWorldChrome() {
    this.worldChromeObjects.forEach(object=>this.layout.bringToTop(object));
  }

  private navigationChoices():GardenChoice[] {
    const nav=this.info?.navigation;
    return [
      {id:'nav-water',label:'Find or tend plant',tone:'accent',action:()=>this.play.useWateringCan()},
      {id:'nav-select',label:`#${nav?.questionId ?? 'X'}`,action:()=>this.openQuestionSelector()},
      {id:'nav-wilted',label:'Wilted plants',muted:!nav?.hasWilted,pressed:nav?.wiltedActive?'wilted':undefined,
        action:()=>this.play.toggleWilted()},
      {id:'nav-focus',label:'Focus questions',pressed:nav?.focusActive?'focus':undefined,action:()=>this.play.toggleFocus()},
    ];
  }

  private openQuestionSelector() {
    const id=this.info?.navigation?.questionId;
    const q=this.play.questions.find(item=>item.id===id);
    this.selector={stage:'decades',points:q?.points ?? 10};
    this.selectorFocus=this.selectorLeftSlots();
    this.navFocused=false;
    this.draw();
  }

  private selectorChoices():GardenChoice[] {
    if (!this.selector) return [];
    const all=this.play.questions;
    const available=new Set(this.info?.navigation?.questionIds ?? all.map(q=>q.id));
    const questions=all.filter(q=>available.has(q.id)&&(q.points ?? 10)===this.selector!.points);
    if (this.selector.stage==='decades') {
      const decades=[...new Set(questions.map(q=>Math.floor(q.id/10)*10))];
      return [...decades.map(start=>({id:`nav-decade-${start}`,label:`${start}s`,action:()=>{
        this.selector={stage:'questions',points:this.selector!.points,decade:start};this.selectorFocus=this.selectorLeftSlots();this.draw();
      }})),{id:'nav-back',label:'Back',action:()=>this.backFromSelector()}];
    }
    const ids=questions.filter(q=>Math.floor(q.id/10)*10===this.selector!.decade).map(q=>q.id);
    return [...ids.map(id=>({id:`nav-question-${id}`,label:`#${id}`,action:()=>{
      this.selector=undefined;this.navFocused=false;this.draw();this.play.selectQuestion(id);
    }})),{id:'nav-back',label:'Back',action:()=>this.backFromSelector()}];
  }

  private backFromSelector() {
    this.selector=this.selector?.stage==='questions'?{stage:'decades',points:this.selector.points}:undefined;
    this.selectorFocus=this.selectorLeftSlots();
    this.draw();
  }

  private cancelQuestionSelector() {
    this.selector=undefined;
    this.draw();
  }

  private selectorLevels() { return selectorLevelSlots(this.play.edition); }
  private selectorLeftSlots() { return this.selectorLevels().length + 1; }

  private activateSelectorFocus() {
    const levels=this.selectorLevels(), left=this.selectorLeftSlots();
    if (this.selectorFocus<levels.length) {
      this.selector={stage:'decades',points:levels[this.selectorFocus]};this.selectorFocus=left;this.draw();return;
    }
    if (this.selectorFocus===levels.length) { this.cancelQuestionSelector();return; }
    this.selectorChoices()[this.selectorFocus-left]?.action?.();
  }

  private moveSelectorFocus(step:number) {
    this.selectorFocus=Phaser.Math.Clamp(this.selectorFocus+step,0,this.selectorChoices().length+this.selectorLeftSlots()-1);
    this.draw();
  }
  private moveSelectorVertical(direction:-1|1) {
    this.selectorFocus=selectorMoveVertical(this.selectorFocus,direction,this.selectorLeftSlots(),this.selectorChoices().length,this.columns);
    this.draw();
  }

  private drawNavigationControls(controls:GardenWorldControlsLayout) {
    const nav=this.info?.navigation;
    this.navigationChoices().forEach((choice,index)=>{
      const {x,y,size}=controls.navigation[index];
      const first=this.layout.length;
      this.control(x,y,size,size,choice,Math.max(1,size*.42),index===this.hudFocus&&this.navFocused);
      if (choice.id!=='nav-water' && choice.id!=='nav-wilted' && choice.id!=='nav-focus') return;
      const icon=this.layout.getAt(first+2) as Phaser.GameObjects.Image;
      if (choice.muted) icon.setAlpha(.48);
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      if ((choice.id==='nav-focus' && nav?.focusActive) || (choice.id==='nav-water' && nav?.hasWilted && nav.pulseWater)) {
        this.tweens.add({targets:icon,alpha:{from:1,to:.48},ease:'Sine.InOut',
          duration:850,yoyo:true,repeat:-1});
      }
    });
  }

  private drawNavigationSelector(width:number,height:number,compact:boolean) {
    const choices=this.selectorChoices();
    const x=width/2,y=height/2;
    const inset=safeAreaInsets(),h=Math.min(510,height-inset.top-inset.bottom-(compact?12:40));
    const w=Math.min(900,width-(compact?14:40));
    const leftW=Math.max(compact?78:116,Math.min(compact?126:196,w*.22));
    this.layout.add(this.add.rectangle(x,y,width,height,0x101e18,.76).setInteractive());
    this.plate(x,y,w,h,DARK,GOLD);
    const leftX=x-w/2+leftW/2,rightW=w-leftW-18,rightX=x-w/2+leftW+18+rightW/2;
    this.plate(leftX,y,leftW,h-20,0x203e31,0x739567,.99);
    if (this.play.edition.allowsPointLevels) this.label(leftX,y-h/2+24,'Points',compact?15:20,{fontStyle:'bold'});
    const categoryH=Math.max(22,Math.min(compact?42:56,(h-77)/this.selectorLeftSlots()));
    const firstY=y-h/2+45+categoryH/2;
    this.selectorLevels().forEach((points,index)=>{
      const choice:GardenChoice={id:`nav-points-${points}`,label:`${points}s`,action:()=>{this.selector={stage:'decades',points};this.selectorFocus=this.selectorLeftSlots();this.draw();}};
      const cy=firstY+index*(categoryH+7);
      this.control(leftX,cy,leftW-14,categoryH,choice,compact?14:19,
        (this.selector?.points===points&&this.selectorFocus>=this.selectorLeftSlots())||this.selectorFocus===index);
    });
    this.control(leftX,firstY+this.selectorLevels().length*(categoryH+7),leftW-14,categoryH,
      {id:'nav-cancel',label:'Cancel',action:()=>this.cancelQuestionSelector()},compact?14:19,this.selectorFocus===this.selectorLevels().length);
    this.label(rightX,y-h/2+25,this.selector?.stage==='questions'?'Choose a question':'Choose a decade',compact?17:24,
      {fontFamily:HEAD,fontStyle:'bold'});
    const gridX=rightX-rightW/2+7,gridW=rightW-14,top=y-h/2+47,bottom=y+h/2-8;
    const cellMin=compact?48:76,gapX=4,gapY=compact?2:5;
    const cols=Math.max(1,Math.min(choices.length,Math.floor((gridW+gapX)/(cellMin+gapX))));
    const rows=Math.ceil(choices.length/cols),buttonW=(gridW-gapX*(cols-1))/cols;
    const room=bottom-top,buttonH=Math.max(1,(room-gapY*Math.max(0,rows-1))/Math.max(1,rows));
    this.columns=cols;
    choices.forEach((choice,index)=>{
      const col=index%cols,row=Math.floor(index/cols);
      this.control(gridX+buttonW/2+col*(buttonW+gapX),top+buttonH/2+row*(buttonH+gapY),buttonW,buttonH,
        choice,Math.max(9,Math.min(compact?13:17,buttonH*.48)),this.selectorFocus===index+this.selectorLeftSlots());
    });
  }

  openWorldMenu() {
    this.show({id:'world-menu',title:'Garden menu',choices:[
      {id:'menu-seeds',label:'Seeds',action:()=>this.play.seeds()},
      {id:'menu-settings',label:'Garden Settings',action:()=>this.play.tools()},
      {id:'menu-configure',label:'Configure',action:()=>this.play.config()},
      {id:'menu-help',label:'Garden help',action:()=>this.play.help()},
      {id:'exit-game',label:'Exit Game',action:()=>this.play.exitGame()},
    ]});
  }

  private confirmAdvanceDay() {
    this.show({id:'advance-day-confirm',title:'Advance Day?',
      body:'Some plants may wilt, including plants watered today. Watering will become available again.',
      choices:[
        {id:'confirm-advance-day',label:'Advance Day',tone:'good',action:()=>this.play.nextDay()},
        {id:'cancel-advance-day',label:'Cancel',action:()=>this.close()},
      ]});
  }
}
