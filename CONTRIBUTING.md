# Contributing to Starchart

Thanks for helping. Starchart is for a quiet, kind moment each day. Changes that keep it that way (gentle words, no fear, no predictions to act on) and keep the sky accurate are the easiest to accept.

## Before you start

- **Bugs:** open an issue with the "Something's broken" form. Say what you did, what you expected and what you saw.
- **Ideas:** open an issue with the "Idea" form before writing code, so we can agree on the shape first.
- **Small fixes** (typos, docs, a clear bug) can go straight to a pull request.

## Working on the code

You need [Node.js](https://nodejs.org) 22 or newer. There's nothing to install from npm: Starchart uses only what comes with Node.

```bash
npm run dev     # the app at http://localhost:8080
npm test        # run the tests (they check the sky against published positions, and use a pretend AI service)
npm run build   # after changing src/, copy it into the demo's engine
```

How it fits together:

| Path | What it does |
| --- | --- |
| `server.mjs` | The HTTP routes: the app, its API, looking up a place, and the AI. |
| `src/sky.js` | Where the Sun, Moon and planets were for any moment, and the rising sign for a place. |
| `src/chart.js` | A birth chart from those positions: signs, houses, aspects, and their meanings in plain words. |
| `src/reading.js` | The daily note Starchart writes itself, and what it asks the AI for, with the rules that keep readings to reflection. |
| `src/ai.js` | Asks Claude or OpenAI, with your key, for the daily note and readings, and looks up places. |
| `src/store.js` | People, notes and journal entries, kept in the data folder. |
| `src/api.js` | The app's JSON API, shared by the server and the demo. |
| `site/app/` | The app. Also the demo. |
| `test/` | Tests using Node's built-in test runner and a pretend AI service. |

## Guidelines

- **For reflection.** No predictions to act on, and nothing about money, health or relationship decisions.
- **Kind words.** Nothing that frightens or blames.
- **An accurate sky.** Positions are tested against published ones. Keep them that way.
- **No dependencies.** The server uses only Node; the pages use only the browser.
- **Plain language.** Messages and docs are read by people who aren't developers. Say what to do, not what went wrong inside.
- Add or update tests with your change, and run `npm test` before opening a pull request.

## Pull requests

Keep each one to a single change, describe what someone would see before and after, and add a screenshot for anything visual.

By contributing, you agree that your contribution is licensed under the [MIT licence](LICENSE).

## Be kind

Assume good intent, keep feedback about the work, and help newcomers. Harassment of any kind isn't welcome here.
