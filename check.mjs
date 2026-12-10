// check.mjs: checks your app's code the way a reviewer would.
//
// Run it in your Expo project folder (the one with App.js and package.json):
//
//     node check.mjs
//
// Each line says PASS or FAIL, and a FAIL line says what came back instead. It reads your files fresh
// every time, so just run it again after a change. The checks call the functions in src/logic with values of
// their own, and read your screens as text, so they run without a phone. Trying the app on a phone is still
// your part: the test plan in the guide says what to try. You do not need to change this file.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inspect, isDeepStrictEqual } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const SECONDS = 5;                                // the most time one check may take
const HERE = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------- what the checks use
const CHECKS = [];

function check(name, fn) {
  CHECKS.push({ name, fn });
}

class Failed extends Error {}

function fail(message) {
  throw new Failed(message);
}

function show(value) {
  const text = inspect(value, { depth: 5, breakLength: Infinity, maxArrayLength: 40, maxStringLength: 200 });
  return text.length > 400 ? `${text.slice(0, 400)} (and more)` : text;
}

// expect(actual, wanted): the same value, compared all the way down (arrays and objects too).
function expect(actual, wanted, what = '') {
  if (!isDeepStrictEqual(actual, wanted)) {
    fail(`${what ? `${what}: ` : ''}got ${show(actual)}, expected ${show(wanted)}`);
  }
}

// ok(test, message): fail with the message when the test is false.
function ok(test, message) {
  if (!test) fail(message);
}

// throws(fn, what): the call must throw an Error; gives back its message.
function throws(fn, what) {
  try {
    fn();
  } catch (err) {
    if (err instanceof Failed || isTodo(err)) throw err;
    return String(err && err.message);
  }
  return fail(`${what}: expected an error, but it gave an answer instead`);
}

// fakeAsyncStorage(): a stand-in for AsyncStorage. Like the real one, every call returns a Promise and every
// value is kept as text. storage.calls lists what your code asked it to do.
function fakeAsyncStorage(start = {}) {
  const data = new Map(Object.entries(start).map(([k, v]) => [k, String(v)]));
  const calls = [];
  const later = (value) => new Promise((resolve) => setTimeout(() => resolve(value), 1));
  return {
    data,
    calls,
    getItem: (k) => { calls.push(['getItem', k]); return later(data.has(k) ? data.get(k) : null); },
    setItem: (k, v) => { calls.push(['setItem', k]); data.set(k, String(v)); return later(undefined); },
    removeItem: (k) => { calls.push(['removeItem', k]); data.delete(k); return later(undefined); },
    clear: () => { calls.push(['clear']); data.clear(); return later(undefined); },
    getAllKeys: () => { calls.push(['getAllKeys']); return later([...data.keys()]); },
    multiRemove: (keys) => { calls.push(['multiRemove', keys]); for (const k of keys) data.delete(k); return later(undefined); },
  };
}

// load('./src/logic/split.js'): your module, loaded fresh, or a message that says why it would not load.
async function load(file) {
  try {
    return await import(`${pathToFileURL(path.join(HERE, file)).href}?fresh=${Date.now()}`);
  } catch (err) {
    parentPort.postMessage({ type: 'fatal', text: `${file} could not be loaded, so no check ran.\n${describe(err)}` });
    setInterval(() => {}, 60000);              // wait here until the supervisor stops this thread
    return new Promise(() => {});
  }
}

function isTodo(err) {
  return err instanceof Error && /^TODO \d+/.test(err.message);
}

// Where an error happened in your files: "split.js line 42".
function whereIn(err) {
  for (const line of String(err && err.stack).split('\n')) {
    const m = line.match(/file:\/\/\/?(.+?):(\d+):\d+\)?$/);
    if (!m) continue;
    const name = path.basename(decodeURIComponent(m[1]).replace(/\?fresh=\d+$/, ''));
    if (name !== 'check.mjs') return `${name} line ${m[2]}`;
  }
  return '';
}

