import '../shared/offline';
import type Phaser from 'phaser';
import { bootRacer } from './launch';

const devModules = import.meta.glob<{ default: typeof Phaser.Scene }>('./scenes/dev/*.ts', { eager: true });
bootRacer(Object.values(devModules).map((module) => module.default).filter(Boolean));
