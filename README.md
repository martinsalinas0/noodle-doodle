# Noodle Doodle

A simple whiteboard with a hand-drawn look. It runs entirely in your browser, with no account
and no server.

**Try it: https://martinsalinas0.github.io/noodle-doodle/**

![A flowchart drawn in Noodle Doodle](docs/board-light.png)

![The same board in the dark theme](docs/board-dark.png)

## Features

- Rectangles, ellipses, diamonds, lines, arrows, freehand pen, text, sticky notes, and pictures
- Straight, curved, and elbow arrows that stay attached to shapes, and text inside shapes (double-click one to type)
- Select, move, resize, rotate, lock, line up, group, duplicate, reorder, erase, copy, and paste
- An eraser that takes whole things, or only the parts it touches, in four sizes
- Guides that snap things into line
- Text boxes that wrap to any width
- Find text anywhere on the board
- A laser pointer for presenting, and dots, a grid, lines, or plain paper behind it all
- Any color, sketchy or solid fills, solid, dashed, or dotted lines, two fonts,
  text alignment, and opacity
- Works on iPhones and iPads: bigger buttons, Apple Pencil with palm rejection, the share sheet, and a
  home screen icon
- Pan and zoom with a mouse, trackpad, or touchscreen, or zoom to fit everything
- Undo and redo
- Several boards, saved automatically in your browser
- PNG and SVG export of everything or just the selection, or copy it as a picture, plus board files you can export and import
- Light and dark themes

Your boards are stored only in the browser you draw them in. Clearing your browser data deletes them,
so export a board file for anything you want to keep.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| V | Select |
| R / O / D | Rectangle / ellipse / diamond |
| L / A | Line / arrow |
| P / T / N | Pen / text / sticky note |
| E / B | Eraser / laser pointer |
| I | Add picture |
| Double-click a shape | Type inside it |
| Space + drag | Pan |
| Ctrl/Cmd + scroll | Zoom |
| Ctrl/Cmd + Z | Undo |
| Ctrl/Cmd + Shift + Z | Redo |
| Ctrl/Cmd + D | Duplicate |
| Ctrl/Cmd + C, X, V | Copy, cut, paste |
| Ctrl/Cmd + A | Select all |
| Ctrl/Cmd + O, S | Import, export board file |
| Ctrl/Cmd + F | Find text |
| K | Lock or unlock |
| ? | Show all shortcuts |
| Ctrl/Cmd + G | Group (with Shift: ungroup) |
| Arrow keys | Nudge (with Shift: further) |
| Delete / Backspace | Delete selection |
| Escape | Cancel or deselect |

Hold Shift to draw squares, circles, and 45° lines, or to add to the selection.
Hold Ctrl/Cmd while dragging to turn off snapping and attaching.

## Development

You need [Node.js](https://nodejs.org) 24 or later.

```sh
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts a local server that updates as you edit |
| `npm run build` | Builds the site into `dist/` |
| `npm run typecheck` | Checks types |
| `npm run lint` | Checks code style |
| `npm test` | Runs the unit tests |
| `npm run test:e2e` | Runs the browser tests |

Before running the browser tests for the first time, run `npx playwright install chromium webkit`.

Every push to `main` runs all of these checks on GitHub, then deploys to GitHub Pages if they
pass.

### How it is organized

- `src/core/`: geometry, hit testing, attachments, history, and files, as plain functions with unit tests
- `src/render/`: draws the board on a canvas
- `src/tools/`: one file per tool
- `src/store/`: app state and autosave
- `src/components/`: the React interface around the canvas
- `tests/e2e/`: browser tests

## Credits

Built with [Rough.js](https://roughjs.com),
[perfect-freehand](https://github.com/steveruizok/perfect-freehand),
[React](https://react.dev), and [Zustand](https://github.com/pmndrs/zustand). Text is set in
[Patrick Hand](https://fonts.google.com/specimen/Patrick+Hand) by Patrick Wagesreiter, under the
[SIL Open Font License](src/assets/fonts/LICENSE.txt).