function describe(err) {
  if (err instanceof Failed) return err.message;
  if (isTodo(err)) return `not written yet: ${err.message}`;
  if (!(err instanceof Error)) return `your code threw ${show(err)}, not an Error`;
  const where = whereIn(err);
  let text = `${err.name}: ${err.message}${where ? ` (${where})` : ''}`;
  if (/react-native|expo|@react-navigation|async-storage/.test(err.message) || /react-native/.test(String(err.stack))) {
    text += '\nThe checks run without a phone, so the files in src/logic must not import react-native or an '
      + 'Expo package: keep those imports in the screens, and pass values to your functions instead';
  } else if (err.name === 'SyntaxError' && !where) {
    const at = String(err.stack).split('\n')[0];
    if (at.includes('file:')) text += `\nat ${at.replace(/^file:\/\/\/?/, '')}`;
  }
  return text;
}

// ---------------------------------------------------------------- reading your files as text
// The checks read your screens the way a reviewer reads the source: what each one draws and which props it
// passes. They never run the screens, so how the app looks and feels is for you to test on a phone.

// fileText('App.js'): the text of a file in this folder, or a FAIL that says it is missing.
function fileText(file) {
  const full = path.join(HERE, file);
  if (!existsSync(full)) fail(`${file} is missing: it should be in this folder, next to check.mjs`);
  return readFileSync(full, 'utf8');
}

function fileExists(file) {
  return existsSync(path.join(HERE, file));
}

function fileSize(file) {
  return statSync(path.join(HERE, file)).size;
}

// insideString(line, i): true when position i on this line is inside a string.
function insideString(line, i) {
  let open = null;
  for (let j = 0; j < i; j += 1) {
    const c = line[j];
    if (c === '\\') {
      j += 1;
    } else if (open) {
      if (c === open) open = null;
    } else if (c === '"' || c === "'" || c === '`') {
      if (line.indexOf(c, j + 1) !== -1) open = c;
    }
  }
  return open !== null;
}

// code('App.js'): the file's text with its comments blanked out (line numbers stay the same), so a comment
// that mentions a name does not count as using it.
function code(file) {
  const text = fileText(file).replace(/\r\n/g, '\n');
  const blanked = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  return blanked.split('\n').map((line) => {
    for (let i = line.indexOf('//'); i !== -1; i = line.indexOf('//', i + 2)) {
      const before = i === 0 ? ' ' : line[i - 1];
      if (/[\s;,{}()]/.test(before) && !insideString(line, i)) return line.slice(0, i);
    }
    return line;
  }).join('\n');
}

// The end of the {...} that starts at text[i]: strings are skipped, but only within one line, so an
// apostrophe in words on the screen does not throw the count off.
function braceEnd(text, i) {
  let depth = 0;
  for (let j = i; j < text.length; j += 1) {
    const c = text[j];
    if (c === '"' || c === "'" || c === '`') {
      const lineEnd = c === '`' ? text.length : (text.indexOf('\n', j) === -1 ? text.length : text.indexOf('\n', j));
      let k = j + 1;
      while (k < lineEnd && text[k] !== c) k += text[k] === '\\' ? 2 : 1;
      if (k < lineEnd) j = k;
    } else if (c === '{') {
      depth += 1;
    } else if (c === '}') {
      depth -= 1;
      if (depth === 0) return j;
    }
  }
  return text.length - 1;
}

function lineAt(text, index) {
  return text.slice(0, index).split('\n').length;
}

