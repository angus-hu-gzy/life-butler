import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { db, type LifeButlerDB } from '@/repositories/db';
import type { IAttachmentStorage, SavedAttachmentResult } from '@/repositories/interfaces';

function splitDataUrl(dataUrl: string): { mimeType: string; base64: string } {
  const match = /^data:([^;]+);base64,(.*)$/s.exec(dataUrl);
  if (match) {
    return { mimeType: match[1], base64: match[2] };
  }
  return { mimeType: 'image/jpeg', base64: dataUrl };
}

function estimateBase64Bytes(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export async function compressImageDataUrl(
  dataUrl: string,
  maxEdge = 1600,
  quality = 0.82,
): Promise<{ dataUrl: string; mimeType: string; width: number; height: number; sizeBytes: number }> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    const parsed = splitDataUrl(dataUrl);
    return {
      dataUrl: `data:${parsed.mimeType};base64,${parsed.base64}`,
      mimeType: parsed.mimeType,
      width: 0,
      height: 0,
      sizeBytes: estimateBase64Bytes(parsed.base64),
    };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxEdge || height > maxEdge) {
        if (width >= height) {
          height = Math.round((height * maxEdge) / width);
          width = maxEdge;
        } else {
          width = Math.round((width * maxEdge) / height);
          height = maxEdge;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        const parsed = splitDataUrl(dataUrl);
        resolve({
          dataUrl,
          mimeType: parsed.mimeType,
          width: img.width,
          height: img.height,
          sizeBytes: estimateBase64Bytes(parsed.base64),
        });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const outUrl = canvas.toDataURL('image/jpeg', quality);
      const parsed = splitDataUrl(outUrl);
      resolve({
        dataUrl: outUrl,
        mimeType: 'image/jpeg',
        width,
        height,
        sizeBytes: estimateBase64Bytes(parsed.base64),
      });
    };
    img.onerror = () => {
      const parsed = splitDataUrl(dataUrl);
      resolve({
        dataUrl,
        mimeType: parsed.mimeType,
        width: 0,
        height: 0,
        sizeBytes: estimateBase64Bytes(parsed.base64),
      });
    };
    img.src = dataUrl;
  });
}

export class WebAttachmentStorage implements IAttachmentStorage {
  private readonly database: LifeButlerDB;

  constructor(database: LifeButlerDB = db) {
    this.database = database;
  }

  async save(attachmentId: string, dataUrl: string): Promise<SavedAttachmentResult> {
    const compressed = await compressImageDataUrl(dataUrl);
    const parsed = splitDataUrl(compressed.dataUrl);
    const storageKey = `attachments/${attachmentId}.jpg`;
    await this.database.attachmentBlobs.put({
      key: storageKey,
      mimeType: compressed.mimeType,
      dataBase64: parsed.base64,
      sizeBytes: compressed.sizeBytes,
      createdAt: new Date().toISOString(),
    });
    return {
      storageKey,
      mimeType: compressed.mimeType,
      width: compressed.width,
      height: compressed.height,
      sizeBytes: compressed.sizeBytes,
    };
  }

  async readAsDataUrl(storageKey: string): Promise<string | null> {
    const record = await this.database.attachmentBlobs.get(storageKey);
    if (!record) return null;
    return `data:${record.mimeType};base64,${record.dataBase64}`;
  }

  async getDisplayUrl(storageKey: string): Promise<string | null> {
    return this.readAsDataUrl(storageKey);
  }

  async remove(storageKey: string): Promise<void> {
    await this.database.attachmentBlobs.delete(storageKey);
  }

  async listKeys(): Promise<string[]> {
    return (await this.database.attachmentBlobs.toCollection().primaryKeys()) as string[];
  }

  async saveRawBase64(storageKey: string, mimeType: string, dataBase64: string): Promise<void> {
    await this.database.attachmentBlobs.put({
      key: storageKey,
      mimeType,
      dataBase64,
      sizeBytes: estimateBase64Bytes(dataBase64),
      createdAt: new Date().toISOString(),
    });
  }

  async readRawBase64(storageKey: string): Promise<{ mimeType: string; dataBase64: string } | null> {
    const record = await this.database.attachmentBlobs.get(storageKey);
    if (!record) return null;
    return { mimeType: record.mimeType, dataBase64: record.dataBase64 };
  }
}

export class AndroidAttachmentStorage implements IAttachmentStorage {
  async save(attachmentId: string, dataUrl: string): Promise<SavedAttachmentResult> {
    const compressed = await compressImageDataUrl(dataUrl);
    const parsed = splitDataUrl(compressed.dataUrl);
    const storageKey = `attachments/${attachmentId}.jpg`;
    await Filesystem.writeFile({
      path: storageKey,
      data: parsed.base64,
      directory: Directory.Data,
      recursive: true,
    });
    return {
      storageKey,
      mimeType: compressed.mimeType,
      width: compressed.width,
      height: compressed.height,
      sizeBytes: compressed.sizeBytes,
    };
  }

  async readAsDataUrl(storageKey: string): Promise<string | null> {
    try {
      const result = await Filesystem.readFile({
        path: storageKey,
        directory: Directory.Data,
      });
      const base64 = typeof result.data === 'string' ? result.data : '';
      return base64 ? `data:image/jpeg;base64,${base64}` : null;
    } catch {
      return null;
    }
  }

  async getDisplayUrl(storageKey: string): Promise<string | null> {
    try {
      const uri = await Filesystem.getUri({
        path: storageKey,
        directory: Directory.Data,
      });
      return Capacitor.convertFileSrc(uri.uri);
    } catch {
      return this.readAsDataUrl(storageKey);
    }
  }

  async remove(storageKey: string): Promise<void> {
    try {
      await Filesystem.deleteFile({
        path: storageKey,
        directory: Directory.Data,
      });
    } catch {
      // 文件不存在时静默忽略
    }
  }

  async listKeys(): Promise<string[]> {
    try {
      const res = await Filesystem.readdir({
        path: 'attachments',
        directory: Directory.Data,
      });
      return res.files.map((f) => `attachments/${f.name}`);
    } catch {
      return [];
    }
  }

  async saveRawBase64(storageKey: string, _mimeType: string, dataBase64: string): Promise<void> {
    await Filesystem.writeFile({
      path: storageKey,
      data: dataBase64,
      directory: Directory.Data,
      recursive: true,
    });
  }

  async readRawBase64(storageKey: string): Promise<{ mimeType: string; dataBase64: string } | null> {
    try {
      const result = await Filesystem.readFile({
        path: storageKey,
        directory: Directory.Data,
      });
      const dataBase64 = typeof result.data === 'string' ? result.data : '';
      return dataBase64 ? { mimeType: 'image/jpeg', dataBase64 } : null;
    } catch {
      return null;
    }
  }
}

export const attachmentStorage: IAttachmentStorage = Capacitor.isNativePlatform()
  ? new AndroidAttachmentStorage()
  : new WebAttachmentStorage(db);
