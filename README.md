<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/starchart-logo.svg">
    <img src="assets/brand/starchart-logo-on-light.svg" alt="Starchart" width="300">
  </picture>
</p>

<p align="center"><b>Your birth chart, in words you can use.</b><br>Starchart works out your birth chart from your date, time and place of birth, explains each part in plain words, and gives you a short note and a journal question each day. It's for entertainment and reflection, it works without any AI, and with your own Claude or OpenAI key it writes fuller readings. You host it.</p>

<p align="center">
  <a href="https://amancollective.github.io/starchart/app/"><b>Try the demo</b></a> ·
  <a href="#install-it">Install it</a> ·
  <a href="#how-the-chart-is-worked-out">How the chart is worked out</a> ·
  <a href="#what-starchart-wont-do">What it won't do</a>
</p>

![Starchart showing Maya's chart: her Sun in Pisces, Moon in Aries and Aquarius rising, a chart wheel with the planets and the lines between them, each placement explained in a sentence, and the day's note with a journal question.](docs/example.png)

## What it does

Most astrology apps give you a wall of symbols, or a stream of predictions. Starchart does the maths properly, says what it means in a sentence, and leaves the rest to you.

1. **Add your birth details.** Your date and place of birth, and the time if you know it. Type the town and Starchart finds it and its time zone.
2. **Read your chart.** A chart wheel, your Sun, Moon and rising sign, and every placement explained in plain words: "How you tend to see the world: through feeling and imagination."
3. **Come back each day.** A short note on the day's sky and how it meets your chart, and one question for your journal. Answer it and it's kept in your journal, which you can search.

Also:

- **Fuller readings with your own key.** Add a Claude or OpenAI key and Starchart can write the day's note for you, a longer reading of your whole chart, and how your chart meets someone else's. Without a key, everything else works.
- **Friends and partners.** Add someone who chose to share their birth details with you, see their chart, and see what may come easily between you and what may be worth talking about. Starchart never scores a relationship.
- **Honest about unknown birth times.** Without a time, Starchart leaves out the rising sign and houses, and tells you when the Moon changed sign that day, so its sign may be the next one.
- **Backups.** Download everything as one file and restore it on another Starchart.

