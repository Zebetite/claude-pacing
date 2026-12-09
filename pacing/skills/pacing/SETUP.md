# Setup

Read by the session on `/pacing setup`; SKILL.md points here.
`${CLAUDE_SKILL_DIR}` is the skill's folder. Nothing has to be set up:
pacing runs on the defaults, and this changes them.

1. `node "${CLAUDE_SKILL_DIR}/scripts/config.mjs" show`.
2. AskUserQuestion, one question first: **Keep the defaults**, **Change
   the models** or **Change auto-compact**. On "Keep the defaults" say in
   one line that nothing was changed, and stop.
3. On "Change the models", ask, with the current values first, marked
   "(current)":
   - the tiers (2 to 6), and each tier's model and effort;
   - optionally: the last-day weight, the next-session switch, the model
     of the plan's per-model meter (or none), the fallback tier that takes
     the top place while that meter is used up, and the models of the reader
     agent and of the verifier's plain runs (or the lowest tier).

   Models: fable, opus, sonnet, haiku. Efforts: low, medium, high, xhigh,
   max.

   On "Change auto-compact", ask where Claude Code compacts a session by
   itself: 750k (the default), another token count from 100k to 1M, auto
   (Claude Code's own default) or off (pacing leaves `/autocompact`
   alone).
4. Write all the answers in one call, the commands joined by ` + `:
   `node "${CLAUDE_SKILL_DIR}/scripts/config.mjs" apply set 1 opus xhigh + add haiku low + weight 2`.
   The commands: `set <n> <model> <effort>`, `add <model> <effort>`,
   `remove <n>`, `weight <n>`, `next on|off`, `premium <model>|none`,
   `fallback <model> <effort>|none`, `reader <model> <effort>|ladder`,
   `verifier <model> <effort>|ladder`, `autocompact <tokens>|auto|off`. It stops at the first one that is
   refused and says which. Show the result. Give no step for the model
   menu: the plugin hands work to subagents on the right models itself.
