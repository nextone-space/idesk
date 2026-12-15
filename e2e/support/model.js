// A stand-in for api.anthropic.com: the test says what the model answers and reads what it was sent.
export const op = (o) => ({ type: '', x: null, y: null, width: null, height: null, text: null, from: '', to: '', stroke: '', fill: '', points: null, src: null, frame: '', children: [], ...o });

/** An API key in this browser, and a model that gives `replies` in turn. Returns the requests it gets. */
export async function model(page, replies, { wait } = {}) {
  await page.addInitScript(() => localStorage.setItem('simple-desk.ai', JSON.stringify({ provider: 'anthropic', key: 'sk-ant-e2e', model: null, effort: null, updatedAt: '2026-12-14T02:00:00.000Z', checkedAt: null, checkOk: null })));
  const sent = [];
  await page.route('https://api.anthropic.com/**', async (route) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    sent.push(route.request().postDataJSON());
    await wait;
    const reply = { reply: 'Xong.', actions: [], draw: [], ...replies[sent.length - 1] };
    return route.fulfill({ headers: cors, json: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-sonnet-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(reply) }], usage: { input_tokens: 1, output_tokens: 1 } } });
  });
  return sent;
}

export async function ask(page, text) {
  const box = page.getByRole('textbox', { name: 'Nhắn cho trợ lý' });
  await box.fill(text);
  await box.press('Enter');
}

