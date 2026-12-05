import { readShared, writeShared } from '../../shared/storage';

export type GardenPlayMode = 'quiz' | 'study';

export function readGardenPlayMode(profileId: string, date: string): GardenPlayMode | undefined {
  const selection = readShared<{ date?: string; mode?: GardenPlayMode } | null>(`jbqGarden.playMode.${profileId}`, null);
  return selection?.date === date && (selection.mode === 'quiz' || selection.mode === 'study') ? selection.mode : undefined;
}

export function writeGardenPlayMode(profileId: string, date: string, mode: GardenPlayMode): void {
  writeShared(`jbqGarden.playMode.${profileId}`, { date, mode });
}