// tags(text, 'TextInput'): every <TextInput ...> in the text, as { name, props, line, body }. props maps each
// prop to its value as written: "decimal-pad" for keyboardType="decimal-pad" or keyboardType={'decimal-pad'},
// the code inside the braces for anything else, and 'true' for a prop with no value. body is what sits
// between <TextInput> and </TextInput> (empty for <TextInput />).
function tags(text, name) {
  const found = [];
  const re = new RegExp(`<${name.replace(/\./g, '\\.')}(?=[\\s/>])`, 'g');
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const props = {};
    let i = m.index + m[0].length;
    let closed = false;
    while (i < text.length) {
      while (/\s/.test(text[i])) i += 1;
      if (text[i] === '/' && text[i + 1] === '>') {
        closed = true;
        i += 2;
        break;
      }
      if (text[i] === '>') {
        i += 1;
        break;
      }
      if (text[i] === '{') {
        const end = braceEnd(text, i);
        props['...'] = text.slice(i + 1, end).trim();
        i = end + 1;
        continue;
      }
      const key = /^[A-Za-z_$][\w$.:-]*/.exec(text.slice(i, i + 80));
      if (!key) {
        i += 1;
        continue;
      }
      i += key[0].length;
      while (/\s/.test(text[i])) i += 1;
      if (text[i] !== '=') {
        props[key[0]] = 'true';
        continue;
      }
      i += 1;
      while (/\s/.test(text[i])) i += 1;
      if (text[i] === '"' || text[i] === "'") {
        const end = text.indexOf(text[i], i + 1);
        props[key[0]] = text.slice(i + 1, end);
        i = end + 1;
      } else if (text[i] === '{') {
        const end = braceEnd(text, i);
        const inner = text.slice(i + 1, end).trim();
        const lone = /^(['"])([^'"]*)\1$/.exec(inner);
        props[key[0]] = lone ? lone[2] : inner;
        i = end + 1;
      }
    }
    let body = '';
    if (!closed) {
      const open = new RegExp(`<${name.replace(/\./g, '\\.')}(?=[\\s>])`, 'g');
      const shut = new RegExp(`</${name.replace(/\./g, '\\.')}\\s*>`, 'g');
      let depth = 1;
      let at = i;
      for (;;) {
        open.lastIndex = at;
        shut.lastIndex = at;
        const o = open.exec(text);
        const s = shut.exec(text);
        if (!s) {
          at = text.length;
          break;
        }
        if (o && o.index < s.index) {
          const selfClose = text.slice(o.index, text.indexOf('>', o.index) + 1).endsWith('/>');
          if (!selfClose) depth += 1;
          at = o.index + 1;
        } else {
          depth -= 1;
          at = s.index;
          if (depth === 0) break;
          at = s.index + 1;
        }
      }
      body = text.slice(i, at);
    }
    found.push({ name, props, line: lineAt(text, m.index), body });
  }
  return found;
}

// uses(text, 'useState'): true when the name is called, as in
// useState( or useState<...>(.
function uses(text, name) {
  return new RegExp(`\\b${name.replace(/\./g, '\\.')}\\s*\\(`).test(text);
}

// importsFrom(text, 'react-native'): the names a file imports from a package, as a list.
function importsFrom(text, from) {
  const names = [];
  const re = new RegExp(`import\\s+((?:(?!\\bimport\\b)[\\s\\S])*?)\\s+from\\s+['"]${from.replace(/[/.]/g, '\\$&')}['"]`, 'g');
  for (const m of text.matchAll(re)) {
    const part = m[1];
    const braces = /\{([\s\S]*?)\}/.exec(part);
    if (braces) names.push(...braces[1].split(',').map((n) => n.trim().split(/\s+as\s+/)[0]).filter(Boolean));
    const lead = part.replace(/\{[\s\S]*?\}/, '').replace(/,/g, ' ').trim();
    if (lead) names.push(lead.replace(/^\*\s+as\s+/, ''));
  }
  return names;
}

// appConfig(): the "expo" part of app.json. packageJson(): package.json, read as JSON.
function readJson(file) {
  const text = fileText(file);
  try {
    return JSON.parse(text);
  } catch (err) {
    return fail(`${file} is not valid JSON: ${err.message}. Look for a missing comma or quote near there`);
  }
}

function appConfig() {
  const json = readJson('app.json');
  ok(json && typeof json.expo === 'object', 'app.json has no "expo": { ... } part');
  return json.expo;
}

function packageJson() {
  return readJson('package.json');
}

// pngSize('assets/icon.png'): { width, height } from the picture's header, or a FAIL if it is not a PNG.
function pngSize(file) {
  const full = path.join(HERE, file);
  if (!existsSync(full)) fail(`${file} is missing`);
  const head = readFileSync(full).subarray(0, 24);
  ok(head.length === 24 && head.readUInt32BE(0) === 0x89504e47 && head.toString('latin1', 12, 16) === 'IHDR',
    `${file} is not a PNG picture (an app icon must be a .png file)`);
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}

// ---------------------------------------------------------------- the supervisor (the first thread)
// The checks run in a second thread, so a loop that never ends can be stopped after SECONDS and the
// checks after it still run.
function runFrom(from) {
  return new Promise((resolve) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { from }, stdout: true, stderr: true });
    let total = 0;
    let passed = 0;
    let current = null;
    let logs = [];
    let timer = null;
    let settled = false;
    const finish = (stoppedAt) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      resolve({ total, passed, stoppedAt });
    };
    const report = (good, name, detail) => {
      console.log(`  ${good ? 'PASS' : 'FAIL'}  ${name}`);
      if (detail) for (const line of detail.split('\n')) console.log(`        ${line}`);
      for (const line of logs.slice(0, 5)) console.log(`        console.log in your code: ${line}`);
      if (logs.length > 5) console.log(`        (and ${logs.length - 5} more console.log lines)`);
      logs = [];
    };
    worker.stdout.on('data', (d) => process.stdout.write(d));
    worker.stderr.on('data', (d) => process.stdout.write(d));
    worker.on('message', (m) => {
      if (m.type === 'total') total = m.n;
      if (m.type === 'log') logs.push(m.text);
      if (m.type === 'done') finish(null);
      if (m.type === 'fatal') {
        console.log(m.text);
        finish(null);
      }
      if (m.type === 'start') {
        current = m;
        clearTimeout(timer);
        timer = setTimeout(() => {
          report(false, m.name, `still running after ${SECONDS} seconds: look for a loop that never ends`);
          finish(m.i);
        }, SECONDS * 1000);
      }
      if (m.type === 'result') {
        clearTimeout(timer);
        current = null;
        if (m.ok) passed += 1;
        report(m.ok, m.name, m.detail);
      }
    });
    worker.on('error', (err) => {
      if (settled) return;
      if (current) {
        report(false, current.name, describe(err));
        finish(current.i);
      } else {
        console.log(describe(err));
        finish(null);
      }
    });
    worker.on('exit', () => {
      if (current && !settled) {
        report(false, current.name, 'it waited for something that never happened (a Promise that never settles?)');
        finish(current.i);
      } else {
        finish(null);
      }
    });
  });
}

