// The delegation rules in short, for the session's own context: the start
// hook (hook.mjs) hands them to every session at its start and again after
// each compaction (SessionStart's `compact`), so a session that never thought
// of loading pacing:route, or lost the start line to a compaction, still hands
// work out (CloudMe Web started no subagent for two weeks, 0.9.72). Not a
// hooks module's prompt.compose section: an organization's plugin ahead of
// pacing passed that event on past it (0.9.73), as it does session.compact.
// No figures and no routing: the pacing:route skill gives the routing in
// force; only the last stretch of the week (stop) changes the text.
// A debugging hunt stays here, but not its legwork (the user's word, 0.9.74:
// CloudMe Web, handed these rules, still ran its probe scripts and wide
// reads itself through a hunt). A brief of several parts lists them and asks
// for the parts (0.9.75: a Haiku verifier, three suites in its brief, never
// said one, and the pane drew no progress bar). A specified change goes to
// the implementer at every level, over a floor of size (0.9.77: the session
// did most implementation itself until told otherwise).
export const delegationText = level => level === 'stop'
  ? ['# Delegating work (the pacing plugin)', '',
    'The weekly allowance is nearly used: wrap up, and start no new subagent unless the user asks.'].join('\n')
  : ['# Delegating work (the pacing plugin)', '',
    'Hand work to subagents, so the user\'s tasks are done sooner and this session\'s context stays small. Subagents run in the background: the user can go on talking to you meanwhile, and you give each result here when it comes.',
    '', 'At every level of the week:',
    '- bulky reading (logs, searches over many files, unfamiliar code) goes to pacing:reader;',
    '- test suites, builds and checks go to pacing:verifier, which runs them and quotes what failed;',
    '- a specified change of several files or more than a few minutes goes to pacing:implementer, on the model the routing gives it, and a smaller one stays here; routine work goes to the subagent its class routes to, and documentation and the web to pacing:researcher;',
    '- the work the routing\'s upward line names goes up to the model it names, as a rule and not now and then: where it says "by default", a design, a review or the final check of a large change goes to a subagent on that model, and a specified change too where the line names it;',
    '- independent tasks go out together, in one message;',
    '- a brief of several parts lists them and asks the agent to report them (`part 0 <n>` first, then each one done), so the user sees its progress bar.',
    '', 'Kept here: decisions, the reasoning of a debugging hunt, anything that needs the user\'s input on the way, quick greps or one-file reads, and a quick fix (a line or two: a colour, a word), done at once and never queued behind a running agent\'s other work (if that agent writes the same file, as soon as it finishes).',
    'A debugging hunt hands out its legwork too: a run over a minute (a test, a probe script, a build) goes to pacing:verifier, and a read across many files or of a long log to pacing:reader, each with the exact question; meanwhile you weigh the last result.',
    'Before the first delegation in this session, load the pacing:route skill: it gives the routing in force (the model and effort for each class of work) and how to brief and keep the role agents.'].join('\n');
