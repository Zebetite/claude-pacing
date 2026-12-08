// An agent's transcript in a pane of pacing's own (0.9.77).
//
// The user's word: "could you add so you can click on an agent and it opens
// its session". A press on an agent's row in "Agents at work" asks the
// engine to put that agent's transcript in the main view ($.ui.view), as the
// app's own tasks list does. The desktop app answers "no press in an app
// that switches views" (seen live, 0.9.77; "no main view here" in 0.9.42):
// there, and wherever else the view does not move, the press opens this
// pane instead. It shows what the session holds for the agent
// ($.session.messages({ agentId })): the task it was given, what it said,
// and each tool it called, and it follows the agent while it runs.

export const AGENT_PANE_ID = 'pacing-agent';
// the newest messages read at a time (a read costs by its size)
export const AGENT_LAST = 40;
// the rows drawn, newest last
export const AGENT_ROWS = 80;
// at most one read of a running agent's messages this often
export const AGENT_READ_GAP = 1500;

const flat = s => String(s).replace(/\s+/g, ' ').trim();
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

// What a tool call did, in a few words: its own description where it has
// one (a shell call, an Agent call), else its path, pattern, query or URL.
export const toolWords = t => {
  const i = t && t.input && typeof t.input === 'object' ? t.input : {};
  const pick = ['description', 'file_path', 'path', 'pattern', 'query', 'url', 'command', 'prompt']
    .map(k => (typeof i[k] === 'string' ? flat(i[k]) : '')).find(Boolean) || '';
  const name = t && typeof t.tool === 'string' ? t.tool : 'Tool';
  return name + (pick ? ': ' + cut(pick, 140) : '') + (t && t.isError ? ' (failed)' : '');
};

// The messages as rows: { kind: 'task' | 'said' | 'tool', text }. The first
// user message is the task the agent was given; later user messages are
// tool results (left out: the tool row stands for them) or a follow-up.
export const agentRowsOf = messages => {
  const rows = [];
  let first = true;
  for (const m of Array.isArray(messages) ? messages : []) {
    if (!m || typeof m !== 'object') continue;
    const text = typeof m.text === 'string' ? flat(m.text) : '';
    if (m.role === 'user') {
      if (text) rows.push({ kind: first ? 'task' : 'asked', text: cut(text, first ? 500 : 300) });
      first = false;
      continue;
    }
    first = false;
    if (text) rows.push({ kind: 'said', text: cut(text, 800) });
    for (const t of Array.isArray(m.toolUses) ? m.toolUses : []) rows.push({ kind: 'tool', text: toolWords(t) });
  }
  return rows.slice(-AGENT_ROWS);
};

// The status line under the title: running, or how it ended.
// `label`: a model id in words (readings.mjs modelLabel)
export const agentStatusText = (info, label = id => id) => {
  if (!info) return 'No longer listed: the transcript as it was last read.';
  const s = info.taskStatus;
  const model = [info.model ? label(info.model) : null, typeof info.effort === 'string' ? info.effort : null].filter(Boolean).join(' ');
  const how = s === 'running' || s === 'pending' ? 'Running' : s === 'completed' ? 'Finished' : s === 'failed' ? 'Failed' : s === 'killed' ? 'Stopped' : s === 'paused' ? 'Paused' : 'Listed';
  return how + (model ? ' · ' + model : '');
};

// The drawing is pane.mjs agentTranscriptView, in the main pane's look.