if (isMainThread) {
  console.log('Checking your app\n');
  let from = 0;
  let total = 0;
  let passed = 0;
  for (;;) {
    const r = await runFrom(from);
    total = Math.max(total, r.total);
    passed += r.passed;
    if (r.stoppedAt === null) break;
    from = r.stoppedAt + 1;
  }
  if (total > 0) console.log(`\n${passed} of ${total} checks passed.`);
  process.exit(total > 0 && passed === total ? 0 : 1);
}

// ---------------------------------------------------------------- the checks (the second thread)
// Your app's .js files use import and export, as Expo reads them, and leave out ".js" in their imports:
// these two small rules let Node.js load them the same way.
const HOOKS = `
export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (err) {
    if (!/^[.][.]?[/]/.test(specifier)) throw err;
    const [bare, query] = specifier.split('?');
    for (const ending of ['.js', '/index.js']) {
      try {
        return await nextResolve(bare + ending + (query ? '?' + query : ''), context);
      } catch {}
    }
    throw err;
  }
}
export async function load(url, context, nextLoad) {
  if (url.startsWith('file:') && /[.]js([?]|$)/.test(url) && !url.includes('/node_modules/')) {
    return nextLoad(url, { ...context, format: 'module' });
  }
  return nextLoad(url, context);
}`;
register(`data:text/javascript,${encodeURIComponent(HOOKS)}`);

for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
  console[level] = (...args) => parentPort.postMessage({
    type: 'log', text: args.map((a) => (typeof a === 'string' ? a : show(a))).join(' ').slice(0, 300),
  });
}

const NAV = ['@react-navigation/native', '@react-navigation/native-stack', 'react-native-screens',
  'react-native-safe-area-context'];

// A habit to test with, frozen all the way down, so that changing it in place fails with an error.
function frozen(habits) {
  for (const habit of habits) {
    Object.freeze(habit.done);
    Object.freeze(habit);
  }
  return Object.freeze(habits);
}

// ---------------------------------------------------------------- your project
check('This is an Expo project, with the four navigation packages installed', () => {
  const deps = { ...packageJson().dependencies };
  for (const name of ['expo', 'react', 'react-native']) {
    ok(deps[name], `package.json does not list ${name}: run node check.mjs in the folder that `
      + 'create-expo-app made, after copying the kit into it');
  }
  const missing = NAV.filter((name) => !deps[name]);
  ok(!missing.length, `not installed yet: ${missing.join(', ')}. Run: npx expo install ${NAV.join(' ')}`);
});

