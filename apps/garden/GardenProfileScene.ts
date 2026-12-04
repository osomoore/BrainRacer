import Phaser from 'phaser';
import { readShared, writeShared } from '../../shared/storage';
import { createProfile, getProfile, listProfiles, PROFILE_NAME, resolveActiveProfileId, type PlayerProfile } from '../../shared/profiles';
import type { DeviceAction, DeviceInput } from '../../shared/input/deviceInput';
import { isAdminPanelOpen, openFamilySyncPanel } from '../../shared/sync/panel';
import { familySync } from '../../shared/sync/runtime';
import { LetterPicker, type PickerResult } from '../../shared/ui/menu/LetterPicker';
import { FONT_HEAD } from '../../shared/ui/menu/style';
import { gardenVista } from './gardenVista';
import { readGarden } from './storage';

const LAST_PROFILE = 'jbqGarden.lastProfile';

/** Select or create a shared family profile before opening its Garden. */
export class GardenProfileScene extends Phaser.Scene {
  private profiles: PlayerProfile[] = [];
  private cursor = 0;
  private leaving = false;
  private creating = false;
  private picker?: LetterPicker;
  private status?: Phaser.GameObjects.Text;
  private columns=2;

  constructor(private readonly devices: DeviceInput) { super('GardenProfiles'); }

