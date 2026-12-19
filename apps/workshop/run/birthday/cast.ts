import type Phaser from 'phaser';
import { bakeCanvas } from '../../art/bake';
import { paintBirthdayCast } from '../../art/faery/birthdayCastPaint';

type Role = 'cinderella' | 'prince' | 'rapunzel' | 'snow-white' | 'queen' | 'gerda' | 'kai' | 'aurora' | 'jack' | 'giant' | 'goose' | 'hansel' | 'gretel' | 'witch' | 'mermaid' | 'belle' | 'beast' | 'thumbelina' | 'flower-folk';
type Look = { coat: string; hair: string; skin?: string; dress?: boolean; crown?: boolean; scale?: number };

const LOOKS: Record<Role, Look> = {
  cinderella: { coat: '#6c8bd8', hair: '#80512e', dress: true }, prince: { coat: '#66844c', hair: '#624733', crown: true },
  rapunzel: { coat: '#a54dc0', hair: '#d99c35', dress: true }, 'snow-white': { coat: '#df4e62', hair: '#302342', dress: true }, queen: { coat: '#713e9c', hair: '#372946', crown: true },
  gerda: { coat: '#b34f70', hair: '#6d452f', dress: true }, kai: { coat: '#547caa', hair: '#684a37' }, aurora: { coat: '#df7d9f', hair: '#a77a38', dress: true },
  jack: { coat: '#577c48', hair: '#76553a' }, giant: { coat: '#64804a', hair: '#795b40', scale: 1.35 }, goose: { coat: '#fff0c9', hair: '#d39d38', scale: 0.62 },
  hansel: { coat: '#d89a40', hair: '#674530' }, gretel: { coat: '#689ad0', hair: '#8d552f', dress: true }, witch: { coat: '#715097', hair: '#31293e', crown: true },
  mermaid: { coat: '#319eaa', hair: '#a45049', dress: true }, belle: { coat: '#d2a93d', hair: '#69402b', dress: true }, beast: { coat: '#5c6f45', hair: '#49392f', scale: 1.18 },
  thumbelina: { coat: '#e17eaa', hair: '#bc8050', dress: true, scale: 0.72 }, 'flower-folk': { coat: '#65ad60', hair: '#8c5836', dress: true, scale: 0.62 },
};

function specFor(role: Role) {
  const look = LOOKS[role];
  const w = role === 'goose' ? 160 : role === 'beast' || role === 'giant' ? 150 : 112;
  return { key: `birthday:cast:${role}`, w, h: role === 'goose' ? 104 : 184, look };
}