check('App.js, the two screens, the row and the shared list are the kit\'s', () => {
  ok(/from\s+['"]\.\/src\/HabitsContext['"]/.test(code('App.js')),
    'App.js does not import ./src/HabitsContext: copy App.js from the kit over the one create-expo-app made');
  for (const file of ['src/screens/HabitListScreen.js', 'src/screens/HabitScreen.js', 'src/components/HabitRow.js',
    'src/logic/sample.js', 'src/todo.js']) {
    ok(fileExists(file), `${file} is missing: copy the src folder from the kit`);
  }
});

// ---------------------------------------------------------------- src/logic/habits.js
check('addDays counts across the end of a month, a year and February (done for you)', async () => {
  const { addDays } = await load('./src/logic/habits.js');
  expect(addDays('2026-12-31', 1), '2027-01-01', "addDays('2026-12-31', 1)");
  expect(addDays('2026-12-08', -7), '2026-12-01', "addDays('2026-12-08', -7)");
  expect(addDays('2027-03-01', -1), '2027-02-28', "addDays('2027-03-01', -1)");
  expect(addDays('2028-03-01', -1), '2028-02-29', "addDays('2028-03-01', -1), in a leap year");
});

check('dayKey writes a day as YYYY-MM-DD, with two-digit months and days (TODO 1)', async () => {
  const { dayKey } = await load('./src/logic/habits.js');
  expect(dayKey(new Date(2026, 11, 8, 12, 0)), '2026-12-08', 'dayKey for 8 December 2026 at noon');
  expect(dayKey(new Date(2027, 0, 5, 9, 30)), '2027-01-05', 'dayKey for 5 January 2027');
});

check('dayKey gives the day where the phone is, just after midnight and just before (TODO 1)', async () => {
  const { dayKey } = await load('./src/logic/habits.js');
  expect(dayKey(new Date(2026, 11, 8, 0, 30)), '2026-12-08', 'dayKey for 8 December at 00:30');
  expect(dayKey(new Date(2026, 11, 8, 23, 30)), '2026-12-08', 'dayKey for 8 December at 23:30');
  ok(!/toISOString/.test(code('src/logic/habits.js')), 'habits.js uses toISOString(), which gives the day in UTC: '
    + 'use getFullYear(), getMonth() and getDate(), which give the day where the phone is');
});

check('checkName turns down an empty name and one that is too long (TODO 2)', async () => {
  const { checkName } = await load('./src/logic/habits.js');
  expect(checkName('', []), 'Type a name for the habit.', "checkName('', [])");
  expect(checkName('    ', []), 'Type a name for the habit.', "checkName('    ', [])");
  expect(checkName('x'.repeat(41), []), 'Keep the name to 40 characters or fewer.', 'a name of 41 letters');
  expect(checkName(`  ${'x'.repeat(40)}  `, []), '', 'a name of 40 letters, with spaces around it');
  expect(checkName('Read 10 pages', []), '', "checkName('Read 10 pages', [])");
});

check('checkName turns down a name in use, whatever its capitals and spaces (TODO 2)', async () => {
  const { checkName } = await load('./src/logic/habits.js');
  const habits = [{ id: 'a', name: 'Read 10 pages', done: [] }, { id: 'b', name: 'Walk', done: [] }];
  expect(checkName(' read 10 PAGES ', habits), 'You already have a habit with this name.',
    "checkName(' read 10 PAGES ', ...) when Read 10 pages is in the list");
  expect(checkName('Read 10 pages', habits, 'a'), '', 'renaming habit a to its own name');
  expect(checkName('walk', habits, 'a'), 'You already have a habit with this name.',
    'renaming habit a to walk, the name of habit b');
});

check('addHabit and renameHabit (done for you) work once checkName does, and make a new list (TODO 2)', async () => {
  const { addHabit, renameHabit } = await load('./src/logic/habits.js');
  const habits = frozen([{ id: 'a', name: 'Read 10 pages', done: ['2026-12-07'] }]);
  expect(addHabit(habits, '  Walk  ', 'b'), {
    habits: [habits[0], { id: 'b', name: 'Walk', done: [] }], error: '',
  }, "addHabit(habits, '  Walk  ', 'b')");
  expect(addHabit(habits, '', 'b'), { habits, error: 'Type a name for the habit.' }, "addHabit(habits, '', 'b')");
  expect(renameHabit(habits, 'a', 'Read 20 pages').habits[0], { id: 'a', name: 'Read 20 pages', done: ['2026-12-07'] },
    "renameHabit(habits, 'a', 'Read 20 pages')");
});

check('toggleDone ticks a day, and keeps the days in date order (TODO 3)', async () => {
  const { toggleDone } = await load('./src/logic/habits.js');
  const habits = [{ id: 'a', name: 'Walk', done: ['2026-12-05', '2026-12-08'] }];
  expect(toggleDone(habits, 'a', '2026-12-07')[0].done, ['2026-12-05', '2026-12-07', '2026-12-08'],
    "the done list after toggleDone(habits, 'a', '2026-12-07')");
});

check('toggleDone unticks a ticked day, and leaves the other habits as they were (TODO 3)', async () => {
  const { toggleDone } = await load('./src/logic/habits.js');
  const habits = [{ id: 'a', name: 'Walk', done: ['2026-12-07', '2026-12-08'] }, { id: 'b', name: 'Read', done: [] }];
  const next = toggleDone(habits, 'a', '2026-12-08');
  expect(next[0].done, ['2026-12-07'], "the done list after toggleDone(habits, 'a', '2026-12-08')");
  ok(next[1] === habits[1], 'habit b was not changed, so give it back as it is (the same object), not a copy');
});

check('toggleDone makes a new list and a new habit, and never changes the old ones (TODO 3)', async () => {
  const { toggleDone } = await load('./src/logic/habits.js');
  const habits = frozen([{ id: 'a', name: 'Walk', done: ['2026-12-07'] }]);
  let next;
  try {
    next = toggleDone(habits, 'a', '2026-12-08');
  } catch (err) {
    if (err instanceof TypeError) {
      fail(`toggleDone changed the old list or habit (${err.message}): make copies with map, { ...habit } `
        + 'and [...habit.done], or filter');
    }
    throw err;
  }
  ok(Array.isArray(next) && next !== habits, 'toggleDone should give back a new list, made with habits.map');
  ok(next[0] !== habits[0], 'the ticked habit should be a new object: { ...habit, done }');
  expect(habits[0].done, ['2026-12-07'], 'the old habit\'s done list');
});

check('streak counts the days in a row up to today (TODO 4)', async () => {
  const { streak } = await load('./src/logic/habits.js');
  const habit = (done) => ({ id: 'a', name: 'Walk', done });
  expect(streak(habit(['2026-12-06', '2026-12-07', '2026-12-08']), '2026-12-08'), 3, 'ticked on the 6th, 7th and 8th');
  expect(streak(habit(['2026-12-01', '2026-12-07', '2026-12-08']), '2026-12-08'), 2, 'ticked on the 1st, 7th and 8th');
  expect(streak(habit([]), '2026-12-08'), 0, 'never ticked');
});

check('A streak that reached yesterday is still alive today; an older one is not (TODO 4)', async () => {
  const { streak } = await load('./src/logic/habits.js');
  const habit = (done) => ({ id: 'a', name: 'Walk', done });
  expect(streak(habit(['2026-12-06', '2026-12-07']), '2026-12-08'), 2, 'ticked on the 6th and 7th, today the 8th');
  expect(streak(habit(['2026-12-05', '2026-12-06']), '2026-12-08'), 0, 'ticked on the 5th and 6th, today the 8th');
});

check('streak counts across the end of a month, with the days in any order (TODO 4)', async () => {
  const { streak } = await load('./src/logic/habits.js');
  const habit = { id: 'a', name: 'Walk', done: ['2026-12-01', '2026-11-29', '2026-11-30', '2026-11-27'] };
  expect(streak(habit, '2026-12-01'), 3, 'ticked on 27, 29 and 30 November and 1 December, today 1 December');
});

check('bestStreak, lastDays and the made-up habits are there (done for you)', async () => {
  const { bestStreak, lastDays } = await load('./src/logic/habits.js');
  const { sampleHabits } = await load('./src/logic/sample.js');
  expect(bestStreak({ done: ['2026-12-01', '2026-12-02', '2026-12-05', '2026-12-06', '2026-12-07'] }), 3, 'bestStreak');
  expect(lastDays({ done: ['2026-12-08'] }, '2026-12-08', 2),
    [{ day: '2026-12-07', name: 'Mon', done: false }, { day: '2026-12-08', name: 'Tue', done: true }],
    "lastDays(habit, '2026-12-08', 2)");
  expect(sampleHabits('2026-12-08').length, 3, 'the number of made-up habits');
});

// ---------------------------------------------------------------- App.js
check('App.js wraps the screens in a NavigationContainer and a native stack (done for you)', () => {
  const app = code('App.js');
  ok(importsFrom(app, '@react-navigation/native').includes('NavigationContainer'),
    'App.js should import NavigationContainer from @react-navigation/native');
  ok(importsFrom(app, '@react-navigation/native-stack').includes('createNativeStackNavigator'),
    'App.js should import createNativeStackNavigator from @react-navigation/native-stack');
  ok(tags(app, 'NavigationContainer').length === 1 && tags(app, 'Stack.Navigator').length === 1,
    'App.js should draw one NavigationContainer with one Stack.Navigator inside it');
});

check('The stack has two screens: Habits (the list) and Habit (one habit) (TODO 5)', () => {
  const screens = tags(code('App.js'), 'Stack.Screen');
  const list = screens.find((s) => s.props.name === 'Habits');
  const one = screens.find((s) => s.props.name === 'Habit');
  ok(list && list.props.component === 'HabitListScreen', 'keep <Stack.Screen name="Habits" component={HabitListScreen} ... />');
  ok(one, 'add <Stack.Screen name="Habit" component={HabitScreen} ... /> inside the Stack.Navigator');
  expect(one.props.component, 'HabitScreen', 'the component of the Habit screen');
});

// ---------------------------------------------------------------- the list screen and the row
check('The list screen shows the habits in a FlatList, not a map in a ScrollView (TODO 6)', () => {
  const screen = code('src/screens/HabitListScreen.js');
  const list = tags(screen, 'FlatList')[0];
  ok(list, 'draw the habits with a FlatList');
  expect(list.props.data, 'habits', 'the FlatList\'s data');
  ok(!/habits\.map\(/.test(screen), 'let the FlatList draw the rows, instead of habits.map(...)');
});

check('Each row is a HabitRow, and has the habit\'s id as its key (TODO 6)', () => {
  const list = tags(code('src/screens/HabitListScreen.js'), 'FlatList')[0];
  ok(list, 'draw the habits with a FlatList');
  ok(/\.id\b/.test(list.props.keyExtractor || ''), 'add keyExtractor={(habit) => habit.id}');
  ok(/<HabitRow[\s\S]*habit=\{\s*item\s*\}/.test(list.props.renderItem || ''),
    'add renderItem={({ item }) => <HabitRow habit={item} />}');
});

check('The list says what to do when there are no habits yet: ListEmptyComponent (TODO 6)', () => {
  const list = tags(code('src/screens/HabitListScreen.js'), 'FlatList')[0];
  ok(list && list.props.ListEmptyComponent, 'add ListEmptyComponent={<Text ...>No habits yet ...</Text>}');
  ok(/<Text[\s\S]*?>\s*[A-Za-z]/.test(list.props.ListEmptyComponent), 'put a few words for the person in that Text');
  expect(list.props.ListHeaderComponent, 'header', 'keep ListHeaderComponent={header}: it holds the box to add a habit');
});

check('A press on a row opens the Habit screen with the habit\'s id in the params (TODO 7)', () => {
  const row = code('src/components/HabitRow.js');
  ok(/navigation\.navigate\(\s*['"]Habit['"]\s*,\s*\{\s*habitId\s*:\s*habit\.id\s*\}\s*\)/.test(row),
    "the row should call navigation.navigate('Habit', { habitId: habit.id }) when pressed");
  const main = tags(row, 'Pressable')[0];
  ok(main && /navigate\(/.test(main.props.onPress || ''), 'call navigate in the onPress of the first Pressable');
});

check('The tick is a checkbox for screen readers, checked when the habit is done today (TODO 7)', () => {
  const tick = tags(code('src/components/HabitRow.js'), 'Pressable').find((p) => /toggle\(/.test(p.props.onPress || ''));
  ok(tick, 'keep the second Pressable, whose onPress calls toggle(habit.id)');
  expect(tick.props.accessibilityRole, 'checkbox', 'the tick\'s accessibilityRole');
  ok(/checked\s*:\s*done\b/.test(tick.props.accessibilityState || ''), 'add accessibilityState={{ checked: done }}');
});

// ---------------------------------------------------------------- the Habit screen
check('The Habit screen finds its habit from the habitId in route.params (TODO 8)', () => {
  const screen = code('src/screens/HabitScreen.js');
  ok(/route\.params/.test(screen) && /habitId/.test(screen), 'read habitId from route.params');
  ok(/habits\.find\(/.test(screen), 'find the habit with habits.find((h) => h.id === habitId)');
  ok(!/const\s+habit\s*=\s*habits\[0\]/.test(screen), 'remove the stand-in line: const habit = habits[0];');
});

check('The header shows the habit\'s name, set with navigation.setOptions in a useEffect (TODO 8)', () => {
  const screen = code('src/screens/HabitScreen.js');
  ok(/navigation\.setOptions\(\s*\{\s*title\s*:/.test(screen), 'call navigation.setOptions({ title: name })');
  const at = screen.search(/useEffect\(/);
  ok(at !== -1 && /setOptions/.test(screen.slice(at, at + 300)), 'call setOptions inside useEffect(() => { ... }, [navigation, name])');
  ok(/\[[^\]]*\bname\b[^\]]*\]/.test(screen.slice(at, at + 300)), 'list name in the useEffect\'s array, so a rename changes the header');
});

check('A habit that is not in the list gets a message and a way back, not an empty screen (TODO 8)', () => {
  const screen = code('src/screens/HabitScreen.js');
  const at = screen.search(/if\s*\(\s*!\s*habit\s*\)/);
  ok(at !== -1, 'add if (!habit) { return ( ... ); } before the screen is drawn');
  const block = screen.slice(at, braceEnd(screen, screen.indexOf('{', at)));
  ok(/<Text[\s\S]*?>\s*[A-Za-z]/.test(block), 'in that block, say in a Text that the habit is not there');
  ok(/goBack\(\)/.test(block), 'and give a button whose onPress calls navigation.goBack()');
});

check('The rename box keeps its words and its message in state (TODO 9)', () => {
  const screen = code('src/screens/HabitScreen.js');
  ok(/\[\s*text\s*,\s*setText\s*\]\s*=\s*useState\(\s*name\s*\)/.test(screen), 'expected const [text, setText] = useState(name);');
  ok(/\[\s*error\s*,\s*setError\s*\]\s*=\s*useState\(\s*(''|"")\s*\)/.test(screen), "expected const [error, setError] = useState('');");
  const box = tags(screen, 'TextInput')[0];
  ok(box, 'keep the TextInput for the name');
  expect(box.props.value, 'text', 'the TextInput\'s value');
  ok(/setText\(/.test(box.props.onChangeText || '') || box.props.onChangeText === 'setText',
    'onChangeText should call setText with the new words');
});

check('Save the name calls rename, and shows its message when the name is turned down (TODO 9)', () => {
  const screen = code('src/screens/HabitScreen.js');
  const at = screen.search(/function\s+save\s*\(/);
  ok(at !== -1, 'keep function save() { ... } in HabitScreen');
  const open = screen.indexOf('{', at);
  const body = screen.slice(open + 1, braceEnd(screen, open));
  ok(/rename\(\s*habit\.id\s*,\s*text\s*\)/.test(body), 'save should call rename(habit.id, text)');
  ok(/setError\(/.test(body), 'keep what rename gives back with setError');
});

parentPort.postMessage({ type: 'total', n: CHECKS.length });
for (let i = workerData.from; i < CHECKS.length; i += 1) {
  const { name, fn } = CHECKS[i];
  parentPort.postMessage({ type: 'start', i, name });
  let detail = null;
  try {
    await fn();
  } catch (err) {
    detail = describe(err);
  }
  parentPort.postMessage({ type: 'result', i, name, ok: detail === null, detail });
}
parentPort.postMessage({ type: 'done' });
