# Gym progress

A free gym log for iPhone. See your year of reps as a grid, record a set in one tap, and record from a lock screen widget with buttons.

- **Use it:** https://samk0htq.github.io/gymapp/
- **Set it up on an iPhone:** https://samk0htq.github.io/gymapp/setup.html

There is no account and nothing to pay. Each person's log stays on their own phone.

| File | What it is |
| --- | --- |
| `index.html` | The tracker |
| `GymReps.js` | The widget, for the free [Scriptable](https://scriptable.app) app |
| `setup.html` | Setup steps, with a button that copies the widget code |
| `sw.js`, `manifest.webmanifest` | Let the tracker work offline and install to the Home Screen |

The Barlow fonts are used under the Open Font License, in `fonts/OFL.txt`.

When you change `GymReps.js`, raise `VERSION` in it. Phones then offer the update after the tracker is closed.
