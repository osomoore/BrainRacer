export function decodePng(buffer: Buffer, source?: string, expectedSize?: number | null): { width: number; height: number; pixels: Buffer };
export function packAtlases(options: { inputDir: string; outputDir: string; map?: string; stage?: string; youngDir?: string; groundDir?: string }): Promise<Array<{
  theme: string; frameCount: number; width: number; height: number; json: string; png: string;
}>>;
