---
name: record-decision
description: Records a decision in docs/decisions with its reasons and rejected options. Use when choosing an engine, tool, architecture, scope or process, or when reversing an earlier decision.
---

# Record a decision

Record a choice when undoing it would be costly, or when someone will later ask why it was made.
Skip routine choices that the code already explains.

1. Search `docs/decisions/` for an earlier decision on the same subject.
2. Copy `docs/templates/decision.md` to `docs/decisions/NNNN-<short-name>.md`, using the next free number.
   If a parallel branch took the number, renumber yours before merging.
3. Give the context, the decision in one sentence, the options rejected and why, and what follows from it.
4. Say who decided. A decision is Matth's only if they said so. Otherwise use `Proposed`.
5. Say what would make us reconsider.
6. Add a row to `docs/decisions/README.md` and update any instruction or document that it changes.

To reverse a decision, write a new one and set the old status to `Superseded by NNNN`. Keep the old text.
