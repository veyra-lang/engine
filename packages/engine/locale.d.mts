import type { Frame } from './play/index.mjs'
export type Message =
  string | ({ other: string } & Partial<Record<'zero' | 'one' | 'two' | 'few' | 'many', string>>)
export interface Translator {
  readonly locale: string
  use(language: string): boolean
  number(value: number, digits?: number): string
  text(key: string, values?: Record<string, string | number>, previous?: string): string
  frame(source: Frame): Frame
}
export function createTranslator(
  catalogues: Record<string, Record<string, Message>>,
  options?: { locale?: string; fallback?: string },
): Translator