  create(): void {
    this.leaving=false; this.creating=false;
    const last=readShared<string|undefined>(LAST_PROFILE,undefined);
    this.profiles=listProfiles(); this.cursor=Math.max(0,this.profiles.findIndex(p=>p.id===last));
    this.draw();
    const unsub=familySync.subscribeProfiles(()=>{ if (!this.leaving && !this.creating) { const id=this.profiles[this.cursor]?.id; this.profiles=listProfiles(); this.cursor=Math.max(0,this.profiles.findIndex(p=>p.id===id)); this.draw(); }});
    this.events.once(Phaser.Scenes.Events.SHUTDOWN,unsub);
    this.scale.on(Phaser.Scale.Events.RESIZE,this.draw,this);
    window.addEventListener('keydown',this.typeName,true);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>{
      this.scale.off(Phaser.Scale.Events.RESIZE,this.draw,this);
      window.removeEventListener('keydown',this.typeName,true);
    });
  }

  private clear(): void { this.picker?.destroy(); this.picker=undefined; this.children.removeAll(true); }
  private draw(): void {
    if (this.creating) { this.drawCreate(); return; }
    this.clear();
    const w=this.scale.width,h=this.scale.height;
    this.backdrop(w,h);
    this.add.text(w/2,Math.max(52,h*.11),'Choose a player',{fontFamily:'Georgia, serif',fontStyle:'bold',
      fontSize:Math.max(28,Math.min(59,w*.087)),color:'#ffedb9',stroke:'#173d32',strokeThickness:6}).setOrigin(.5).setName('profile-heading');
    const columns=w>850?Math.min(4,Math.max(1,Math.floor(w/270))):2;
    this.columns=columns;
    const gap=Math.min(24,w*.025), cardW=Math.min(260,(w-gap*(columns+1))/columns), cardH=Math.max(74,Math.min(108,h*.12));
    const rows=Math.max(1,Math.floor((h*.56)/(cardH+18))), pageSize=columns*rows;
    const page=Math.floor(this.cursor/pageSize), start=page*pageSize, shown=this.profiles.slice(start,start+pageSize);
    const originY=Math.max(145,h*.27), rowGap=Math.min(140,(h*.52)/rows);
    shown.forEach((profile,i)=>{
      const row=Math.floor(i/columns), col=i%columns, rowLen=Math.min(columns,shown.length-row*columns);
      const x=w/2+(col-(rowLen-1)/2)*(cardW+gap), y=originY+row*rowGap;
      const active=this.cursor===start+i;
      const bg=this.add.rectangle(x,y,cardW,cardH,active?0xb67f42:0x214b3c,.98).setStrokeStyle(active?4:2,active?0xffe5a6:0xa7bc87).setInteractive({useHandCursor:true});
      bg.setName(`profile:${profile.id}`); bg.on('pointerdown',()=>this.choose(start+i));
      this.add.text(x,y,profile.name,{fontFamily:FONT_HEAD,fontSize:`${Math.max(28,Math.min(40,cardW*.16))}px`,color:'#ffffff',stroke:'#173d42',strokeThickness:6}).setOrigin(.5).setName(`profile-label:${profile.id}`);
    });
    const newY=Math.min(h*.83,originY+Math.max(1,shown.length?Math.ceil(shown.length/columns):1)*rowGap+15);
    this.actionButton(w/2,newY,Math.min(450,w*.78),Math.max(52,Math.min(79,h*.1)),'New profile',0xecc477,'new-profile',()=>this.startCreate());
    const footer=Math.min(160,(w-48)/2);
    this.actionButton(16+footer/2,h-33,footer,44,'Back',0x315b46,'back',()=>this.scene.start('GardenTitle'),18);
    if (familySync.enabled) this.actionButton(w-16-footer/2,h-33,footer,44,'Family sync',0x315b46,'family-sync',()=>openFamilySyncPanel(),18);
    if (this.profiles.length>pageSize) {
      this.actionButton(w/2-66,h-88,114,36,'‹ Previous',0x315b46,'prev-page',()=>this.moveCursor(Math.max(0,start-pageSize)),16).setAlpha(page?1:.45);
      this.actionButton(w/2+66,h-88,114,36,'Next ›',0x315b46,'next-page',()=>this.moveCursor(Math.min(this.profiles.length-1,start+pageSize)),16).setAlpha(start+pageSize<this.profiles.length?1:.45);
    }
  }

  private drawCreate(): void {
    const initial=this.picker?.value;
    this.clear(); const w=this.scale.width,h=this.scale.height; this.backdrop(w,h);
    const wide=w>=570 && w>h*1.32;
    const heading=wide?w*.79:w/2;
    this.add.text(heading,wide?h*.27:Math.max(37,h*.09),'Name your player',{fontFamily:'Georgia, serif',fontStyle:'bold',
      fontSize:wide?Math.max(24,Math.min(47,w*.037)):Math.max(26,Math.min(52,w*.078)),
      color:'#ffedb9',stroke:'#173d32',strokeThickness:6,align:'center',wordWrap:{width:wide?w*.34:w-24}}).setOrigin(.5);
    this.picker=new LetterPicker(this,wide?w*.31:w/2,wide?Math.max(16,h*.06):Math.max(66,h*.19),
      {initial,maxLen:PROFILE_NAME.maxLen,color:0x9a7342,keyboardTyping:false});
    this.picker.setScale(wide?Math.min(.98,(w*.61-26)/900,(h-55)/790):Math.min(.83,(w-28)/900,(h*.59)/790));
    this.actionButton(heading,h*(wide?.64:.83),wide?Math.min(350,w*.34):Math.min(350,w*.78),Math.max(43,h*.075),
      'Create profile',0xecc477,'create-profile',()=>this.createChosen(),wide&&w<760?18:23);
    this.actionButton(wide?heading:72,h-(wide?53:33),110,44,'Back',0x315b46,'back',()=>{this.creating=false;this.draw();},18);
    this.status=this.add.text(heading,h*(wide?.47:.76),'',{fontFamily:'Arial',fontSize:w<640?15:21,color:'#ffedb9',stroke:'#173d32',strokeThickness:3,
      align:'center',wordWrap:{width:wide?w*.34:w-25}}).setOrigin(.5);
  }

  private backdrop(w:number,h:number):void {
    const image=this.add.image(w/2,h/2,gardenVista(this,w<h));
    image.setScale(Math.max(w/image.width,h/image.height));
    this.add.rectangle(w/2,h/2,w,h,0x102c24,.59);
  }
  private actionButton(x:number,y:number,w:number,h:number,label:string,color:number,name:string,action:()=>void,size=30):Phaser.GameObjects.Rectangle {
    const b=this.add.rectangle(x,y,w,h,color).setStrokeStyle(4,0xfff2bd).setInteractive({useHandCursor:true}); b.setName(name); b.on('pointerdown',action);
    this.add.text(x,y,label,{fontFamily:'Trebuchet MS, Arial, sans-serif',fontSize:size,fontStyle:'bold',
      color:color===0xecc477?'#173d32':'#ffebbd'}).setOrigin(.5);return b;
  }
  private moveCursor(i:number):void { this.cursor=Phaser.Math.Clamp(i,0,Math.max(0,this.profiles.length-1)); this.draw(); }
  private startCreate():void { this.creating=true; this.draw(); }
  private createChosen():void {
    const name=this.picker?.value.trim()??''; const profile=createProfile(name);
    if(!profile){this.status?.setText('Enter a name using letters and spaces.');return;}
    this.creating=false; this.chooseProfile(profile);
  }
  private async choose(index:number):Promise<void> { const profile=this.profiles[index]; if(profile) await this.chooseProfile(profile); }
  private async chooseProfile(profile:PlayerProfile):Promise<void> {
    if(this.leaving)return; this.leaving=true;
    this.add.text(this.scale.width/2,this.scale.height*.14,'Opening garden…',{fontFamily:'Trebuchet MS, Arial',fontSize:22,
      backgroundColor:'#19382c',padding:{x:15,y:8},color:'#ffebbd'}).setOrigin(.5);
    try { if(familySync.enabled && familySync.state.code && navigator.onLine!==false) await familySync.syncNow(profile.id); }
    catch(error){ console.warn('Garden family sync will continue when online.',error); }
    const current=getProfile(resolveActiveProfileId(profile.id));
    if(!current){this.leaving=false;this.profiles=listProfiles();this.moveCursor(0);return;}
    writeShared(LAST_PROFILE,current.id);
    if (readGarden(current.id)?.edition!=='phaser') this.scene.start('GardenSetup',{profile:current,mode:'first'});
    else this.scene.start('GardenPlay',{profile:current});
  }
  private action(action:DeviceAction):void {
    if(this.creating){
      if(action==='menu'){this.createChosen();return;}
      const r:PickerResult=this.picker?.handle({navX:action==='left'?-1:action==='right'?1:0,navY:action==='up'?-1:action==='down'?1:0,confirm:action==='confirm',back:action==='back'})??'none';
      if(r==='done')this.createChosen(); else if(r==='cancel'){this.creating=false;this.draw();} return;
    }
    if(action==='left')this.moveCursor(this.cursor-1); else if(action==='right')this.moveCursor(this.cursor+1);
    else if(action==='up')this.moveCursor(this.cursor-this.columns); else if(action==='down')this.moveCursor(this.cursor+this.columns);
    else if(action==='confirm'){ if(this.profiles.length)this.choose(this.cursor); else this.startCreate(); }
    else if(action==='back')this.scene.start('GardenTitle'); else if(action==='menu')this.startCreate();
    else if(action==='leftFace' && familySync.enabled)openFamilySyncPanel();
  }
  private typeName = (event:KeyboardEvent) => {
    if(!this.creating || this.leaving || isAdminPanelOpen() || event.ctrlKey || event.metaKey || event.altKey)return;
    const key=event.key;
    if (key==='Enter') this.createChosen();
    else if (key==='Escape') {this.creating=false;this.draw();}
    else if (key==='Backspace') this.action('back');
    else if (key.startsWith('Arrow')) this.action(key.slice(5).toLowerCase() as DeviceAction);
    else if (/^\p{L}$/u.test(key)||key===' ') this.picker?.typeText(key);
    else return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  update():void {
    if(this.leaving||isAdminPanelOpen())return;
    const tap=this.picker?.handle({navX:0,navY:0,confirm:false,back:false});
    if(tap==='done'){this.createChosen();return;}
    for(const event of this.devices.poll())if(event.type==='action')this.action(event.action);
  }
}
