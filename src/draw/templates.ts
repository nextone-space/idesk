// Ready-made starting points for the drawing board: a flow chart, a kanban board and a mind map.
// A template is a list of ordinary drawing ops (ops.ts), laid out around (0, 0) and moved to where it is wanted.
// The assistant starts from one ("op": "template") and then renames its parts; the user picks one from the menu.
import { BLANK_OP, type DrawOp } from './ops';

export const TEMPLATE_NAMES = ['flowchart', 'kanban', 'mindmap'] as const;
export type TemplateName = (typeof TEMPLATE_NAMES)[number];

type Part = Partial<DrawOp> & { id: string };
const shape = (id: string, type: DrawOp['type'], x: number, y: number, text: string, fill: string, size: Partial<Pick<DrawOp, 'width' | 'height'>> = {}): Part => ({ id, type, x, y, text, fill, ...size });
const arrow = (id: string, from: string, to: string, text?: string): Part => ({ id, type: 'arrow', from, to, ...(text ? { text } : {}) });

interface Template { parts: Part[]; /** What each part is for, for the assistant. */ about: string }

const COLUMN = { width: 260, height: 400 };
const column = (id: string, x: number, title: string, cards: string[], fill: string): Part[] => [
  { id, type: 'frame', x, y: 0, text: title, ...COLUMN, children: cards.map((_, i) => `${id}-${i + 1}`) },
  ...cards.map((c, i) => shape(`${id}-${i + 1}`, 'rectangle', x + 20, 30 + i * 100, c, fill, { width: 220, height: 70 })),
];

const TEMPLATES: Record<TemplateName, Template> = {
  flowchart: {
    about: 'parts: start, step, check (decision), yes, no, end; arrows a1..a5 run start>step>check>yes/no>end',
    parts: [
      shape('start', 'ellipse', 0, 0, 'Bắt đầu', 'green'),
      shape('step', 'rectangle', 0, 150, 'Bước 1', 'blue'),
      shape('check', 'diamond', -10, 300, 'Điều kiện?', 'yellow', { width: 200, height: 110 }),
      shape('yes', 'rectangle', 300, 310, 'Nếu có', 'blue'),
      shape('no', 'rectangle', -300, 310, 'Nếu không', 'blue'),
      shape('end', 'ellipse', 0, 520, 'Kết thúc', 'red'),
      arrow('a1', 'start', 'step'), arrow('a2', 'step', 'check'), arrow('a3', 'check', 'yes', 'có'), arrow('a4', 'check', 'no', 'không'), arrow('a5', 'check', 'end'),
    ],
  },
  kanban: {
    about: 'frames todo, doing, done (the columns); cards todo-1.., doing-1.., done-1.. inside them',
    parts: [
      ...column('todo', 0, 'Cần làm', ['Việc 1', 'Việc 2', 'Việc 3'], 'gray'),
      ...column('doing', 300, 'Đang làm', ['Việc 4'], 'blue'),
      ...column('done', 600, 'Xong', ['Việc 5'], 'green'),
    ],
  },
  mindmap: {
    about: 'center (main idea); branches b1..b4 (top, right, bottom, left); leaves l1..l4, one on each branch; arrows run outwards',
    parts: [
      shape('center', 'ellipse', 0, 0, 'Ý chính', 'yellow', { width: 220, height: 110 }),
      shape('b1', 'rectangle', 10, -220, 'Nhánh 1', 'blue'),
      shape('b2', 'rectangle', 380, 10, 'Nhánh 2', 'green'),
      shape('b3', 'rectangle', 10, 240, 'Nhánh 3', 'violet'),
      shape('b4', 'rectangle', -380, 10, 'Nhánh 4', 'orange'),
      shape('l1', 'text', 240, -190, 'ý nhỏ', ''), shape('l2', 'text', 620, 40, 'ý nhỏ', ''), shape('l3', 'text', 240, 270, 'ý nhỏ', ''), shape('l4', 'text', -520, 40, 'ý nhỏ', ''),
      ...['b1', 'b2', 'b3', 'b4'].map((b, i) => arrow(`a${i + 1}`, 'center', b)),
    ],
  },
};

export const isTemplate = (name: unknown): name is TemplateName => typeof name === 'string' && (TEMPLATE_NAMES as readonly string[]).includes(name);

/** One line per template for the assistant's instructions. */
export const templateGuide = () => TEMPLATE_NAMES.map((n) => `"${n}": ${TEMPLATES[n].about}`).join('; ');

/** The ops that draw the template with its top-left corner near (x, y); every id is `${prefix}-${part}`. Null: no such template. */
export function expandTemplate(name: unknown, prefix: string, x = 0, y = 0): DrawOp[] | null {
  if (!isTemplate(name)) return null;
  const parts = TEMPLATES[name].parts;
  const left = Math.min(...parts.map((p) => p.x ?? Infinity));
  const top = Math.min(...parts.map((p) => p.y ?? Infinity));
  const at = (v: number | null | undefined, from: number, to: number) => (typeof v === 'number' ? { v: v - from + to } : null);
  const id = (part: string) => (part ? `${prefix}-${part}` : '');
  return parts.map((p): DrawOp => ({
    ...BLANK_OP, ...p, op: 'add', id: id(p.id), from: id(p.from ?? ''), to: id(p.to ?? ''), children: (p.children ?? []).map(id),
    ...(at(p.x, left, x) && { x: at(p.x, left, x)!.v }), ...(at(p.y, top, y) && { y: at(p.y, top, y)!.v }),
  } as DrawOp));
}
