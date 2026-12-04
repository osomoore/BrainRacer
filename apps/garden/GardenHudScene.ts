import Phaser from 'phaser';
import type { DeviceAction } from '../../shared/input/deviceInput';
import type { GardenPlayScene } from './GardenPlayScene';
import type { GardenAction } from './rules';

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
const EFFECT_LABEL: Record<GardenAction, string> = {
  cultivate: 'Planted', replant: 'Planted', water: 'Watered', harvest: 'Seeds collected',
};

export class GardenHudScene extends Phaser.Scene {
  private play!: GardenPlayScene;
  private layout!: Phaser.GameObjects.Container;
  private panel?: GardenPanel;
  private info?: GardenHudInfo;
  private focus = 0;
  private first = 0;
  private visibleChoices: Phaser.GameObjects.Rectangle[] = [];
  private columns=1;
  private banner?: Phaser.GameObjects.Container;
  private bannerTimer?: Phaser.Time.TimerEvent;

  constructor() { super('GardenHud'); }

  create(data: { play: GardenPlayScene }) {
    this.play = data.play;
    this.panel = undefined;
    this.info = undefined;
    this.focus = 0;
    this.first = 0;
    this.layout = this.add.container();
    this.banner = undefined;
    this.bannerTimer = undefined;
    this.scale.on(Phaser.Scale.Events.RESIZE, this.draw, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.draw, this);
      this.bannerTimer?.remove();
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
    const choices = this.enabledChoices();
    this.focus = Math.max(0, choices.findIndex(choice => choice.id === previous));
    if (!retainFocus) this.first = 0;
    this.draw();
    if (!retainFocus && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.tweens.add({ targets: this.layout, alpha: { from: .74, to: 1 }, duration: 140, ease: 'Quad.Out' });
    }
  }

