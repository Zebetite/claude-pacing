# Setup

Read by the session on `/pacing setup`; SKILL.md points here.
`${CLAUDE_SKILL_DIR}` is the skill's folder. Nothing has to be set up:
pacing runs on the defaults, and this changes them.

1. `node "${CLAUDE_SKILL_DIR}/scripts/config.mjs" show`.
2. AskUserQuestion, one question first: **Keep the defaults**, **Change
   the models** or **Change auto-compact**. On "Keep the defaults" say in
   one line that nothing was changed, and stop.

   In the same call, the question **Layout** (the side pane's look),
   options **Sci Fi** and **Modern**, the one step 1 shows marked
   "(current)", each with its `preview`, drawn in plain ASCII (box-drawing and block
   characters are of uneven width in the app's preview font: a frame's
   right edge and the bars broke). Sci Fi:

   ```
   /= PACING ======================
   | 9h 30m  [Within budget]
   | Est. left today
   |
   | Weekly  [/////////::::|::]  62 %
   | Fable   [////:::::::::|::]  24 %
   \===============================
   ```

   Modern:

   ```
   9h 30m  (Within budget)
   Est. left today - room in the week
   ----------------------------------
   Weekly     ==========-----|---  62 %
   Fable 5.2  ====-----------|---  24 %
   ```

   A change is written as `layout scifi` or `layout modern` with the
   rest in step 4; on "Keep the defaults", by itself.

   Where step 1 shows the offers to compact, the toasts about running
   subagents or the nudge as off (a new install starts with the three
   off), ask one more question in the same call: **Turn the notices on**
   or **Keep them off**. On the first, write `notify on + compact on +
   nudge on` as in step 4, on "Keep the defaults" too, and say so.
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
   `verifier <model> <effort>|ladder`, `autocompact <tokens>|auto|off`,
   `notify on|off`, `compact on|off`, `nudge on|off`, `layout scifi|modern`. It stops at the first one that is
   refused and says which. Show the result. Give no step for the model
   menu: the plugin hands work to subagents on the right models itself.
