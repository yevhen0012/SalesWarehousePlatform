import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import { env } from './env';

const ALG = 'aes-256-gcm';
const IV_LEN = 12;
const TAG_LEN = 16;
const KEY_LEN = 32;

@Injectable()
export class TokenEncryptionService {
  private getKey(): Buffer | null {
    const hex = env.tokenEncryptionKey?.replace(/\s/g, '');
    if (!hex || hex.length !== KEY_LEN * 2) return null;
    try {
      return Buffer.from(hex, 'hex');
    } catch {
      return null;
    }
  }

  encrypt(plaintext: string): string {
    const key = this.getKey();
    if (!key) return plaintext;
    const iv = crypto.randomBytes(IV_LEN);
    const cipher = crypto.createCipheriv(ALG, key, iv);
    const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('base64')}:${Buffer.concat([enc, tag]).toString('base64')}`;
  }

  decrypt(ciphertext: string): string {
    const key = this.getKey();
    if (!key || !ciphertext.includes(':')) return ciphertext;
    try {
      const [ivB64, encB64] = ciphertext.split(':');
      const iv = Buffer.from(ivB64, 'base64');
      const buf = Buffer.from(encB64, 'base64');
      const tag = buf.subarray(buf.length - TAG_LEN);
      const enc = buf.subarray(0, buf.length - TAG_LEN);
      const decipher = crypto.createDecipheriv(ALG, key, iv);
      decipher.setAuthTag(tag);
      return decipher.update(enc) + decipher.final('utf8');
    } catch {
      return ciphertext;
    }
  }
}
