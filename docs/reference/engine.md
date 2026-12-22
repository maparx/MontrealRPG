# Engine

| Setting | Value |
| --- | --- |
| Engine | Godot 4.8 stable, standard build |
| Language | GDScript |
| Main version | Desktop, with the Forward+ renderer |
| Second version | Browser, with the Compatibility renderer |
| 3D physics | Jolt |

The version is set in `scripts/setup_godot.py`, `scripts/godot.sh` and `game/project.godot`. Change all three together.

## Browser limits

From the [Godot 4.8 web export page](https://docs.godotengine.org/en/4.8/tutorials/export/exporting_for_web.html):

- It needs WebGL 2 and WebAssembly. WebGPU, Forward+ and C# are not available.
- Safari has several WebGL 2 problems. Chromium-based browsers and Firefox are recommended.
- Phones and tablets run it slower than a native app.
- The default audio mode has no audio effects, reverb or doppler, and positional audio may be unreliable.

## Performance budgets

Not set yet. They need a measurement on a real computer with a typical fight on screen.
