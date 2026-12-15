// What the assistant and the canvas exchange: a short description of the drawing, and the changes to make to it.
// No Excalidraw import here, so the assistant does not load the drawing library (apply.ts does the drawing).

export const OP_KINDS = ['add', 'update', 'delete', 'template'] as const;
export const SHAPE_TYPES = ['rectangle', 'ellipse', 'diamond', 'text', 'arrow', 'line', 'freedraw', 'curve', 'image', 'frame'] as const;
/** name -> [line colour, fill colour], Excalidraw's own palette. */
export const COLORS: Record<string, [string, string]> = {
  black: ['#1e1e1e', '#e9ecef'], gray: ['#868e96', '#e9ecef'], red: ['#e03131', '#ffc9c9'], orange: ['#f08c00', '#ffd8a8'],
  yellow: ['#f5a211', '#ffec99'], green: ['#2f9e44', '#b2f2bb'], blue: ['#1971c2', '#a5d8ff'], violet: ['#6741d9', '#d0bfff'],
};

export interface DrawOp {
  op: (typeof OP_KINDS)[number];
  id: string;
  type: '' | (typeof SHAPE_TYPES)[number];
  x: number | null; y: number | null; width: number | null; height: number | null;
  text: string | null;
  from: string; to: string;
  stroke: string; fill: string;
  /** freedraw / curve / line: the path, in canvas coordinates. */
  points: { x: number; y: number }[] | null;
  /** image: SVG markup or a data:image URL. */
  src: string | null;
  /** add / update: id of the frame the element belongs in, else "". */
  frame: string;
  /** frame: ids of the elements it holds. */
  children: string[];
}

/** Every field of an op, left empty. */
export const BLANK_OP: Omit<DrawOp, 'op' | 'id'> = { type: '', x: null, y: null, width: null, height: null, text: null, from: '', to: '', stroke: '', fill: '', points: null, src: null, frame: '', children: [] };

const orNull = (type: 'number' | 'string', description: string) => ({ anyOf: [{ type }, { type: 'null' }], description });

/** Every field is required (strict schemas ask for that); "" or null stand for "none / unchanged". */
export const DRAW_SCHEMA = {
  type: 'array',
  description: 'Changes to the drawing, [] for none.',
  items: {
    type: 'object',
    additionalProperties: false,
    required: ['op', 'id', 'type', 'x', 'y', 'width', 'height', 'text', 'from', 'to', 'stroke', 'fill', 'points', 'src', 'frame', 'children'],
    properties: {
      op: { type: 'string', enum: [...OP_KINDS] },
      id: { type: 'string', description: 'update / delete: id of an element on the canvas. add: a new short id, which arrows may refer to. template: a short prefix; each part of the template is then "<id>.<part>".' },
      type: { type: 'string', enum: ['', ...SHAPE_TYPES], description: 'For add.' },
      x: orNull('number', 'Left edge. null: unchanged.'),
      y: orNull('number', 'Top edge. null: unchanged.'),
      width: orNull('number', 'null: unchanged / default. For a line or unconnected arrow: horizontal reach, may be negative.'),
      height: orNull('number', 'null: unchanged / default. For a line or unconnected arrow: vertical reach, may be negative.'),
      text: orNull('string', 'Text of a text element, or label inside a shape / on an arrow. null: unchanged, "": remove.'),
      from: { type: 'string', description: 'Arrow: id of the shape it starts at, else "".' },
      to: { type: 'string', description: 'Arrow: id of the shape it points at, else "".' },
      stroke: { type: 'string', enum: ['', ...Object.keys(COLORS)] },
      fill: { type: 'string', enum: ['', 'none', ...Object.keys(COLORS)] },
      points: {
        anyOf: [{ type: 'array', items: { type: 'object', additionalProperties: false, required: ['x', 'y'], properties: { x: { type: 'number' }, y: { type: 'number' } } } }, { type: 'null' }],
        description: 'freedraw (pencil stroke, 10-200 close points), curve (smooth line through 3+ points) or line (straight segments): the path in canvas coordinates, not relative to x / y. null: none / unchanged.',
      },
      src: orNull('string', 'image: complete <svg ...> markup (give width and height too) or a data:image/...;base64 URL. null otherwise.'),
      frame: { type: 'string', description: 'Id of an existing frame the element goes into, else "".' },
      children: { type: 'array', items: { type: 'string' }, description: 'frame: ids of the elements it holds, also ones added in the same answer. With no width / height the frame fits around them. [] otherwise.' },
    },
  },
};

export interface CanvasItem { id: string; type: string; x: number; y: number; width: number; height: number; text?: string; from?: string; to?: string; stroke?: string; fill?: string; frame?: string }
export interface CanvasView {
  name: string;
  /** The part of the canvas on screen, in canvas coordinates. */
  visible: { x: number; y: number; width: number; height: number };
  selected: string[];
  elements: CanvasItem[];
  /** Elements left out of the description because the drawing is very large. */
  omitted: number;
}

/** The open canvas, as the assistant sees it. */
export interface CanvasPort {
  describe(): CanvasView;
  /** A picture of the whole drawing (PNG, at most about 1000 px a side); null when it is empty or cannot be made. */
  snapshot(): Promise<{ mediaType: string; data: string } | null>;
  /** Write what is on the canvas to storage now (it is saved a moment after each change). */
  save(): Promise<void>;
  /** How many changes were made and how many could not be; null when that drawing is no longer open. */
  apply(ops: DrawOp[]): Promise<{ done: number; failed: number } | null>;
}

let port: CanvasPort | null = null;
export const getCanvas = () => port;
/** Called by the open canvas; returns the cleanup. */
export function setCanvas(p: CanvasPort) {
  port = p;
  return () => { if (port === p) port = null; };
}