export function birthdayCastTexture(scene: Phaser.Scene, role: Role): { key: string; scale: number } {
  const { key, w, h, look } = specFor(role);
  if (scene.textures.exists(key)) return { key, scale: look.scale ?? 1 };
  bakeCanvas(scene, key, w * 2, h * 2, (g) => {
    g.save();
    g.scale(2, 2);
    g.lineWidth = 5; g.strokeStyle = '#30283f'; g.lineJoin = 'round';
    if (role === 'goose') {
      g.fillStyle = '#fff5dc'; g.beginPath(); g.ellipse(81, 64, 48, 25, -0.08, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(97, 51); g.quadraticCurveTo(103, 22, 117, 24); g.lineTo(128, 36); g.lineTo(119, 57); g.fill(); g.stroke();
      g.fillStyle = '#fff5dc'; g.beginPath(); g.ellipse(123, 24, 16, 13, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#e8a33d'; g.beginPath(); g.moveTo(135, 21); g.lineTo(158, 27); g.lineTo(136, 32); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#273148'; g.beginPath(); g.arc(127, 19, 2.8, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#c87f31'; g.lineWidth = 5; g.beginPath(); g.moveTo(62, 82); g.lineTo(58, 98); g.moveTo(96, 83); g.lineTo(99, 98); g.stroke();
      g.restore();
      return;
    }
    g.translate((w - 112) / 2, 0);
    // Hair, face, neck, and a costume silhouette make named story roles visually distinct at a glance.
    g.fillStyle = look.hair; g.beginPath(); g.ellipse(56, 37, 26, 30, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = look.skin ?? '#f1c99b'; g.beginPath(); g.ellipse(57, 43, 19, 23, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#263248'; g.beginPath(); g.arc(64, 40, 2.8, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#a45f5c'; g.lineWidth = 2; g.beginPath(); g.arc(64, 49, 5, 0.15, 1.55); g.stroke();
    g.fillStyle = look.skin ?? '#f1c99b'; g.fillRect(50, 62, 15, 17);
    g.strokeStyle = '#30283f'; g.lineWidth = 4;
    if (role !== 'mermaid') {
      g.fillStyle = '#604333';
      for (const x of [43, 69]) {
        g.beginPath(); g.ellipse(x, 167, 9, 10, -0.2, 0, Math.PI * 2); g.fill(); g.stroke();
      }
    }
    g.fillStyle = look.coat; g.beginPath();
    if (role === 'mermaid') { g.moveTo(43, 74); g.lineTo(70, 74); g.lineTo(66, 123); g.lineTo(97, 155); g.lineTo(63, 149); g.lineTo(43, 176); g.lineTo(51, 143); g.lineTo(32, 123); }
    else if (look.dress) {
      g.moveTo(43, 74); g.quadraticCurveTo(55, 83, 70, 74);
      g.lineTo(66, 103); g.quadraticCurveTo(70, 123, 97, 155);
      g.quadraticCurveTo(64, 177, 20, 155); g.quadraticCurveTo(40, 128, 47, 103);
    }
    else { g.moveTo(43, 74); g.lineTo(70, 74); g.lineTo(83, 151); g.lineTo(32, 151); }
    g.closePath(); g.fill(); g.stroke();
    if (look.dress) {
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(47, 82); g.lineTo(54, 109); g.lineTo(72, 109);
      g.lineWidth = 12; g.stroke();
      g.strokeStyle = look.skin ?? '#f1c99b'; g.lineWidth = 8; g.stroke();
      g.strokeStyle = '#30283f'; g.lineWidth = 3; g.fillStyle = look.coat;
      g.beginPath(); g.ellipse(46, 82, 9, 11, -0.2, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    g.fillStyle = look.hair; g.beginPath(); g.ellipse(49, 17, 23, 12, -0.1, Math.PI, Math.PI * 2); g.fill();
    if (look.crown) { g.fillStyle = '#e5bf55'; g.beginPath(); g.moveTo(36, 20); g.lineTo(37, 2); g.lineTo(49, 13); g.lineTo(57, 0); g.lineTo(67, 14); g.lineTo(78, 2); g.lineTo(78, 21); g.closePath(); g.fill(); g.stroke(); }
    if (role === 'witch') { g.fillStyle = '#38264f'; g.beginPath(); g.moveTo(26, 23); g.lineTo(57, -6); g.lineTo(86, 23); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#a34c75'; g.beginPath(); g.ellipse(57, 23, 37, 7, 0, 0, Math.PI * 2); g.fill(); g.stroke(); }
    if (role === 'beast' || role === 'giant') {
      g.fillStyle = look.hair; g.beginPath(); g.moveTo(37, 25); g.lineTo(32, 3); g.lineTo(50, 20); g.moveTo(66, 20); g.lineTo(83, 2); g.lineTo(78, 28); g.fill(); g.stroke();
      g.fillStyle = '#faf1d9'; g.beginPath(); g.moveTo(52, 77); g.lineTo(57, 90); g.lineTo(62, 77); g.fill(); g.stroke();
    }
    g.restore();
  });
  paintBirthdayCast(scene, key, role);
  return { key, scale: look.scale ?? 1 };
}

export function birthdayCastRoles(story: string): readonly [Role, Role?] {
  const roles: Record<string, readonly [Role, Role?]> = {
    cinderella: ['cinderella', 'prince'], rapunzel: ['rapunzel', 'prince'], 'snow-white': ['snow-white', 'queen'],
    'sleeping-beauty': ['aurora', 'prince'], jack: ['jack', 'giant'], 'hansel-gretel': ['hansel', 'gretel'],
    mermaid: ['mermaid', 'flower-folk'], 'snow-queen': ['gerda', 'kai'], 'beauty-beast': ['belle', 'beast'], thumbelina: ['thumbelina', 'flower-folk'],
  };
  return roles[story] ?? ['cinderella'];
}

export function birthdayStageCast(story: string, stage: string): readonly [Role?, Role?, Role?] {
  const defaultPair = birthdayCastRoles(story);
  switch (story) {
    case 'cinderella': return stage === 'ball' ? ['cinderella', 'prince'] : ['cinderella'];
    case 'rapunzel': return stage === 'brambles' ? [] : ['rapunzel'];
    case 'snow-white': return stage === 'queen' ? [undefined, 'queen'] : stage === 'spell' ? ['snow-white'] : [];
    case 'sleeping-beauty': return stage === 'court' ? ['aurora'] : [];
    case 'jack': return stage === 'giant' ? ['jack', 'giant'] : stage === 'goose' ? ['jack', 'goose'] : ['jack'];
    case 'hansel-gretel': return stage === 'house' ? [] : stage === 'witch' ? ['hansel', 'gretel', 'witch'] : ['hansel', 'gretel'];
    case 'mermaid': return ['mermaid'];
    case 'snow-queen': return stage === 'kai' ? ['gerda', 'kai'] : stage === 'storm' ? ['gerda'] : [];
    case 'beauty-beast': return stage === 'rose' ? ['belle', 'beast', 'prince'] : stage === 'beast' ? ['belle', 'beast'] : ['belle'];
    case 'thumbelina': return stage === 'celebration' ? ['thumbelina', 'flower-folk'] : ['thumbelina'];
    default: return defaultPair;
  }
}

export type BirthdayCastRole = Role;
