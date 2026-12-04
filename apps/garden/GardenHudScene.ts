import Phaser from 'phaser';
import { GARDEN } from '../../src/config/gardenConfig';
import { getDebugControlValue, fractionToControlValue, controlValueToFraction } from './debugControls';
import { safeAreaInsets } from '../../shared/safeArea';
import { ScrollList } from './ui/ScrollList';
import { roundedTexture } from '../workshop/ui/style';
import type { DeviceAction } from '../../shared/input/deviceInput';
import type { GardenPlayScene } from './GardenPlayScene';
import type { GardenAction } from './rules';
import { gardenToolIcon } from './art';
import { gardenIntegerFitScale, gardenDockLayout, gardenDockWidth, gardenQuestionLayout, gardenWorldControlsLayout } from './gardenDockLayout';

export interface GardenChoice {
  id: string;
  label: string;
  action?: () => void;
  tone?: 'good' | 'bad' | 'accent';
  swatch?: number;
}
export interface GardenPanel {
  id: string;
  title: string;
  caption?: string;
  body?: string;
  quote?: string;
  choices: GardenChoice[];
  illustration?: string;
  effect?: GardenAction;
  subtitle?: string;
  summary?: string;
  hero?: Array<{ texture: string; frame: string }>;
  instruction?: string;
  category?: string;
  plantName?: string;
  onBack?: () => void;
}
export interface GardenHudInfo {
  name: string;
  day: number;
  area: string;
  detail?: string;
  action?: GardenChoice;
}

const INK = '#ffedc0';
const DARK = 0x17352b;
const SHADOW = 0x10261f;
const GOLD = 0xe9b965;
const BODY = 'Trebuchet MS, Arial, sans-serif';
const HEAD = 'Georgia, serif';
const EFFECT_LABEL: Record<GardenAction, string> = {
  cultivate: 'Planted', replant: 'Planted', water: 'Watered', harvest: 'Seeds collected',
};

export class GardenHudScene extends Phaser.Scene {
  private play!: GardenPlayScene;
  private layout!: Phaser.GameObjects.Container;
  private panel?: GardenPanel;
  private quizPlant?: GardenPanel;
  private wateringPrevious?: string;
  private info?: GardenHudInfo;
  private focus = 0;
  private visibleChoices: Phaser.GameObjects.Rectangle[] = [];
  private columns=1;
  private lists: ScrollList[] = [];
  private banner?: Phaser.GameObjects.Container;
  private bannerTimer?: Phaser.Time.TimerEvent;
  private worldChromeObjects: Phaser.GameObjects.GameObject[] = [];
  private sliderPointer?: number;
  private sliderBounds?: {left:number;width:number};
  private sliderKnob?: Phaser.GameObjects.Image;
  private sliderLabel?: Phaser.GameObjects.Text;
  get sliderDragging() { return this.sliderPointer !== undefined; }
  /** Move the knob and retitle in place: a full draw() per pointermove would rebuild the whole HUD. */
  private sliderMove(pointer:Phaser.Input.Pointer) {
    if (pointer.id!==this.sliderPointer || !this.sliderBounds) return;
    const control=this.play.debugControl();
    if (!control) return;
    const {left,width}=this.sliderBounds;
    const value=fractionToControlValue(control,(pointer.x-left)/width);
    this.play.setDebugValue(value);
    if (this.sliderKnob?.active) this.sliderKnob.setX(left+width*controlValueToFraction(control,value));
    if (this.sliderLabel?.active) this.sliderLabel.setText(`${control.label}  ${control.format(value)}`);
  }
  private sliderEnd(pointer:Phaser.Input.Pointer) {
    // Clear on the next tick so the map's pointerup, which runs after this one, still sees the
    // drag as blocking and does not read the release as a tap that ghosts the region underneath.
    if (pointer.id===this.sliderPointer) this.time.delayedCall(0,()=>{this.sliderPointer=undefined;});
  }


  constructor() { super('GardenHud'); }

