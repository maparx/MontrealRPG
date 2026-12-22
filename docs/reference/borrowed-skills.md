# Borrowed skills

These skills in `.claude/skills/` come from
[awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills), copied unchanged from
commit `2edd54a2af7234030770e862b155057df79988be`. They are under the Apache License 2.0. See
[LICENSE](borrowed-skills/LICENSE) and [NOTICE](borrowed-skills/NOTICE).

- **Engine:** `godot-gdscript`, `godot-nodes-scenes`, `godot-signals-groups`, `godot-3d-essentials`, `godot-physics`,
  `godot-resources`, `godot-animation`, `godot-ui-control`, `godot-shaders`, `godot-gdscript-headless-testing`,
  `godot-export`
- **Game systems:** `rpg`, `game-ai`, `save-systems`
- **Player experience:** `game-feel`, `level-design`, `camera-systems`, `game-ui-ux`, `performance-optimization`

The same collection has `procedural-gen` and `dialogue-systems`. Add them when a plan needs them. The skills also
mention others that are not installed here; ignore those references.

## Updating or adding one

1. Read every changed file. Look for commands that download, publish, delete or send anything.
2. Copy the folder from one fixed commit, and update the commit above for the whole set.
3. Do not edit a borrowed skill. Put project-specific guidance in our own rules and skills, which win when they differ.
