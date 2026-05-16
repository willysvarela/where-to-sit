const frames = new Map<string, ArrayBuffer>();

export function storeFrame(cameraId: string, data: ArrayBuffer) {
  frames.set(cameraId, data);
}

export function getFrame(cameraId: string): ArrayBuffer | null {
  return frames.get(cameraId) ?? null;
}
