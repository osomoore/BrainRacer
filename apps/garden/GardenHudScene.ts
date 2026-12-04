import Phaser from 'phaser';
import { safeAreaInsets } from '../../shared/safeArea';
import { ScrollList } from './ui/ScrollList';
import { roundedTexture } from '../workshop/ui/style';
import type { DeviceAction } from '../../shared/input/deviceInput';
import type { GardenPlayScene } from './GardenPlayScene';
import type { GardenAction } from './rules';
import { GARDEN } from '../../src/config/gardenConfig';
import { getDebugControlValue, fractionToControlValue, controlValueToFraction } from './debugControls';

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
/**
 * Width of the right-hand detail dock, or 0 when it is closed. The single definition on purpose:
 * the HUD places its chrome against `width - dock`, and GardenPlayScene hands the same number to
 * the map camera's viewport, so two copies that drift would put buttons underneath the dock.
 */
export function gardenDockWidth(screenWidth: number, open: boolean, insetRight = 0): number {
  if (!open) return 0;
  const target = Math.max(GARDEN.dockMinWidth, Math.min(GARDEN.dockMaxWidth, screenWidth * GARDEN.dockWidthFraction));
  return Math.min(screenWidth, target - insetRight);
}

const EFFECT_LABEL: Record<GardenAction, string> = {
  cultivate: 'Planted', replant: 'Planted', water: 'Watered', harvest: 'Seeds collected',
};

export class GardenHudScene extends Phaser.Scene {
  private play!: GardenPlayScene;
  private layout!: Phaser.GameObjects.Container;
  private panel?: GardenPanel;
  private info?: GardenHudInfo;
  private focus = 0;
  private visibleChoices: Phaser.GameObjects.Rectangle[] = [];
  private columns=1;
  private lists: ScrollList[] = [];
  private banner?: Phaser.GameObjects.Container;
  private bannerTimer?: Phaser.Time.TimerEvent;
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

  get modal() { return !!this.panel && this.panel.id !== 'tend'; }
  get tending() { return this.panel?.id === 'tend'; }

  setInfo(info: GardenHudInfo) {
    this.info = info;
    if (!this.panel) this.draw();
  }

