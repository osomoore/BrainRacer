import Phaser from 'phaser';
import { goToHub } from '../../shared/hub';
import type { DeviceInput } from '../../shared/input/deviceInput';
import { consumeFamilyJoinCode, isAdminPanelOpen, openFamilySyncPanel } from '../../shared/sync/panel';
import { familySync } from '../../shared/sync/runtime';
import { gardenVista } from './gardenVista';

const GREEN = '#173d32';

export class GardenTitleScene extends Phaser.Scene {
  private leaving=false;

  constructor(private readonly devices:DeviceInput) { super('GardenTitle'); }

  create() {
    this.leaving=false;
    this.draw();
    this.scale.on(Phaser.Scale.Events.RESIZE,this.draw,this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>this.scale.off(Phaser.Scale.Events.RESIZE,this.draw,this));
    const join=consumeFamilyJoinCode();
    if (join && familySync.enabled) openFamilySyncPanel({joinCode:join});
  }

  private draw() {
    this.children.removeAll(true);
    const w=this.scale.width,h=this.scale.height;
    const portrait=w<h;
    const bg=this.add.image(w/2,h/2,gardenVista(this,portrait));
    bg.setScale(Math.max(w/bg.width,h/bg.height));
    const titleW=Math.min(w-40,900);
    const size=Math.min(140,titleW*.23,h*.15);
    const x=w/2, y=h*(portrait?.26:.24);
    this.add.text(x,y-size*.68,'J B Q',{fontFamily:'Arial Black, Arial',fontStyle:'bold',fontSize:Math.max(18,size*.34),
      color:'#edc687',stroke:GREEN,strokeThickness:6}).setOrigin(.5);
    this.add.text(x,y,'GARDEN',{fontFamily:'Georgia, serif',fontStyle:'bold',fontSize:size,
      color:'#ffefb9',stroke:GREEN,strokeThickness:Math.max(4,size*.065),
      shadow:{offsetX:0,offsetY:5,color:'#142b22',blur:1,stroke:true,fill:true}}).setOrigin(.5).setName('garden-logo');
    const yPlay=h*(portrait?.52:.53);
    const width=Math.min(320,w-66);
    const buttonH=Math.max(54,Math.min(74,h*.085));
    this.add.rectangle(x,yPlay+5,width,buttonH,0x122b24,.85);
    const play=this.add.rectangle(x,yPlay,width,buttonH,0xe9bd73).setStrokeStyle(3,0xffedb5);
    play.setName('play').setInteractive({useHandCursor:true});
    play.on('pointerover',()=>play.setFillStyle(0xffd88e)).on('pointerout',()=>play.setFillStyle(0xe9bd73));
    play.on('pointerup',()=>this.begin());
    const font=Math.min(31,buttonH*.42);
    this.add.circle(x-width*.31,yPlay,font*.57,0x315547).setStrokeStyle(2,0xf7dda1);
    this.add.text(x-width*.31,yPlay,'A',{fontFamily:'Arial',fontStyle:'bold',fontSize:font*.65,color:'#fff4cb'}).setOrigin(.5);
    this.add.text(x+12,yPlay,'Play',{fontFamily:'Georgia, serif',fontStyle:'bold',fontSize:font,color:GREEN}).setOrigin(.5);
    this.link(16,h-48,118,'‹ All games','launcher-link',()=>goToHub());
    if(familySync.enabled)this.link(w-145,h-48,129,'Family sync','family-sync',()=>openFamilySyncPanel());
  }

  private link(x:number,y:number,w:number,text:string,id:string,run:()=>void) {
    const bg=this.add.rectangle(x+w/2,y+20,w,40,0x17372c,.93).setStrokeStyle(1,0xc0ad70);
    bg.setName(id).setInteractive({useHandCursor:true}).on('pointerup',run);
    this.add.text(x+w/2,y+20,text,{fontFamily:'Trebuchet MS, Arial',fontStyle:'bold',fontSize:16,color:'#ffebbd'}).setOrigin(.5);
  }

  private begin() {
    if(this.leaving || isAdminPanelOpen())return;
    this.leaving=true;
    this.scene.start('GardenProfiles');
  }
  update() {
    if(this.leaving || isAdminPanelOpen())return;
    for(const event of this.devices.poll()) {
      if(event.type!=='action')continue;
      if(event.action==='confirm'||event.action==='menu'){this.begin();break;}
      if(event.action==='back'){this.leaving=true;goToHub();break;}
      if(event.action==='leftFace'&&familySync.enabled){openFamilySyncPanel();break;}
    }
  }
}
