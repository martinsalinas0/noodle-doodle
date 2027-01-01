# Noodle Doodle

A simple whiteboard with a hand-drawn look. It runs entirely in your browser, with no account
and no server.

**Try it: https://martinsalinas0.github.io/noodle-doodle/**

![A flowchart drawn in Noodle Doodle](docs/board-light.png)

![The same board in the dark theme](docs/board-dark.png)

## Features

- Rectangles, ellipses, lines, arrows, freehand pen, and text
- Select, move, resize, duplicate, reorder, and delete
- Text boxes that wrap to any width
- Colors, sketchy or solid fills, stroke width, font size, and opacity
- Pan and zoom with a mouse, trackpad, or touchscreen, or zoom to fit everything
- Undo and redo
- Saves automatically in your browser
- PNG export, plus board files you can export and import
- Light and dark themes

Your board is stored only in the browser you draw it in. Clearing your browser data deletes it,
so export a board file for anything you want to keep.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| V | Select |
| R / O / L / A | Rectangle / ellipse / line / arrow |
| P / T | Pen / text |
| Space + drag | Pan |
| Ctrl/Cmd + scroll | Zoom |
| Ctrl/Cmd + Z | Undo |
| Ctrl/Cmd + Shift + Z | Redo |
| Ctrl/Cmd + D | Duplicate |
| Delete / Backspace | Delete selection |
| Escape | Cancel or deselect |

Hold Shift to draw squares, circles, and 45° lines, or to add to the selection.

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

- `src/core/`: geometry, hit testing, history, and files, as plain functions with unit tests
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
