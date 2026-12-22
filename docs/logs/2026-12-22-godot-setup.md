# Godot setup

- **Date:** 2026-12-22
- **Plan or task:** [Project setup](../plans/setup.md), phase 2

## Changed

- Recorded the choice of Godot 4.8, with desktop first and a browser build kept working.
- Added the game project, a test scene, a small test runner and scripts to install, test, picture and build the game.
- Added 19 borrowed skills after reading each main file and scanning the rest for risky commands and hidden text.
- Added a GitHub job that tests the game, builds three versions and starts the Linux and browser ones.

## Checked

- Tests pass, and a wrong value, a script error and a file that does not compile each make them fail.
- The Linux build and the browser build start. Removing the browser build's data file makes its check fail.
- Pictures from the desktop and browser renderers show the same scene.

## Remaining

- Run it on a real Linux computer with a graphics card.
- Start the Windows build on Windows.
- Prove Git LFS uploads with the first real asset.