  create(data: { play: GardenPlayScene }) {
    this.play = data.play;
    this.panel = undefined;
    this.info = undefined;
    this.focus = 0;
    this.layout = this.add.container();
    this.banner = undefined;
    this.bannerTimer = undefined;
    this.sliderPointer=undefined;
    this.input.on('pointermove',this.sliderMove,this);
    this.input.on('pointerup',this.sliderEnd,this);
    this.input.on('pointerupoutside',this.sliderEnd,this);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.draw, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.draw, this);
      this.input.off('pointermove',this.sliderMove,this);
      this.input.off('pointerup',this.sliderEnd,this);
      this.input.off('pointerupoutside',this.sliderEnd,this);
      this.sliderPointer=undefined;
      this.bannerTimer?.remove();
      this.lists.forEach(list=>list.destroy());
    });
    this.play.readyHud(this);
  }

  get modal() { return !!this.panel && this.panel.id !== 'tend' && this.panel.id !== 'zone'; }
  get tending() { return this.panel?.id === 'tend' || this.panel?.id === 'zone'; }
  get zonePanelOpen() { return this.panel?.id === 'zone'; }

  setInfo(info: GardenHudInfo) {
    this.info = info;
    if (!this.panel) this.draw();
  }

  show(panel: GardenPanel, retainFocus = false) {
    if (this.panel?.id === 'tend') this.quizPlant = this.panel;
    this.wateringPrevious = panel.effect === 'water' ? this.quizPlant?.illustration : undefined;
    if (panel.id === 'tend' || panel.id === 'zone') this.quizPlant = undefined;
    const previous = retainFocus ? this.selectedChoice()?.id : undefined;
    this.panel = panel;
    this.play.setDockOpen(panel.id==='tend' || panel.id==='zone' || this.play.zoneActive());
    const choices = this.enabledChoices();
    this.focus = Math.max(0, choices.findIndex(choice => choice.id === previous));
    this.draw();
    if (!retainFocus && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.tweens.add({ targets: this.layout, alpha: { from: .74, to: 1 }, duration: 140, ease: 'Quad.Out' });
    }
  }

  close() {
    if (!this.panel) return;
    this.panel = undefined;
    this.quizPlant = undefined;
    this.play.setDockOpen(false);
    this.draw();
  }

  handle(action: DeviceAction) {
    if (action === 'back' || action === 'menu') {
      if (this.panel?.onBack) this.panel.onBack();
      else this.close();
      return;
    }
    if (action === 'confirm') { this.selectedChoice()?.action?.(); return; }
    if (!this.panel) return;
    const count = this.enabledChoices().length;
    if (!count) return;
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

  notice(text: string) {
    this.banner?.destroy();
    this.bannerTimer?.remove();
    const { width, height } = this.scale;
    const mapWidth=width-gardenDockWidth(width,this.tending,safeAreaInsets().right);
    const font = width < 620 ? 16 : 23;
    const label = this.add.text(0,0,text,{ fontFamily: BODY, fontStyle:'bold',fontSize:font,color:INK,
      align:'center',wordWrap:{width:Math.min(width-48,720),useAdvancedWrap:true} }).setOrigin(.5);
    const backdrop = this.add.rectangle(0,0,label.width+34,label.height+22,DARK,.95).setStrokeStyle(2,GOLD,.8);
    const y = height < 360 ? height*.6 : height-104;
    this.banner = this.add.container(mapWidth/2,y,[backdrop,label]).setDepth(20);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.tweens.add({targets:this.banner,alpha:{from:.2,to:1},y:{from:y+10,to:y},duration:180,ease:'Quad.Out'});
    }
    const current=this.banner;
    this.bannerTimer=this.time.delayedCall(3200,()=>{current.destroy();if(this.banner===current)this.banner=undefined;});
  }

  snapshot() {
    return { panel: this.panel?.id, choices: this.panel?.choices.map(({id,label,tone})=>({id,label,tone})) ?? [],
      focused: this.selectedChoice()?.id, title: this.panel?.title, body: this.panel?.body };
  }

  private enabledChoices() { return this.panel?.choices.filter(choice => choice.action) ?? []; }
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
    const fill=choice.tone==='good'?0x346744:choice.tone==='bad'?0x78463d:selected?0x6b522d:choice.tone==='accent'?0x405b34:0x254535;
    const border=choice.tone==='good'?0x94d27a:choice.tone==='bad'?0xf59979:selected?0xffd481:0x739567;
    const texture=roundedTexture(this,Math.max(1,Math.round(w)),Math.max(1,Math.round(h)),fill,{stroke:border,strokeW:2,radius:9,shadow:3,gloss:false});
    this.layout.add(this.add.image(x,y,texture));
    const face=this.add.rectangle(x,y,w,h,fill,0);
    this.layout.add(face);
    face.setName(choice.id);
    const tool = ({cultivate:'cultivate',water:'water',harvest:'harvest','plant-seed':'replant',replant:'replant'} as const)[choice.id as 'cultivate' | 'water' | 'harvest' | 'plant-seed' | 'replant'];
    const labelX=tool ? x+w*.15 : choice.swatch===undefined?x:x+10;
    if (tool) {
      const key=`garden-tool-${tool}`;
      if (!this.textures.exists(key)) {
        const texture=this.textures.createCanvas(key,24,24)!;
        gardenToolIcon(texture.context,tool); texture.refresh();
      }
      const icon=this.add.image(x-w*.32,y,key);
      icon.setScale(Math.max(1,Math.floor(Math.min(h*.7,w*.28)/24)));
      this.layout.add(icon);
    }
    if (choice.swatch!==undefined) {
      const swatch=this.add.rectangle(x-w/2+20,y,15,15,choice.swatch).setStrokeStyle(1,0xffedc0,.85);
      this.layout.add(swatch);
    }
    this.label(labelX,y,choice.label,size,{fontStyle:'bold',align:'center',wordWrap:{width:tool?w*.65:w-(choice.swatch===undefined?22:52),useAdvancedWrap:true}});
    if (choice.action) {
      face.setInteractive({useHandCursor:true});
      face.on('pointerover',()=>face.setStrokeStyle(3,0xffd481));
      face.on('pointerout',()=>face.setStrokeStyle(2,border));
      face.on('pointerup',(pointer:Phaser.Input.Pointer)=>{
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
    this.sliderBounds=undefined;
    this.sliderKnob=undefined;
    this.sliderLabel=undefined;
    this.worldChromeObjects=[];
    this.visibleChoices=[];
    this.columns=1;
    const { width,height } = this.scale;
    const compact = width < 640 || height < 560;
    if (!this.panel) {
      this.drawMapHud(width,height);
      this.raiseWorldChrome();
      return;
    }
    const panel=this.panel;
    if (panel.id==='tend' || panel.id==='zone') {
      this.drawMapHud(width,height);
      if (panel.id==='zone') this.drawZonePanel(panel,width,height);
      else this.drawTendingPanel(panel,width,height,animateEffect);
      this.raiseWorldChrome();
      return;
    }
    const quiz=panel.id==='quiz' || panel.id==='answer';
    if (quiz && this.quizPlant) {
      this.drawMapHud(width,height);
      this.drawTendingPanel(this.quizPlant,width,height,false);
      this.drawQuestionOverlay(panel,width,height);
      this.raiseWorldChrome();
      return;
    }
    const wide=width>height*1.32 && width>=570;
    if (wide && quiz) {
      this.drawLandscapePanel(panel,width,height,quiz);
      return;
    }
    const margin=compact?12:32;
    const w=Math.min(width-margin*2,quiz?1030:760);
    const padding=compact?14:28;
    const x=width/2;
    const actionWidth=w-padding*2;
    const topText=(panel.caption?1:0);
    const clipHeight=height-2*margin;
    const titleSize=compact?(quiz?22:29):(quiz?36:54);
    const title=this.label(x,0,panel.title,titleSize,{fontFamily:HEAD,fontStyle:'bold',align:'center',
      wordWrap:{width:actionWidth-(!compact?46:16),useAdvancedWrap:true}});
    const sections=[panel.quote,panel.body].filter((section):section is string=>!!section).map(text=>this.label(x,0,text,compact?15:24,
      {align:'center',lineSpacing:2,wordWrap:{width:actionWidth-12,useAdvancedWrap:true}}));
    const header=padding+title.height+topText*(compact?24:35)+sections.reduce((sum,line)=>sum+line.height+9,0)+12;
    const gap=compact?6:9;
    let size=compact?(quiz?15:17):(quiz?25:30);
    const minHeight=compact?45:58;
    const probe=this.add.text(0,0,'',{fontFamily:BODY,fontStyle:'bold',wordWrap:{width:actionWidth-22,useAdvancedWrap:true}}).setVisible(false);
    const heights=()=>{
      probe.setFontSize(size);
      return panel.choices.map(choice=>Math.max(minHeight,probe.setText(choice.label).height+12));
    };
    let rows=heights();
    const sum=(start:number,end:number)=>rows.slice(start,end).reduce((total,row)=>total+row+gap,0);
    while (quiz && header+sum(0,rows.length)+padding>clipHeight && size>(compact?12:18)) { size--;rows=heights(); }
    probe.destroy();
    const enabled=this.selectedChoice();
    const selectedIndex=enabled ? panel.choices.indexOf(enabled) : 0;
    const pageRoom=clipHeight-header-padding;
    const room=Math.max(minHeight,pageRoom);
    const listHeight=Math.min(room,sum(0,rows.length));
    const h=Math.min(clipHeight,header+listHeight+padding);
    const top=(height-h)/2;
    const dim=this.add.rectangle(x,height/2,width,height,0x101e18,.71).setInteractive();
    this.layout.addAt(dim,0);
    const tray=this.plate(x,height/2,w,h,DARK,GOLD);
    const underside=this.layout.getAt(this.layout.length-2);
    this.layout.moveTo(underside,1); this.layout.moveTo(tray,2);
    let cursor=top+padding;
    if (panel.caption) {
      this.label(x,cursor+(compact?10:15),panel.caption,compact?12:18,{color:'#f7cf84',fontStyle:'bold',align:'center'});
      cursor+=compact?24:35;
    }
    title.setY(cursor+title.height/2); cursor+=title.height+9;
    for (const line of sections) { line.setY(cursor+line.height/2);cursor+=line.height+9; }
    cursor+=3;
    this.control(x+w/2-25,top+23,compact?40:46,compact?39:43,{id:'close',label:'×',action:()=>panel.onBack?panel.onBack():this.close()},compact?24:27);
    const list=new ScrollList(this,{x:x-actionWidth/2,y:cursor,width:actionWidth,height:Math.max(1,listHeight),contentHeight:sum(0,rows.length)});
    this.lists.push(list);
    let rowY=0;
    panel.choices.forEach((choice,i)=>{
      const start=this.layout.length;
      const face=this.control(actionWidth/2,rowY+rows[i]/2,actionWidth-12,rows[i],choice,size,choice===enabled);
      this.visibleChoices.push(face);
      while(this.layout.length>start) list.content.add(this.layout.getAt(start));
      if(i===selectedIndex) list.scrollIntoView(rowY,rows[i]);
      rowY+=rows[i]+gap;
    });
  }

  private drawTendingPanel(panel:GardenPanel,width:number,height:number,animateEffect:boolean) {
    const inset=safeAreaInsets();
    const g=gardenDockLayout(width,height,inset.right,inset.top,inset.bottom);
    this.plate(g.dock.x+g.dock.w/2,height/2,g.dock.w,height,DARK,GOLD).setInteractive();
    this.dockClose(panel,g.close);
    this.label(g.header.x+g.header.w/2,g.header.y+g.header.h*.32,panel.title,Math.min(44,height*.042),
      {fontFamily:HEAD,fontStyle:'bold',align:'center',wordWrap:{width:g.header.w-72}});
    if(panel.category) this.label(g.header.x+g.header.w/2,g.header.y+g.header.h*.72,panel.category,Math.min(34,height*.032),
      {color:'#f7cf84',fontStyle:'bold',align:'center',wordWrap:{width:g.header.w-28}});
    const name=panel.plantName ?? panel.caption;
    if(name) this.label(g.summary.x+g.summary.w/2,g.summary.y+g.summary.h/2,name,Math.min(30,height*.029),
      {fontStyle:'bold',align:'center',wordWrap:{width:g.summary.w-24}});
    if(panel.illustration && this.textures.exists(panel.illustration)) {
      const image=this.add.image(g.artwork.x+g.artwork.w/2,g.artwork.y+g.artwork.h/2,panel.illustration);
      const scale=gardenIntegerFitScale(image.width,image.height,g.artwork.w-28,g.artwork.h-20);
      image.setScale(scale); this.layout.add(image);
      if(panel.effect === 'water' && animateEffect) this.sprinkleIllustration(image,panel.illustration,g.artwork);
      else if(panel.effect && animateEffect)this.popIllustration(image);
    }
    if(panel.body) this.label(g.summary.x+g.summary.w/2,g.summary.y+g.summary.h*.8,panel.body,Math.min(22,height*.022),
      {align:'center',wordWrap:{width:g.summary.w-20},lineSpacing:2});
    if(panel.effect) this.label(g.instruction.x+g.instruction.w/2,g.instruction.y+g.instruction.h/2,EFFECT_LABEL[panel.effect],
      Math.min(28,height*.027),{fontStyle:'bold',align:'center'});
    const replant=panel.choices.find(choice=>choice.id==='plant-seed' || choice.id==='replant');
    const contextual=panel.choices.find(choice=>['cultivate','water','harvest'].includes(choice.id));
    const dev=panel.choices.filter(choice=>choice.id.startsWith('dev-plant-'));
    if(replant) this.fixedAction(replant,g.actions.replant,height);
    if(contextual) this.fixedAction(contextual,g.actions.contextual,height);
    dev.forEach((choice,index)=>this.fixedAction(choice,{x:index?g.actions.contextual.x:g.actions.replant.x,
      y:g.actions.contextual.y-height*.085,size:g.actions.contextual.size*.72},height));
    this.columns=1;
  }

  private drawZonePanel(panel:GardenPanel,width:number,height:number) {
    const inset=safeAreaInsets();
    const g=gardenDockLayout(width,height,inset.right,inset.top,inset.bottom);
    this.plate(g.dock.x+g.dock.w/2,height/2,g.dock.w,height,DARK,GOLD).setInteractive();
    this.dockClose(panel,g.close);
    this.label(g.header.x+g.header.w/2,g.header.y+g.header.h*.31,panel.title,Math.min(46,height*.044),
      {fontFamily:HEAD,fontStyle:'bold',align:'center',wordWrap:{width:g.header.w-72}});
    if(panel.subtitle) this.label(g.header.x+g.header.w/2,g.header.y+g.header.h*.72,panel.subtitle,Math.min(30,height*.029),
      {color:'#f7cf84',fontStyle:'bold',align:'center',wordWrap:{width:g.header.w-24}});
    if(panel.summary) this.label(g.summary.x+g.summary.w/2,g.summary.y+g.summary.h/2,panel.summary,Math.min(30,height*.029),
      {align:'center',wordWrap:{width:g.summary.w-20},lineSpacing:2});
    const hero=panel.hero ?? [];
    const gap=Math.min(18,g.artwork.w*.04);
    const itemW=(g.artwork.w-gap*2)/3;
    hero.slice(0,3).forEach((item,index)=>{
      if(!this.textures.exists(item.texture)) return;
      const cx=g.artwork.x+itemW*(index+.5)+gap*index, cy=g.artwork.y+g.artwork.h*.53;
      const radius=Math.min(itemW*.48,g.artwork.h*.24);
      const points=Array.from({length:6},(_,i)=>new Phaser.Geom.Point(
        cx+Math.cos((Math.PI/3)*i)*radius,cy+Math.sin((Math.PI/3)*i)*radius*.88));
      const hex=this.add.graphics();
      hex.fillStyle(0x345d45,1);hex.fillPoints(points,true);hex.lineStyle(4,0xe9b965,.95);hex.strokePoints(points,true);
      this.layout.add(hex);
      const image=this.add.image(cx,cy,item.texture,item.frame);
      const scale=gardenIntegerFitScale(image.width,image.height,radius*2.25,radius*2.25);
      image.setScale(scale); this.layout.add(image);
      this.label(image.x,g.artwork.y+g.artwork.h*.9,['Flower','Bush','Tree'][index],Math.min(28,height*.027),{color:'#f7cf84',fontStyle:'bold'});
    });
    this.label(g.instruction.x+g.instruction.w/2,g.instruction.y+g.instruction.h/2,panel.instruction ?? 'Select a plant to tend it.',
      Math.min(32,height*.031),{fontStyle:'bold',align:'center',wordWrap:{width:g.instruction.w-20}});
  }

  private dockClose(panel:GardenPanel,point:{x:number;y:number;size:number}) {
    this.control(point.x,point.y,point.size,point.size,{id:'close',label:'X',action:()=>panel.onBack?panel.onBack():this.close()},Math.min(30,point.size*.36));
  }

  private drawQuestionOverlay(panel:GardenPanel,width:number,height:number) {
    const inset=safeAreaInsets();
    const dock=gardenDockWidth(width,true,inset.right);
    const worldW=width-dock;
    const pad=Math.max(18,Math.min(48,height*.035));
    const questionParts=[
      panel.caption ? {text:panel.caption,field:'caption'} : undefined,
      {text:panel.title,field:'title'},
      panel.quote ? {text:panel.quote,field:'quote'} : undefined,
      panel.body ? {text:panel.body,field:'body'} : undefined,
    ].filter((part):part is {text:string;field:string}=>!!part);
    const questionSize=(field:string)=>field==='title'?Math.min(46,height*.048):Math.min(29,height*.03);
    const questionStyle=(field:string)=>({
      fontFamily:field==='title'?HEAD:BODY,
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
    let answerSize=Math.min(38,height*.038);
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
      answerHeights=panel.choices.map((choice,index)=>{
        answerProbe.setStyle({fontFamily:BODY,fontSize:answerSize,fontStyle:'bold',align:'center',lineSpacing:2,
          wordWrap:{width:Math.max(1,g.answers[index].w-22),useAdvancedWrap:true}});
        return Math.max(height*.12,answerProbe.setText(choice.label).height+24);
      });
      g=gardenQuestionLayout(width,height,dock,questionH,answerHeights,inset.left,inset.top,0,inset.bottom);
    };
    measure();
    while(questionH>g.question.h && questionSizes.some(size=>size>12)) {
      questionSizes=questionSizes.map(size=>Math.max(12,size-1));
      measure();
    }
    while(panel.choices.some((choice,index)=>{
      answerProbe.setStyle({fontFamily:BODY,fontSize:answerSize,fontStyle:'bold',align:'center',lineSpacing:2,
        wordWrap:{width:Math.max(1,g.answers[index].w-22),useAdvancedWrap:true}});
      return answerProbe.setText(choice.label).height+24>g.answers[index].h;
    }) && answerSize>14) {
      answerSize--;
      measure();
    }
    qProbe.destroy();answerProbe.destroy();
    const shield=this.add.rectangle(g.world.x+g.world.w/2,g.world.y+g.world.h/2,g.world.w,g.world.h,0x000000,0)
      .setInteractive();
    this.layout.add(shield);
    const dockShield=this.add.rectangle(width-dock/2,height/2,dock,height,0x000000,0).setInteractive();
    this.layout.add(dockShield);
    if(this.quizPlant) this.dockClose({...this.quizPlant,onBack:this.quizPlant.onBack},gardenDockLayout(width,height,inset.right,inset.top,inset.bottom).close);
    const prompt=this.add.rectangle(g.question.x+g.question.w/2,g.question.y+g.question.h/2,g.question.w,g.question.h,DARK,.94)
      .setStrokeStyle(3,GOLD,.95);
    this.layout.add(prompt);
    let y=g.question.y+Math.max(0,(g.question.h-questionH)/2);
    questionParts.forEach((part,index)=>{
      const style=questionStyle(part.field);
      this.label(g.question.x+g.question.w/2,y+questionHeights[index]/2,part.text,questionSizes[index],{
        fontFamily:style.fontFamily,fontStyle:style.fontStyle,color:style.color,align:style.align,
        wordWrap:{width:g.question.w-pad,useAdvancedWrap:true},lineSpacing:style.lineSpacing});
      y+=questionHeights[index]+8;
    });
    this.columns=2;
    panel.choices.forEach((choice,index)=>{
      const rect=g.answers[index];
      this.visibleChoices.push(this.control(rect.x+rect.w/2,rect.y+rect.h/2,rect.w,rect.h,choice,
        answerSize,choice===this.selectedChoice()));
    });
  }

  private fixedAction(choice:GardenChoice,point:{x:number;y:number;size:number;width?:number},height:number) {
    const w=point.width ?? point.size*1.65;
    this.visibleChoices.push(this.control(point.x,point.y,w,point.size*.78,choice,Math.min(30,height*.028),choice===this.selectedChoice()));
  }
  private sprinkleIllustration(image:Phaser.GameObjects.Image,updated:string,area:{x:number;y:number;w:number;h:number}) {
    const previous=this.wateringPrevious;
    this.wateringPrevious=undefined;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (previous && this.textures.exists(previous)) image.setTexture(previous);
    const cfg=GARDEN.wateringSprinkle;
    for (let i=0;i<cfg.dropCount;i++) {
      const x=area.x+area.w*(.18+((i*37)%65)/100);
      const y=area.y+area.h*(.06+((i*23)%50)/100);
      const drop=this.add.rectangle(Math.round(x),Math.round(y),cfg.dropSize,cfg.dropSize*2,
        i%2 ? 0xb3d9d2 : 0xd4eddb);
      this.layout.add(drop);
      this.tweens.add({targets:drop,y:y+area.h*cfg.fallFraction,alpha:{from:1,to:0},
        duration:cfg.durationMs,delay:(i%4)*cfg.durationMs*.05});
    }
    this.tweens.add({targets:image,alpha:1,duration:cfg.durationMs*cfg.swapFraction,
      onComplete:()=>{ if (image.active) image.setTexture(updated); }});
  }

  private popIllustration(illustration:Phaser.GameObjects.Image) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.tweens.add({targets:illustration,alpha:{from:.65,to:1},duration:360,ease:'Quad.Out'});
  }

  private drawLandscapePanel(panel:GardenPanel,width:number,height:number,quiz:boolean) {
    const narrow=height<530;
    const margin=narrow?10:40;
    const w=Math.min(width-margin*2,1280);
    const h=Math.min(height-margin*2,730);
    const x=(width-w)/2,y=(height-h)/2;
    const padding=narrow?15:34;
    const leftW=Math.round(w*.45);
    const divider=x+leftW;
    const dim=this.add.rectangle(width/2,height/2,width,height,0x101e18,.74).setInteractive();
    this.layout.add(dim);
    this.plate(width/2,height/2,w,h,DARK,GOLD);
    this.layout.add(this.add.rectangle(divider,height/2,2,h-padding*2,0x66865c));
    const center=x+leftW/2;
    if (panel.caption) this.label(center,y+padding+9,panel.caption,narrow?13:21,{color:'#f7cf84',fontStyle:'bold'});
    const promptY=y+padding+(panel.caption?(narrow?34:45):8);
    const lines=[panel.title,panel.quote,panel.body].filter((text):text is string=>!!text);
    const wrap={width:leftW-padding*2,useAdvancedWrap:true};
    let titleFont=narrow?28:48;
    const question=lines.map((line,i)=>this.label(center,0,line,i?narrow?16:24:titleFont,
      {fontFamily:i?BODY:HEAD,fontStyle:i?'normal':'bold',align:'center',wordWrap:wrap,lineSpacing:2}));
    const space=y+h-padding-promptY;
    const gap=narrow?10:17;
    const heightOfPrompt=()=>question.reduce((total,line)=>total+line.height,0)+gap*(question.length-1);
    while(heightOfPrompt()>space && titleFont>14){
      titleFont--;
      question[0].setFontSize(titleFont);
      for(let i=1;i<question.length;i++)question[i].setFontSize(Math.max(12,titleFont*.64));
    }
    let textY=promptY+Math.max(0,(space-heightOfPrompt())/2);
    for (const block of question) {
      block.setY(textY+block.height/2);
      textY+=block.height+gap;
    }

    const rightW=w-leftW-padding*2;
    const buttonTop=y+padding+37;
    const rowGap=narrow?6:11;
    const columns=!quiz&&panel.choices.length>4 ? 2 : 1;
    this.columns=columns;
    const count=Math.ceil(panel.choices.length/columns);
    const buttonW=(rightW-(columns-1)*rowGap)/columns;
    const rowHeight=Math.min(narrow?80:110,(y+h-padding-buttonTop-rowGap*(count-1))/Math.max(1,count));
    const probe=this.add.text(0,0,'',{fontFamily:BODY,fontStyle:'bold',
      wordWrap:{width:buttonW-22,useAdvancedWrap:true}}).setVisible(false);
    const optionsHeight=()=>Math.max(...panel.choices.map(choice=>probe.setText(choice.label).height));
    let size=narrow?18:28;
    probe.setFontSize(size);
    while (size>11 && optionsHeight()+10>rowHeight) { size--;probe.setFontSize(size); }
    probe.destroy();
    const rowsHeight=rowHeight*count+rowGap*(count-1);
    const start=buttonTop+Math.max(0,(y+h-padding-buttonTop-rowsHeight)/2);
    for (const [index,choice] of panel.choices.entries()) {
      const right=divider+padding+buttonW/2+(index%columns)*(buttonW+rowGap);
      const row=Math.floor(index/columns);
      this.visibleChoices.push(this.control(right,start+row*(rowHeight+rowGap)+rowHeight/2,buttonW,rowHeight,
        choice,size,choice===this.selectedChoice()));
    }
    this.control(x+w-27,y+24,40,39,{id:'close',label:'×',action:()=>panel.onBack?panel.onBack():this.close()},24);
  }

  private drawMapHud(width:number,height:number) {
    if (!this.info) return;
    const inset=safeAreaInsets();
    const controls=gardenWorldControlsLayout(width,height,inset.left,inset.top,inset.right,inset.bottom);
    const start=this.layout.length;
    this.control(controls.menu.x,controls.menu.y,controls.menu.size,controls.menu.size,
      {id:'main-menu',label:'',action:()=>this.openWorldMenu()},1);
    this.drawHamburger(controls.menu.x,controls.menu.y,controls.menu.size);
    this.control(controls.advanceDay.x,controls.advanceDay.y,controls.advanceDay.size,controls.advanceDay.size,
      {id:'advance-day',label:'',action:()=>this.confirmAdvanceDay()},1);
    this.drawClock(controls.advanceDay.x,controls.advanceDay.y,controls.advanceDay.size);
    if(!this.tending) this.play.mapDevChoices().forEach((choice,index)=>{
      const point=index===0?controls.devGrow:controls.devDecrease;
      this.control(point.x,point.y,point.size,point.size,{...choice,label:index===0?'+':'-'},Math.max(22,point.size*.55));
    });
    this.worldChromeObjects=this.layout.list.slice(start);
    const pad=GARDEN.worldControls.edgePadding, left=inset.left+pad;
    const compact=width<640 || height<560;
    const debug=this.play.debugControl();
    if (debug) {
      const cfg=GARDEN.debugSlider;
      const trackW=Math.max(1,Math.min(cfg.width,controls.devGrow.x-controls.devGrow.size/2-left-pad-cfg.knob));
      const trackLeft=left+cfg.knob/2, trackY=height-inset.bottom-pad-cfg.knob/2;
      this.sliderBounds={left:trackLeft,width:trackW};
      const value=getDebugControlValue(debug.id);
      const label=this.label(trackLeft,trackY-cfg.knob/2-cfg.gap,`${debug.label}  ${debug.format(value)}`,compact?cfg.compactLabelSize:cfg.labelSize,{fontStyle:'bold',stroke:'#132c23',strokeThickness:4});
      label.setOrigin(0,1);
      const track=roundedTexture(this,Math.round(trackW),cfg.height,cfg.track,{stroke:cfg.border,strokeW:2,radius:9,shadow:0,gloss:false});
      const knob=roundedTexture(this,cfg.knob,cfg.knob,cfg.knobColor,{stroke:cfg.border,strokeW:2,radius:cfg.knob/2,shadow:0,gloss:false});
      this.layout.add(this.add.image(trackLeft+trackW/2,trackY,track));
      this.sliderKnob=this.add.image(trackLeft+trackW*controlValueToFraction(debug,value),trackY,knob);
      this.sliderLabel=label;
      this.layout.add(this.sliderKnob);
      const hit=this.add.rectangle(trackLeft+trackW/2,trackY,trackW+cfg.knob,cfg.knob,0,0).setInteractive();
      this.layout.add(hit);
      hit.on('pointerdown',(pointer:Phaser.Input.Pointer)=>{this.sliderPointer=pointer.id;this.sliderMove(pointer);});
    }

  }

  private drawHamburger(x:number,y:number,size:number) {
    const icon=this.add.graphics();
    icon.lineStyle(Math.max(3,size*.085),0xffedc0,1);
    for (const offset of [-.22,0,.22]) icon.lineBetween(x-size*.25,y+size*offset,x+size*.25,y+size*offset);
    this.layout.add(icon);
  }

  private drawClock(x:number,y:number,size:number) {
    const icon=this.add.graphics();
    const radius=size*.27;
    icon.lineStyle(Math.max(3,size*.07),0xffedc0,1);
    icon.strokeCircle(x,y,radius);
    icon.lineBetween(x,y,x,y-radius*.62);
    icon.lineBetween(x,y,x+radius*.48,y+radius*.26);
    icon.fillStyle(0xffedc0,1);
    icon.fillCircle(x,y,Math.max(2,size*.035));
    this.layout.add(icon);
  }

  private raiseWorldChrome() {
    this.worldChromeObjects.forEach(object=>this.layout.bringToTop(object));
  }

  private openWorldMenu() {
    this.show({id:'world-menu',title:'Garden menu',choices:[
      {id:'menu-seeds',label:'Seeds',action:()=>this.play.seeds()},
      {id:'menu-settings',label:'Settings',action:()=>this.play.tools()},
      {id:'menu-close',label:'Back to the garden',action:()=>this.close()},
    ]});
  }

  private confirmAdvanceDay() {
    this.show({id:'advance-day-confirm',title:'Advance Day?',
      body:'Plants that were not watered may wilt. Watering will become available again.',
      choices:[
        {id:'confirm-advance-day',label:'Advance Day',tone:'good',action:()=>this.play.nextDay()},
        {id:'cancel-advance-day',label:'Cancel',action:()=>this.close()},
      ]});
  }
}
