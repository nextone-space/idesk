// Types for shared/labels.js (plain JS, used by the server too).
export interface LabelColor { readonly name: string; bg: string; fg: string; dot: string }
export type LabelColorId = 'gray' | 'red' | 'orange' | 'yellow' | 'green' | 'teal' | 'blue' | 'purple' | 'pink';
export const LABEL_COLORS: Record<LabelColorId, LabelColor>;
export const LABEL_COLOR_IDS: LabelColorId[];
export const DEFAULT_LABEL_COLOR: LabelColorId;
export function labelColor(id: string | null | undefined): LabelColor;
export const LABEL_NAME_MAX: number;
export const LABELS_PER_ITEM_MAX: number;
export function cleanLabelName(s: unknown): string;
export function labelKey(s: unknown): string;
