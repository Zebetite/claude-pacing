// agentview.mjs: an agent's transcript in pacing's own pane (0.9.77)
import { expect, test } from 'claude-code/testing'
import { agentRowsOf, toolWords, agentStatusText, AGENT_ROWS } from './agentview.mjs'
import { agentTranscriptView } from './pane.mjs'

test('the rows: the task first, then what the agent said and each tool it called; tool results left out', () => {
  const rows = agentRowsOf([
    { role: 'user', text: 'Run the suite\n\nand   report', toolUses: [] },
    { role: 'assistant', text: 'Starting.', toolUses: [{ tool: 'Bash', input: { command: 'npm test', description: 'Run the site suite' } }] },
    { role: 'user', text: '', toolUses: [], toolResults: [{ text: '12 passed' }] },
    { role: 'assistant', text: '', toolUses: [{ tool: 'Read', input: { file_path: 'X:/a/b.log' } }, { tool: 'Grep', input: { pattern: 'FAIL' }, isError: true }] },
    { role: 'user', text: 'Also run consumer', toolUses: [] },
    { role: 'assistant', text: 'Done: 12 passed.', toolUses: [] },
  ])
  expect(rows).toEqual([
    { kind: 'task', text: 'Run the suite and report' },
    { kind: 'said', text: 'Starting.' },
    { kind: 'tool', text: 'Bash: Run the site suite' },
    { kind: 'tool', text: 'Read: X:/a/b.log' },
    { kind: 'tool', text: 'Grep: FAIL (failed)' },
    { kind: 'asked', text: 'Also run consumer' },
    { kind: 'said', text: 'Done: 12 passed.' },
  ])
})

test('long words are cut, at most AGENT_ROWS rows, newest kept; nothing odd breaks it', () => {
  expect(toolWords({ tool: 'Bash', input: { command: 'x'.repeat(300) } }).length).toBe('Bash: '.length + 140)
  expect(toolWords({ input: {} })).toBe('Tool')
  const many = Array.from({ length: AGENT_ROWS + 10 }, (_, i) => ({ role: 'assistant', text: 'step ' + i, toolUses: [] }))
  const rows = agentRowsOf(many)
  expect(rows.length).toBe(AGENT_ROWS)
  expect(rows[rows.length - 1].text).toBe('step ' + (AGENT_ROWS + 9))
  expect(agentRowsOf(null)).toEqual([])
  expect(agentRowsOf([null, 3, { role: 'assistant' }])).toEqual([])
})

test('the status: running or how it ended, with its model', () => {
  expect(agentStatusText({ taskStatus: 'running', model: 'claude-haiku-5-5', effort: 'medium' })).toBe('Running · claude-haiku-5-5 medium')
  expect(agentStatusText({ taskStatus: 'completed' })).toBe('Finished')
  expect(agentStatusText({ taskStatus: 'killed' })).toBe('Stopped')
  expect(agentStatusText({ taskStatus: 'running', model: 'claude-haiku-5-5' }, (id: string) => id.toUpperCase())).toBe('Running · CLAUDE-HAIKU-5-5')
  expect(agentStatusText(null)).toBe('No longer listed: the transcript as it was last read.')
})

test('the pane in the main pane\x27s look: Agent, Task and Transcript sections, a run of tool calls in one box; framed on a desktop', () => {
  const el = (type: string) => (props: any) => ({ type, props })
  const ui = { Box: el('Box'), Text: el('Text'), Svg: el('Svg') }
  const flat = (n: any): any[] => !n ? [] : Array.isArray(n) ? n.flatMap(flat) : n.props ? [n, ...flat(n.props.children)] : []
  const texts = (n: any) => flat(n).filter(x => x.type === 'Text').map(x => x.props.children)
  const v = { title: 'Run the suites', status: 'Running · Haiku 5.5 medium', rows: [{ kind: 'task', text: 'go' }, { kind: 'said', text: 'Starting.' }, { kind: 'tool', text: 'Bash: x' }, { kind: 'tool', text: 'Read: y' }, { kind: 'said', text: 'Done.' }] }
  const term = agentTranscriptView(ui, v, { surface: 'terminal' })
  expect(texts(term)).toEqual(['▸ AGENT', '🤖 Run the suites', 'Running · Haiku 5.5 medium', '▸ TASK', 'go', '▸ TRANSCRIPT', 'Starting.', '⚙ Bash: x', '⚙ Read: y', 'Done.'])
  expect(flat(term).filter(x => x.type === 'Svg')).toEqual([])
  // the two tool calls share one bordered box
  expect(flat(term).filter(x => x.type === 'Box' && x.props.borderStyle === 'round').length).toBe(1)
  const desk = agentTranscriptView(ui, v, { surface: 'desktop', now: 0 })
  expect(texts(desk)).toEqual(['▸ AGENT', 'Run the suites', 'Running · Haiku 5.5 medium', '▸ TASK', 'go', '▸ TRANSCRIPT', 'Starting.', '⚙ Bash: x', '⚙ Read: y', 'Done.'])
  // the pane's two edges, three sections' six, the robot
  expect(flat(desk).filter(x => x.type === 'Svg').length).toBe(9)
  expect(texts(agentTranscriptView(ui, { title: 'A', status: '', rows: [], deny: 'gone' }, { surface: 'terminal' }))).toEqual(['▸ AGENT', '🤖 A', '▸ TRANSCRIPT', 'Its transcript cannot be read here: gone'])
  expect(texts(agentTranscriptView(ui, { title: 'A', status: '', rows: [] }, { surface: 'terminal' }))).toEqual(['▸ AGENT', '🤖 A', '▸ TRANSCRIPT', 'Nothing yet.'])
})