  close() {
    if (!this.panel) return;
    this.panel = undefined;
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
    const font = width < 620 ? 16 : 23;
    const label = this.add.text(0,0,text,{ fontFamily: BODY, fontStyle:'bold',fontSize:font,color:INK,
      align:'center',wordWrap:{width:Math.min(width-48,720),useAdvancedWrap:true} }).setOrigin(.5);
    const backdrop = this.add.rectangle(0,0,label.width+34,label.height+22,DARK,.95).setStrokeStyle(2,GOLD,.8);
    const y = height < 360 ? height*.6 : height-104;
    this.banner = this.add.container(width/2,y,[backdrop,label]).setDepth(20);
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
    const face=this.plate(x,y,w,h,fill,border);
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
      face.on('pointerup',()=>choice.action?.());
    }
    return face;
  }

  private draw(animateEffect=true) {
    if (!this.layout?.active) return;
    this.tweens.killTweensOf(this.layout);
    this.layout.each((child:Phaser.GameObjects.GameObject)=>this.tweens.killTweensOf(child));
    this.layout.setAlpha(1);
    this.layout.removeAll(true);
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
    if (wide && (quiz || height<560 && panel.choices.length>=3 && panel.choices.length<=8)) {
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
    const needsPaging=sum(0,rows.length)>pageRoom;
    const room=needsPaging?Math.max(minHeight,pageRoom-45):pageRoom;
    if (!needsPaging) this.first=0;
    if (selectedIndex<this.first) this.first=selectedIndex;
    while (this.first<selectedIndex && sum(this.first,selectedIndex+1)>room) this.first++;
    let end=this.first;
    while (end<rows.length && (end===this.first || sum(this.first,end+1)<=room)) end++;
    const h=Math.min(clipHeight,header+sum(this.first,end)+padding+(needsPaging?42:0));
    const top=(height-h)/2;
    const dim=this.add.rectangle(x,height/2,width,height,0x101e18,.71).setInteractive();
    this.layout.addAt(dim,0);
    const tray=this.plate(x,height/2,w,h,DARK,GOLD);
    const underside=this.layout.getAt(this.layout.length-2);
    this.layout.moveTo(underside,1);
    this.layout.moveTo(tray,2);
    let cursor=top+padding;
    if (panel.caption) {
      this.label(x,cursor+(compact?10:15),panel.caption,compact?12:18,{color:'#f7cf84',fontStyle:'bold',align:'center'});
      cursor+=compact?24:35;
    }
    title.setY(cursor+title.height/2);
    cursor+=title.height+9;
    for (const line of sections) { line.setY(cursor+line.height/2);cursor+=line.height+9; }
    cursor+=3;
    this.control(x+w/2-25,top+23,compact?40:46,compact?39:43,{id:'close',label:'×',action:()=>panel.onBack?panel.onBack():this.close()},compact?24:27);
    for (let i=this.first;i<end;i++) {
      const choice=panel.choices[i];
      const face=this.control(x,cursor+rows[i]/2,actionWidth,rows[i],choice,size,choice===enabled);
      this.visibleChoices.push(face);
      cursor+=rows[i]+gap;
    }
    if (needsPaging) {
      this.label(x,cursor+18,`${this.first+1}–${end} / ${rows.length}`,compact?14:19);
      if (this.first>0) this.control(x-90,cursor+17,66,35,{id:'page-up',label:'↑',action:()=>this.page(-1)},23);
      if (end<rows.length) this.control(x+90,cursor+17,66,35,{id:'page-down',label:'↓',action:()=>this.page(1)},23);
    }
  }

  private drawTendingPanel(panel:GardenPanel,width:number,height:number,animateEffect:boolean) {
    const landscape=width>height*1.12;
    const shortLandscape=landscape && height<500;
    const inset=landscape?18:12;
    const top=shortLandscape?72:landscape?96:height<430?76:102;
    const bottom=shortLandscape?72:landscape?88:height<430?68:90;
    const panelH=Math.max(150,height-top-bottom);
    const panelW=Math.min(landscape?520:410,Math.max(240,width*(landscape?.39:.78)));
    const x=width-inset-panelW/2;
    const y=top+panelH/2;
    const compact=panelW<340 || panelH<390;
    const pad=compact?14:22;
    const bg=this.plate(x,y,panelW,panelH,DARK,0xb28750,.97).setInteractive();
    bg.setDepth(1);
    if (shortLandscape) {
      this.drawShortLandscapeTending(panel,panelW,panelH,x,y,compact,animateEffect);
      return;
    }
    const button=compact?44:52;
    this.control(x+panelW/2-pad-button/2,y-panelH/2+pad+button/2,button,button,
      {id:'close',label:'×',action:()=>panel.onBack?panel.onBack():this.close()},compact?24:29);
    const innerW=panelW-pad*2;
    let cursor=y-panelH/2+pad+button+10;
    if (panel.illustration && this.textures.exists(panel.illustration)) {
      // Mature plant panels composite the generated mature specimen onto the ground bake; the
      // bake's cache key embeds that generated art key (garden/plant/mature/map/...) whenever one
      // was used, so this is a reliable signal even though `illustration` is now always a
      // `garden-ground-illustration-...` bake key rather than the generated key itself. Give it a
      // larger slot on ordinary landscape displays while keeping the compact height cap for short
      // screens so the action buttons remain reachable.
      const maturePlantArt=panel.illustration.includes('garden/plant/mature/map/');
      const maxImageH=landscape && !shortLandscape && maturePlantArt
        ? Math.min(panelH*.32,compact?150:220)
        : Math.min(panelH*.2,compact?90:130);
      const illustration=this.add.image(x,cursor+maxImageH/2,panel.illustration);
      const scale=Math.min(innerW/illustration.width,maxImageH/illustration.height);
      illustration.setScale(scale);
      this.layout.add(illustration);
      if (panel.effect && animateEffect) this.popIllustration(illustration,scale);
      cursor+=maxImageH+8;
    }
    if (panel.caption) {
      const caption=this.label(x,cursor+9,panel.caption,compact?14:19,
        {color:'#f7cf84',fontStyle:'bold',align:'center',wordWrap:{width:innerW}});
      cursor+=Math.max(24,caption.height+8);
    }
    const title=this.label(x,cursor+24,panel.title,compact?24:32,
      {fontFamily:HEAD,fontStyle:'bold',align:'center',wordWrap:{width:innerW-24}});
    cursor+=title.height+12;
    if (panel.body) {
      const body=this.label(x,cursor+18,panel.body,compact?16:20,
        {align:'center',wordWrap:{width:innerW-12},lineSpacing:2});
      cursor+=body.height+10;
    }
    if (panel.effect) {
      const text=EFFECT_LABEL[panel.effect];
      const feedback=this.label(x,cursor+19,text,compact?18:23,
        {fontStyle:'bold',color:'#ffe19a',stroke:'#17352b',strokeThickness:4});
      feedback.setName('tending-effect');
      if (animateEffect && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.tweens.add({targets:feedback,scale:{from:.72,to:1},alpha:{from:.55,to:1},duration:380,ease:'Back.Out'});
      }
      cursor+=feedback.height+12;
    }
    const choices=panel.choices;
    const gap=compact?7:10;
    const available=Math.max(0,y+panelH/2-pad-cursor);
    const rowH=Math.min(compact?46:54,Math.max(34,(available-gap*Math.max(0,choices.length-1))/Math.max(1,choices.length)));
    let rowY=cursor+rowH/2;
    for (const choice of choices) {
      const face=this.control(x,rowY,panelW-pad*2,rowH,choice,compact?16:20,choice===this.selectedChoice());
      this.visibleChoices.push(face);
      rowY+=rowH+gap;
    }
    this.columns=1;
  }

  private drawShortLandscapeTending(panel:GardenPanel,panelW:number,panelH:number,x:number,y:number,compact:boolean,animateEffect:boolean) {
    const pad=8;
    const top=y-panelH/2;
    const bottom=y+panelH/2;
    const closeSize=34;
    this.control(x+panelW/2-pad-closeSize/2,top+pad+closeSize/2,closeSize,closeSize,
      {id:'close',label:'×',action:()=>panel.onBack?panel.onBack():this.close()},20);
    const choices=panel.choices;
    const gap=5;
    const rowH=Math.max(24,Math.min(40,(panelH*.52-gap*Math.max(0,choices.length-1))/Math.max(1,choices.length)));
    const actionsH=choices.length*rowH+Math.max(0,choices.length-1)*gap;
    const actionsTop=bottom-pad-actionsH;
    const contentTop=top+pad+closeSize+4;
    const contentH=Math.max(28,actionsTop-contentTop-5);
    const innerW=panelW-pad*2;
    const hasImage=!!panel.illustration && this.textures.exists(panel.illustration);
    const imageW=hasImage?Math.min(100,innerW*.35):0;
    const textX=x+(hasImage?imageW/2:0);
    const textW=innerW-imageW-8;
    if (hasImage) {
      const illustration=this.add.image(x-panelW/2+pad+imageW/2,contentTop+contentH/2,panel.illustration!);
      const scale=Math.min(imageW/illustration.width,contentH/illustration.height);
      illustration.setScale(scale);
      this.layout.add(illustration);
      if (panel.effect && animateEffect) this.popIllustration(illustration,scale);
    }
    let textY=contentTop+2;
    if (panel.caption) {
      this.label(textX,textY+8,panel.caption,compact?12:14,
        {color:'#f7cf84',fontStyle:'bold',align:'center',wordWrap:{width:textW}});
      textY+=18;
    }
    const titleSize=compact?17:19;
    const title=this.label(textX,textY,panel.title,titleSize,
      {fontFamily:HEAD,fontStyle:'bold',align:'center',wordWrap:{width:textW}});
    title.setY(textY+title.height/2);
    textY+=title.height+2;
    if (panel.body && textY<actionsTop-6) {
      const body=this.label(textX,textY,panel.body,compact?11:13,
        {align:'center',wordWrap:{width:textW},lineSpacing:0,maxLines:2});
      body.setY(textY+body.height/2);
      textY+=body.height+2;
    }
    if (panel.effect) {
      const label=EFFECT_LABEL[panel.effect];
      const feedback=this.label(textX,Math.min(actionsTop-9,textY+8),label,14,
        {fontStyle:'bold',color:'#ffe19a',stroke:'#17352b',strokeThickness:3});
      if (animateEffect && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.tweens.add({targets:feedback,scale:{from:.72,to:1},alpha:{from:.55,to:1},duration:380,ease:'Back.Out'});
      }
    }
    choices.forEach((choice,index)=>{
      const face=this.control(x,actionsTop+rowH/2+index*(rowH+gap),panelW-pad*2,rowH,choice,compact?12:14,
        choice===this.selectedChoice());
      this.visibleChoices.push(face);
    });
    this.columns=1;
  }

  private popIllustration(illustration:Phaser.GameObjects.Image,scale:number) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.tweens.add({targets:illustration,scaleX:{from:scale*.82,to:scale},scaleY:{from:scale*.82,to:scale},
      alpha:{from:.65,to:1},duration:360,ease:'Back.Out'});
  }

  private page(direction: number) {
    const options=this.enabledChoices();
    const index=this.focus+Math.sign(direction)*Math.max(1,this.visibleChoices.length);
    this.focus=Phaser.Math.Clamp(index,0,Math.max(0,options.length-1));
    this.draw();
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
    const {name,day,area,detail,action}=this.info;
    const top=compact?30:41;
    const small=compact?15:21;
    const buttonH=compact?43:55;
    const padding=compact?12:24;
    const identityW=compact?150:218;
    const left=this.plate(padding+identityW/2,top,identityW,buttonH,DARK,0xb28750,.94);
    left.setName('journal');
    left.setInteractive({useHandCursor:true}).on('pointerup',()=>this.play.journal());
    this.label(padding+identityW/2,top,`${name}  ·  Day ${day}`,small,{fontStyle:'bold'});
    const toolW=compact?86:118;
    this.control(width-padding-toolW/2,top,toolW,buttonH,{id:'tools',label:'Tools',action:()=>this.play.tools()},small);
    const short=height<420;
    const portrait=width<640;
    const areaY=portrait ? 83 : top;
    const maxTitleWidth=portrait?width-26:width-2*(identityW+40);
    if (!this.tending && (portrait || maxTitleWidth>230)) this.label(width/2,areaY,area,compact?18:24,
      {fontFamily:HEAD,fontStyle:'bold',align:'center',stroke:'#132c23',strokeThickness:5,wordWrap:{width:maxTitleWidth}});
    const y=height-(compact?31:43);
    const side=compact?95:155;
    this.control(padding+side/2,y,side,buttonH,{id:'advance-day',label:'Advance day',action:()=>this.play.nextDay()},small);
    if (action && !this.tending) {
      const available=width-2*(padding+side+10);
      if (available>=72) this.control(width/2,y,Math.min(available,280),buttonH,{...action,tone:'accent'},small,true);
      else this.control(width/2,y-buttonH-4,Math.min(width-32,230),buttonH,{...action,tone:'accent'},small,true);
    }
    if (detail && !short) this.label(width/2,y-buttonH-4,detail,compact?13:19,
      {fontStyle:'bold',align:'center',stroke:'#132c23',strokeThickness:4,wordWrap:{width:width-30}});
  }
}
