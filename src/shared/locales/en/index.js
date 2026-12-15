// The English catalog: Vietnamese source text -> English. One file per area so they can be edited separately.
// An entry is a string, or { one, other } for text with a count ({n}).
import shared from './shared.js';
import ui from './ui.js';
import web from './web.js';
import webModes from './web-modes.js';
import settings from './settings.js';
import local from './local.js';
import draw from './draw.js';

export default { ...shared, ...ui, ...settings, ...web, ...webModes, ...local, ...draw };
