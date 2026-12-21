// What Starchart says about a chart: the notes it writes itself, and what it asks the AI for when you
// add your own key. Readings are for entertainment and reflection. They talk about tendencies and
// themes, never about what will happen, and never about what to decide.
import { SIGNS, signOf, pointName, aspectName, chartText, transits, synastry } from './chart.js';

export const CARE = 'Starchart is for entertainment and reflection. It doesn\'t predict events, and it isn\'t advice about health, money, work or relationships.';

const PROMPTS = {
  fire: ['What would you start today if it didn\'t have to be perfect?', 'Where did you feel most alive this week?', 'What are you looking forward to, and why?', 'What would you do today if you trusted yourself a little more?'],
  earth: ['What small, steady thing would make tomorrow easier?', 'What did your body ask for today?', 'What are you building slowly, and how is it going?', 'What would "enough" look like today?'],
  air: ['Which conversation has been on your mind, and what do you want to say?', 'What idea keeps coming back to you?', 'Who taught you something lately?', 'What would you ask a friend about your day?'],
  water: ['What feeling has been asking for your attention lately?', 'Who made you feel cared for recently?', 'What memory came back to you this week?', 'What do you need more of right now?'],
};
const TONE = { easy: 'a gentle day for', hard: 'a day that may ask for patience with', strong: 'a day that turns up the volume on' };
const AREA = { sun: 'how you see yourself', moon: 'your feelings', mercury: 'how you think and talk', venus: 'what you enjoy and who you care about', mars: 'your drive', jupiter: 'your hopes', saturn: 'your responsibilities', uranus: 'your wish for change', neptune: 'your imagination', pluto: 'what runs deep', asc: 'how you come across' };
const TONE_OF = { conjunction: 'strong', sextile: 'easy', trine: 'easy', square: 'hard', opposition: 'hard' };

const dayNumber = (date) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 864e5);

/** The note Starchart writes for a day by itself, without an AI key. */
export function builtInNote(chart, date) {
  const t = transits(chart, new Date(`${date}T12:00:00Z`));
  const moon = SIGNS.find((s) => s.name === t.moonSign);
  const lines = [`The Moon is in ${moon.name} today, which tends to bring a wish for ${moon.needs}.`];
  const top = t.touches[0];
  if (top) lines.push(`Today's ${pointName(top.a)} is ${aspectName(top.type)} your ${pointName(top.b)}: ${TONE[TONE_OF[top.type]]} ${AREA[top.b]}.`);
  const list = PROMPTS[moon.element];
  return { date, headline: `A ${moon.name} Moon day`, note: lines.join(' '), prompt: list[dayNumber(date) % list.length], by: 'starchart', moonSign: moon.name, touches: t.touches.slice(0, 3) };
}

/* ------------------------------------------------------------------ for the AI */

const RULES = `You write short, warm astrology readings in Starchart, an app people use for entertainment and reflection.
Rules:
- Use only the chart details you are given. Don't invent placements.
- Write in plain, everyday words. If you use an astrology term, say what it means in a few words.
- Talk about tendencies, moods and themes to reflect on. Never predict events, luck, dates or outcomes.
- Never tell the person what to decide about health, money, work, legal matters or relationships, and never say a relationship is doomed, destined or "meant to be".
- No fear, no fatalism, no medical, financial or diagnostic claims. Don't say astrology is proven.
- Be kind and honest rather than flattering. Speak to the person as "you".`;

export const DAILY_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['headline', 'note', 'prompt'],
  properties: {
    headline: { type: 'string', description: 'Four to eight words that sum up the day\'s theme.' },
    note: { type: 'string', description: 'Two or three sentences about the day\'s mood and what it might be worth noticing.' },
    prompt: { type: 'string', description: 'One open journal question for the day.' },
  },
};
export const OVERVIEW_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['summary', 'sections'],
  properties: {
    summary: { type: 'string', description: 'Two or three sentences that sum up the chart.' },
    sections: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['title', 'text'], properties: { title: { type: 'string' }, text: { type: 'string' } } } },
  },
};
export const MATCH_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['summary', 'easy', 'work'],
  properties: {
    summary: { type: 'string', description: 'Two or three sentences on how these two charts meet.' },
    easy: { type: 'array', items: { type: 'string' }, description: 'Two to four things that may come easily between them.' },
    work: { type: 'array', items: { type: 'string' }, description: 'Two to four things they may need to talk about or be patient with.' },
  },
};

export function dailyAsk(person, date) {
  const t = transits(person.chart, new Date(`${date}T12:00:00Z`));
  const touches = t.touches.map((x) => `today's ${pointName(x.a)} ${aspectName(x.type)} natal ${pointName(x.b)} (orb ${x.orb}°)`).join('; ');
  return {
    system: `${RULES}\nWrite a note for one day: the mood of the day for this person, and one journal question.`,
    text: `${chartText(person.chart, person.name)}\n\nThe sky on ${date}: the Sun is in ${t.sunSign} and the Moon is in ${t.moonSign}.${touches ? ` How it touches this chart: ${touches}.` : ''}`,
    schema: DAILY_SCHEMA,
  };
}
export function overviewAsk(person) {
  return {
    system: `${RULES}\nWrite a reading of the whole birth chart: a short summary, then four to six sections with short titles (for example "How you think", "What you need to feel at home"), each two to four sentences.${person.chart.timeKnown ? '' : ' The birth time is unknown, so don\'t mention a rising sign or houses.'}`,
    text: chartText(person.chart, person.name),
    schema: OVERVIEW_SCHEMA,
  };
}
export function matchAsk(a, b) {
  const links = synastry(a.chart, b.chart).map((x) => `${a.name}'s ${pointName(x.a)} ${aspectName(x.type)} ${b.name}'s ${pointName(x.b)}`).join('; ');
  return {
    system: `${RULES}\nWrite about how two birth charts meet, for two people who both chose to share their details. Talk about how they might get along and what they might talk about. Don't score or rate the relationship.`,
    text: `${chartText(a.chart, a.name)}\n\n${chartText(b.chart, b.name)}\n\nWhere the charts meet: ${links || 'no close links'}.`,
    schema: MATCH_SCHEMA,
  };
}

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, max);
const list = (v, n, max) => (Array.isArray(v) ? v : []).map((x) => clean(x, max)).filter(Boolean).slice(0, n);

export function readDaily(raw, date) {
  const r = { date, headline: clean(raw?.headline, 80), note: clean(raw?.note, 900), prompt: clean(raw?.prompt, 300), by: 'ai' };
  if (!r.note) throw new Error('empty');
  return r;
}
export function readOverview(raw) {
  const r = { summary: clean(raw?.summary, 900), sections: (Array.isArray(raw?.sections) ? raw.sections : []).map((s) => ({ title: clean(s?.title, 80), text: clean(s?.text, 1500) })).filter((s) => s.title && s.text).slice(0, 8) };
  if (!r.summary && !r.sections.length) throw new Error('empty');
  return r;
}
export function readMatch(raw) {
  const r = { summary: clean(raw?.summary, 900), easy: list(raw?.easy, 5, 400), work: list(raw?.work, 5, 400) };
  if (!r.summary) throw new Error('empty');
  return r;
}

export { signOf };