  show(panel: GardenPanel, retainFocus = false) {
    const previous = retainFocus ? this.selectedChoice()?.id : undefined;
    this.panel = panel;
    this.play.setDockOpen(panel.id==='tend');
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
    const step = action==='up' ? -this.columns : action==='down' ? this.columns : action==='left' ? -1 : action==='right' ? 1 : 0;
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
    const labelX=choice.swatch===undefined?x:x+10;
    if (choice.swatch!==undefined) {
      const swatch=this.add.rectangle(x-w/2+20,y,15,15,choice.swatch).setStrokeStyle(1,0xffedc0,.85);
      this.layout.add(swatch);
    }
    this.label(labelX,y,choice.label,size,{fontStyle:'bold',align:'center',wordWrap:{width:w-(choice.swatch===undefined?22:52),useAdvancedWrap:true}});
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
    this.visibleChoices=[];
    this.columns=1;
    const { width,height } = this.scale;
    const compact = width < 640 || height < 560;
    if (!this.panel) {
      this.drawMapHud(width,height,compact);
      return;
    }
    const panel=this.panel;
    if (panel.id==='tend') {
      this.drawMapHud(width,height,compact);
      this.drawTendingPanel(panel,width,height,animateEffect);
      return;
    }
    const quiz=panel.id==='quiz' || panel.id==='answer';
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
    const dockW=gardenDockWidth(width,true,inset.right);
    const left=width-dockW, x=left+dockW/2, pad=14;
    this.plate(x,height/2,dockW,height,DARK,GOLD).setInteractive();
    const close=42;
    this.control(width-inset.right-pad-close/2,inset.top+pad+close/2,close,close,
      {id:'close',label:'×',action:()=>panel.onBack?panel.onBack():this.close()},24);
    const contentTop=inset.top+pad+close+8;
    const rowH=46, gap=7;
    const actionH=panel.choices.length*(rowH+gap);
    const actionView=Math.min(actionH,Math.max(50,(height-contentTop-inset.bottom-pad)*.58));
    const actionsTop=height-inset.bottom-pad-actionView;
    const startIndex=this.layout.length;
    let cursor=0;
    const title=this.label(dockW/2,cursor,panel.title,25,{fontFamily:HEAD,fontStyle:'bold',align:'center',wordWrap:{width:dockW-pad*2}}).setOrigin(.5,0);
    cursor+=title.height+10;
    if(panel.caption) {
      const caption=this.label(dockW/2,cursor,panel.caption,16,{color:'#f7cf84',fontStyle:'bold',align:'center',wordWrap:{width:dockW-pad*2}}).setOrigin(.5,0);
      cursor+=caption.height+10;
    }
    if(panel.illustration && this.textures.exists(panel.illustration)) {
      const image=this.add.image(dockW/2,cursor,panel.illustration).setOrigin(.5,0);
      const scale=Math.min((dockW-pad*2)/image.width,150/image.height);
      image.setScale(scale); this.layout.add(image); cursor+=image.displayHeight+10;
      if(panel.effect && animateEffect)this.popIllustration(image,scale);
    }
    if(panel.body) {
      const body=this.label(dockW/2,cursor,panel.body,17,{align:'center',wordWrap:{width:dockW-pad*2},lineSpacing:2}).setOrigin(.5,0);
      cursor+=body.height+10;
    }
    if(panel.effect) { const feedback=this.label(dockW/2,cursor,EFFECT_LABEL[panel.effect],18,{fontStyle:'bold'}).setOrigin(.5,0);cursor+=feedback.height+10; }
    const list=new ScrollList(this,{x:left,y:contentTop,width:dockW,height:Math.max(1,actionsTop-contentTop),contentHeight:cursor});
    this.lists.push(list);
    while(this.layout.length>startIndex) list.content.add(this.layout.getAt(startIndex));
    if(actionH) {
      const actions=new ScrollList(this,{x:left,y:actionsTop,width:dockW,height:actionView,contentHeight:actionH});
      this.lists.push(actions);
      panel.choices.forEach((choice,index)=>{
        const start=this.layout.length;
        this.visibleChoices.push(this.control(dockW/2,rowH/2+index*(rowH+gap),dockW-pad*2,rowH,choice,16,choice===this.selectedChoice()));
        while(this.layout.length>start) actions.content.add(this.layout.getAt(start));
        if(choice===this.selectedChoice()) actions.scrollIntoView(index*(rowH+gap),rowH);
      });
    }
    this.columns=1;
  }

  private popIllustration(illustration:Phaser.GameObjects.Image,scale:number) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.tweens.add({targets:illustration,scaleX:{from:scale*.82,to:scale},scaleY:{from:scale*.82,to:scale},
      alpha:{from:.65,to:1},duration:360,ease:'Back.Out'});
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

  private drawMapHud(width:number,height:number,compact:boolean) {
    if (!this.info) return;
    const inset=safeAreaInsets();
    const dock=gardenDockWidth(width,this.tending,inset.right);
    const mapW=width-dock;
    const pad=12, h=compact?42:54, size=compact?14:20;
    const left=inset.left+pad, top=inset.top+pad;
    this.control(left+58,top+h/2,116,h,{id:'settings',label:'Settings',action:()=>this.play.tools()},size);
    this.control(mapW-(dock?pad:inset.right+pad)-65,top+h/2,130,h,{id:'advance-day',label:'Advance day',action:()=>this.play.nextDay()},size);
    const identityY=top+h+8;
    this.control(left+75,identityY+h/2,150,h,{id:'journal',label:`${this.info.name} · Day ${this.info.day}`,action:()=>this.play.journal()},size);
    if(mapW>440) this.label(mapW/2,top+h/2,this.info.area,compact?18:24,{fontFamily:HEAD,fontStyle:'bold',align:'center',stroke:'#132c23',strokeThickness:5,wordWrap:{width:Math.max(100,mapW-320)}});
    const bottom=height-inset.bottom-pad-h/2;
    this.control(left+50,bottom,100,h,{id:'seeds',label:'Seeds',action:()=>this.play.seeds()},size);
    const debug=this.play.debugControl();
    if (debug) {
      const cfg=GARDEN.debugSlider;
      const trackW=Math.max(1,Math.min(cfg.width,mapW-left-pad-cfg.knob));
      const trackLeft=left+cfg.knob/2, trackY=bottom-h/2-cfg.gap-cfg.knob/2;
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
    if(!this.tending) this.play.mapDevChoices().forEach((choice,index)=>{
      this.control(mapW-inset.right-pad-80,bottom-index*(h+6),160,h,choice,size);
    });
  }
}
