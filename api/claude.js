// The Elders' thinking: one call to the Claude API. The page runs any tool loop itself.
import { send, body, adminOnly, env } from './_lib.js';

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
    await adminOnly(req);
    const { messages, system, tools, max_tokens } = await body(req);
    // Default: Vercel AI Gateway, signed with this deployment's own OIDC token (no separate key needed).
    // Fallback: the direct Claude API if ANTHROPIC_API_KEY is set.
    const direct = !!process.env.ANTHROPIC_API_KEY;
    const gwToken = req.headers['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN || process.env.AI_GATEWAY_API_KEY;
    const model = process.env.CLAUDE_MODEL || (direct ? 'claude-sonnet-5-5' : 'anthropic/claude-sonnet-5.5');
    const payload = { model, max_tokens: Math.min(max_tokens || 4000, 8000), messages, cache_control: { type: 'ephemeral' } };
    if (system) payload.system = system;
    if (tools && tools.length) payload.tools = tools;
    if (!direct && !gwToken) return send(res, 500, { error: 'No AI Gateway token on this deployment' });
    const r = direct
      ? await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': env('ANTHROPIC_API_KEY'), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify(payload) })
      : await fetch('https://ai-gateway.vercel.sh/v1/messages', { method: 'POST', headers: { authorization: 'Bearer ' + gwToken, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    const j = await r.json();
    if (!r.ok) return send(res, 502, { error: (j.error && j.error.message) || 'Claude error ' + r.status });
    send(res, 200, { content: j.content, stop_reason: j.stop_reason, usage: j.usage })
  } catch (e) { send(res, e.status || 500, { error: e.message || String(e) }) }
}
