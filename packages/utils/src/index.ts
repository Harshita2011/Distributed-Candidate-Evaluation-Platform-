import { randomUUID } from 'crypto';

export const requestId = (): string => randomUUID();

export const nowIso = (): string => new Date().toISOString();

export const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(value, max));