[Try the demo](https://amancollective.github.io/starchart/app/). It runs in your browser with a made-up person, Maya, and two friends: her chart, a few days of notes, her journal, and a comparison with Sam. Nothing is sent anywhere, so the demo can't write new readings.

## What Starchart won't do

Starchart is for entertainment and reflection, and it says so in the app.

- **No predictions.** It talks about moods and themes to notice, never about what will happen, when, or how lucky a day is.
- **No advice about your life.** It never tells you what to decide about your health, money, work, legal matters or relationships, and never says a relationship is doomed or "meant to be". The AI is told the same, in [src/reading.js](src/reading.js).
- **No claims that astrology is science.** The positions of the planets are real astronomy. What they "mean" is a tradition, written here as questions to think about.
- **No charts of people who didn't agree.** To add someone else you tick a box to say they chose to share their birth details with you.

## How the chart is worked out

Starchart works out where the Sun, Moon and planets were with published formulas (Paul Schlyter's method, with the main corrections for the Moon, Jupiter, Saturn and Uranus). The tests check them against worked examples in Jean Meeus's *Astronomical Algorithms* and against published positions for 1 January 2000, and they agree to within a fraction of a degree. That's well inside the width of a sign, for births between 1800 and 2100.

- **Time zones** come from your computer's own time zone data, which knows about past changes. Portugal, for example, was on Central European Time from 1992 to 1996, and a birth in Lisbon then is worked out that way.
- **The rising sign** comes from the birth time and place. A few minutes either way can change it, so use a birth certificate if you can.
- **Houses** are whole-sign houses: the rising sign is the first house, the next sign the second, and so on. They work at every latitude.
- **Aspects** (the lines between planets) use the usual five: together, helping, pushing against, in harmony with, and opposite, with orbs of 8°, 4°, 6°, 6° and 8°.
- **The place lookup** uses [Open-Meteo](https://open-meteo.com)'s free geocoding service, which needs no key. Only the name you type goes to it, from your server. You can turn it off with `STARCHART_PLACES=off` and enter coordinates instead.

## Install it

**To try it on your own computer:** you need [Node.js](https://nodejs.org) 22 or newer. Starchart has no other dependencies.

```bash
git clone https://github.com/amancollective/starchart.git
cd starchart
npm start
```

Open [http://localhost:8080](http://localhost:8080) and add your birth details. Without a password Starchart only answers on that computer.

**On Render:** fork this repository, then in [Render](https://render.com) choose **New**, then **Blueprint**, and pick your fork. You can leave the AI key empty and add it in the app later. Your charts and journal are kept on a disk, which needs one of Render's paid plans. Sign in with the `STARCHART_PASSWORD` that Render made for you, under **Environment**.

**With Docker:**

```bash
docker build -t starchart .
docker run -d -p 8080:8080 -v starchart-data:/data \
  -e STARCHART_PASSWORD='choose-a-long-password' \
  starchart
```

Put it behind your usual HTTPS proxy, and set `STARCHART_TRUST_PROXY=1` if the proxy is on another machine.

## Your AI key

Starchart works out charts and writes a short daily note on its own. For fuller notes and readings, add a key from [Anthropic](https://console.anthropic.com) (Claude) or [OpenAI](https://platform.openai.com) in **Settings**, or set it on the server. It uses `claude-opus-5-5` or `gpt-4.1` unless you name another model. The key stays on your server and never goes to the browser.

- **What's sent.** When you ask for a reading, the chart's placements and the first name you gave go to the AI service. Birth places, dates, and your journal don't.
- **What it costs.** You pay the AI service for what you use. A daily note is a small request and is written once per day unless you ask for it again.

## Settings

| Setting | What it does |
| --- | --- |
| `STARCHART_PASSWORD` | Your password. Needed on any server. Without it, Starchart only answers on the computer it runs on. |
| `STARCHART_AI_KEY` | Optional. Your Claude or OpenAI key, instead of entering it in the app. |
| `STARCHART_AI_PROVIDER` | `anthropic` (the default) or `openai`. |
| `STARCHART_AI_MODEL` | Optional. A different model. |
| `STARCHART_PLACES` | Set to `off` to turn off the place lookup. You then enter coordinates and a time zone. |
| `STARCHART_SECRET` | Optional. Signs your sign-in cookie. Set a long random value so sign-ins survive restarts. |
| `STARCHART_DATA_DIR` | Where everything is kept. Default `./data`. |
| `STARCHART_TRUST_PROXY` | Set to `1` behind a proxy such as Render's. |
| `PORT`, `HOST` | Where to listen. Default `127.0.0.1:8080`; use `HOST=0.0.0.0` on a server. |

Everything is kept in the data folder: `starchart.json` (people, notes, readings and your journal) and `config.json` (settings and your key, readable only by the account running Starchart). Back up that folder, or use **Download a backup** in Settings.

## Making changes

```bash
npm test        # positions against published values, charts, readings, the server (with pretend AI and place services) and the browser copy
npm run build   # copy src/ into site/shared/engine.js after you change it; the demo uses that copy
```

See [CONTRIBUTING.md](CONTRIBUTING.md). If a chart looks wrong, a report with the birth details (made up if you prefer, as long as they show the problem) and where another source puts the planet is very useful.

## Want help?

Starchart is made by **Aman Dudeja**. If you'd like it set up for you, get in touch at **[amandudeja.com](https://amandudeja.com)**.

## Licence

Starchart is released under the [MIT Licence](LICENSE). You can use it, change it and share it, also in your own products, as long as you keep the copyright notice. We chose MIT because a birth chart calculator is a small, useful building block, and we'd like people to reuse it freely.

The fonts are under the SIL Open Font Licence (see [site/fonts](site/fonts/README.md)). The demo's people are made up. AI service names belong to their owners, and Starchart isn't connected with any of them. The Starchart name and logo identify this project; see [docs/brand.md](docs/brand.md) for how to use them.

## Contributing

Bug reports, ideas and fixes are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md).
