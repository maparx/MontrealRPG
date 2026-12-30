# 0003: Aim for a single-player vertical slice

- **Status:** Superseded by [0009](0009-lenvers-first-chapter.md)
- **Date:** 2026-12-22
- **Decided by:** Matth

## Context

A full action RPG is too large to judge or plan before its core is proven.

## Decision

The first version is a single-player slice: one district, one class, a few enemies, one boss and loot.

## Options rejected

- **Slice with online co-op:** networking would shape all combat code and slow the first version.
- **Combat prototype only:** faster, but it would not test the Montreal setting.

## Consequences

- No networking code is written, and adding co-op later would mean reworking parts of combat.
- Content beyond the slice waits, even when it is easy to add.

## Reconsider if

- Co-op becomes essential to the idea of the game.
