import { type StorageDisk, StorageFileNotFoundError } from '@nestjs/storage';
import type {
  FileStore,
  UploadTicket,
} from '../../application/ports/external.js';

/** FileStore sobre un disco de @nestjs/storage con enlaces firmados servidos por la API. */
export class DiskFileStore implements FileStore {
  constructor(private readonly disk: StorageDisk) {}

  async uploadTicket(
    key: string,
    file: { contentType: string; size: number },
  ): Promise<UploadTicket> {
    const ticket = await this.disk.signedUpload(key, {
      contentType: file.contentType,
      contentLength: file.size,
      expiresIn: '15m',
    });
    return {
      url: ticket.url,
      method: ticket.method,
      headers: ticket.headers,
      expiresAt: ticket.expiresAt,
    };
  }

  async inspect(
    key: string,
  ): Promise<{ size: number; head: Uint8Array } | null> {
    try {
      const { size } = await this.disk.stat(key);
      if (size === 0) return { size, head: new Uint8Array() };
      // Solo los primeros bytes: bastan para reconocer el formato.
      const { body } = await this.disk.get(key, {
        range: { start: 0, end: Math.min(size, 16) - 1 },
      });
      const chunks: Buffer[] = [];
      for await (const chunk of body)
        chunks.push(Buffer.from(chunk as Uint8Array));
      const head = new Uint8Array(Buffer.concat(chunks));
      return { size, head };
    } catch (error) {
      if (error instanceof StorageFileNotFoundError) return null;
      throw error;
    }
  }

  downloadUrl(
    key: string,
    options: { filename: string; inline: boolean },
  ): Promise<string> {
    return this.disk.signedUrl(key, {
      expiresIn: '5m',
      filename: options.filename,
      disposition: options.inline ? 'inline' : 'attachment',
    });
  }

  delete(key: string): Promise<void> {
    return this.disk.delete(key);
  }

  async *keysStoredBefore(before: Date): AsyncIterable<string> {
    for await (const entry of this.disk.listAll()) {
      if (entry.lastModified < before) yield entry.key;
    }
  }
}
