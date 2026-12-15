export type ModeId = 'A' | 'B' | 'C' | 'D' | 'E';
export type SpaceId = 'web' | 'mkt' | 'learn' | 'me';
export type TaskStatus = 'todo' | 'doing' | 'done';
export type ShortcutType = 'web' | 'folder' | 'app';

export interface Link { id?: string; url: string; title: string; domain: string; type?: ShortcutType }
export interface Step { id: string; label: string; done: boolean }
export interface Task {
  id: string; title: string; space: SpaceId; status: TaskStatus; due: string | null; priority: boolean; pos: number;
  createdAt: string; updatedAt: string; doneAt: string | null; links: Link[]; steps: Step[]; labels: string[];
}
export interface Note { id: string; title: string; body: string; space: SpaceId; pinned: boolean; createdAt: string; updatedAt: string; links: Link[]; labels: string[] }
/** A user's own label (Nhãn); tasks and notes hold label ids. color: shared/labels.js LABEL_COLORS. */
export interface Label { id: string; name: string; color: string; pos: number }
export interface Shortcut { id: string; type: ShortcutType; uri: string; name: string; display: string; pos: number }
export interface LinkPreview { type: ShortcutType; uri: string; title: string; sub: string; raw: string; name: string }
export interface Message {
  id: string; role: 'user' | 'assistant'; text: string; voiceDur: string | null; link: LinkPreview | null;
  actions: ('task' | 'note' | 'shortcut')[]; resolved: boolean; spoken: boolean; createdAt: string;
  /** The raw request/response exchanged with the model for this answer (recent messages only). */
  trace?: unknown;
  /** What the model asked for in this answer: desk actions and drawing ops. */
  ops?: { actions: unknown[]; draw: unknown[]; drawResult?: { done: number; failed: number } | null };
  /** Deletions the assistant proposed: nothing is removed until the user applies them; applied ones keep a copy for undo. */
  pending?: Pending;
}
export type PendingKind = 'task' | 'note' | 'shortcut';
export interface Pending {
  items: { kind: PendingKind; id: string; title: string }[];
  state: 'open' | 'applied' | 'dismissed' | 'undone';
  /** Copies of what "apply" removed (and where it stood in its list), so "undo" can put it back. */
  removed?: { kind: PendingKind; index: number; item: Task | Note | Shortcut }[];
  /** The task that was in focus when it was removed. */
  focusTaskId?: string | null;
}
export interface Focus { taskId: string | null; total: number; remaining: number; endsAt: number | null; running: boolean; session: number; sound: string | null; quickNote: string }
export interface Settings {
  'desk.defaultMode': ModeId; 'desk.openMode': 'default' | 'last'; 'desk.lastMode': ModeId; 'desk.focusOn': string; 'desk.speak': string;
  'desk.layoutB': unknown; 'desk.layoutE': unknown; [k: string]: unknown;
}
export interface Me { id: string; email: string; name: string; role: 'user'; can: { assistant: boolean; features: boolean } }

export interface DeskState {
  rev: number; user: Me; tasks: Task[]; notes: Note[]; labels: Label[]; shortcuts: Shortcut[]; messages: Message[]; settings: Settings; focus: Focus;
  // null when the user has no assistant permission (then messages is empty too)
  // What the assistant runs on: own = the user's API key, system = the system's AI (credits), none = nothing yet.
  llm: { source?: 'own' | 'system' | 'none'; backend: string; label?: string; ready: boolean; detail: string; model?: string | null; effort?: string | null } | null;
  stt: { enabled: boolean; model: string; status: string; progress: number; error: string | null } | null;
  credits: { month: string; used: number; limit: number | null; unlimited: boolean; remaining: number | null; resetsAt: string } | null;
  openLocal: boolean;
  adminUrl?: string | null;
}
