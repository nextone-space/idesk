import type { ShortcutType } from '../types';
interface Look { label: string; bg: string; fg: string; letter: string }
interface SpaceLook { label: string; bg: string; fg: string; paper: string; dot: string; dark: string; darkFg: string }
export interface ParsedLink { url: string; title: string; domain: string; type: ShortcutType; raw: string }
export const SPACES: Record<'web' | 'mkt' | 'learn' | 'me', SpaceLook>;
export const SPACE_IDS: ('web' | 'mkt' | 'learn' | 'me')[];
export function space(id: string): SpaceLook;
export const SHORTCUT_LOOK: Record<ShortcutType, Look>;
export const SHORTCUT_ORDER: ShortcutType[];
export const APP_NAMES: Record<string, string>;
export function detectShortcut(raw: unknown): ShortcutType | null;
export function toFileUri(path: string): string;
export function buildShortcut(raw: unknown): { type: ShortcutType; uri: string; name: string; display: string } | null;
export function parseLink(text: unknown): ParsedLink | null;
export function stripLink(text: unknown): string;
export function fold(text: unknown): string;
export function matches(query: unknown, ...hay: unknown[]): boolean;
