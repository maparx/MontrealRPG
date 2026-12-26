"""Tests for check_project.py. Each one breaks a valid repository in one way."""

import tempfile
import unittest
from pathlib import Path

import check_project

REGISTER = """# Asset licences

## Allowed licences

- `CC0-1.0`

## Register

| Pack | Author | Source | Licence | Credit text | Added |
| --- | --- | --- | --- | --- | --- |
"""
GOOD_ROW = "| `trees` | Ann | https://example.com | `CC0-1.0` | None needed | 2026-01-01 |\n"


class CheckProjectTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.write("CLAUDE.md", "# Instructions\n")
        self.write("docs/STATUS.md", "# Status\n")
        self.write("docs/lessons.md", "# Lessons\n")
        self.write("docs/reference/assets.md", REGISTER)
        self.write(".claude/skills/demo/SKILL.md", "---\nname: demo\ndescription: Does a thing.\n---\n\nBody\n")
        self.write("docs/decisions/README.md", "[0001](0001-first.md)\n")
        self.write("docs/decisions/0001-first.md", "# First\n\n- **Status:** Accepted\n")

    def write(self, name, text):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")

    def assert_problem(self, expected):
        problems = check_project.run(self.root)
        self.assertEqual(len(problems), 1, problems)
        self.assertIn(expected, problems[0])

    def test_valid_repository_has_no_problems(self):
        self.assertEqual(check_project.run(self.root), [])

    def test_missing_required_file(self):
        (self.root / "docs/STATUS.md").unlink()
        self.assert_problem("required file is missing")

    def test_instructions_too_long(self):
        self.write("CLAUDE.md", "line\n" * 200)
        self.assert_problem("keep it under 200")

    def test_skill_name_differs_from_folder(self):
        self.write(".claude/skills/demo/SKILL.md", "---\nname: other\ndescription: Text.\n---\n")
        self.assert_problem("name must be demo")

    def test_skill_without_description(self):
        self.write(".claude/skills/demo/SKILL.md", "---\nname: demo\n---\n")
        self.assert_problem("description is missing")

    def test_skill_with_folded_description(self):
        self.write(".claude/skills/demo/SKILL.md", "---\nname: demo\ndescription: >\n  Two\n  lines.\n---\n")
        self.assertEqual(check_project.run(self.root), [])

    def test_broken_link(self):
        self.write("docs/STATUS.md", "[gone](missing.md)\n")
        self.assert_problem("broken link to missing.md")

    def test_links_in_code_and_web_links_are_ignored(self):
        self.write("docs/STATUS.md", "`[a](b.md)` [web](https://example.com) [here](#part)\n")
        self.assertEqual(check_project.run(self.root), [])

    def test_decision_without_status(self):
        self.write("docs/decisions/0001-first.md", "# First\n")
        self.assert_problem("needs a status line")

    def test_decision_number_used_twice(self):
        self.write("docs/decisions/README.md", "[1](0001-first.md) [2](0001-second.md)\n")
        self.write("docs/decisions/0001-second.md", "- **Status:** Accepted\n")
        self.assert_problem("already used by 0001-first.md")

    def test_plan_missing_from_index(self):
        self.write("docs/plans/slice.md", "- **Status:** Active\n")
        self.assert_problem("is not listed in docs/plans/README.md")

    def test_badly_named_log(self):
        self.write("docs/logs/today.md", "# Today\n")
        self.assert_problem("YYYY-MM-DD-topic.md")

    def test_invalid_json(self):
        self.write("game/data/enemies.json", "{broken")
        self.assert_problem("invalid JSON")

    def test_allowed_imports(self):
        self.write("game/src/core/matrix.ts", 'import { a } from "./vector.ts";\n')
        self.write("game/src/app/main.ts", 'import x from "../../content/a.json";\nimport "../engine/draw.ts";\n')
        self.write("game/src/engine/draw.ts", 'import {\n  a,\n} from "../core/matrix.ts";\nlet gl: WebGL2RenderingContext;\n')
        self.assertEqual(check_project.run(self.root), [])

    def test_rules_import_engine(self):
        self.write("game/src/rules/combat.ts", 'import {\n  draw,\n} from "../engine/draw.ts";\n')
        self.assert_problem("rules may not use engine")

    def test_dynamic_import_and_export_are_checked(self):
        self.write("game/src/engine/draw.ts", 'const a = await import("../rules/combat.ts");\n')
        self.assert_problem("engine may not use rules")
        self.write("game/src/engine/draw.ts", "export * from '../app/main.ts';\n")
        self.assert_problem("engine may not use app")

    def test_rules_load_content(self):
        self.write("game/src/rules/combat.ts", 'import balance from "../../content/balance.json";\n')
        self.assert_problem("rules may not use content")

    def test_unknown_source_folder(self):
        self.write("game/src/helpers/a.ts", "")
        self.assert_problem("put it in one of these folders")

    def test_graphics_outside_the_engine(self):
        self.write("game/src/app/main.ts", 'canvas.getContext("webgl2");\n')
        self.assert_problem("only the engine folder")

    def test_unregistered_pack(self):
        self.write("game/assets/third_party/trees/oak.glb", "")
        self.assert_problem("third_party/trees: is not in")

    def test_registered_pack(self):
        self.write("game/assets/third_party/trees/oak.glb", "")
        self.write("docs/reference/assets.md", REGISTER + GOOD_ROW)
        self.assertEqual(check_project.run(self.root), [])

    def test_licence_not_allowed(self):
        self.write("docs/reference/assets.md", REGISTER + GOOD_ROW.replace("CC0-1.0", "CC-BY-NC-4.0"))
        self.assert_problem("not on the allowed list")

    def test_incomplete_register_row(self):
        self.write("docs/reference/assets.md", REGISTER + GOOD_ROW.replace("Ann", ""))
        self.assert_problem("all six columns")

    def test_loose_media_file(self):
        self.write("game/player.png", "")
        self.assert_problem("move it to")

    def test_only_pictures_among_the_approved_pictures(self):
        self.write("game/browser-tests/approved/street.png", "")
        self.assertEqual(check_project.run(self.root), [])
        self.write("game/browser-tests/approved/oak.glb", "")
        self.assert_problem("move it to")

    def test_media_directly_in_third_party(self):
        self.write("game/assets/third_party/oak.glb", "")
        self.assert_problem("move it to")

    def test_original_media_and_generated_files(self):
        self.write("game/assets/original/hero.png", "")
        self.write("game/.cache/icon.png", "")
        self.write("game/node_modules/tool/README.md", "[gone](missing.md)")
        self.write("game/test-results/start.png", "")
        self.assertEqual(check_project.run(self.root), [])


if __name__ == "__main__":
    unittest.main()
