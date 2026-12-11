// Timers that fire inside requestAnimationFrame.
//
// Callbacks run in a rAF frame, so they wait while the UI thread is busy and
// pause in hidden tabs, like before. What changed in 0.2.0: the loop no longer
// polls every frame while a timer is pending. One setTimeout sleeps until the
// earliest timer is due, then asks for a single frame and flushes everything
// due by then. `tick` still runs every frame.

const hasRaf = typeof requestAnimationFrame === 'function';
const raf = hasRaf ? cb => requestAnimationFrame(cb) : cb => setTimeout(cb, 0);

const state = {}; // time -> [entry]
let wakeAt = Infinity; // time the pending setTimeout wakes for
let wakeTimer = null;
let frameRequested = false;

function safeCall(cb) {
  try {
    cb();
  } catch (e) {
    // One failing callback never breaks the others.
    console.error(e); // eslint-disable-line no-console
  }
}

function earliest() {
  let min = Infinity;
  for (const time in state) {
    const t = +time;
    if (t < min) min = t;
  }
  return min;
}

function schedule() {
  if (frameRequested) return; // flush reschedules when it runs

  const next = earliest();

  if (next === Infinity) {
    if (wakeTimer !== null) clearTimeout(wakeTimer);
    wakeTimer = null;
    wakeAt = Infinity;
    return;
  }

  if (wakeTimer !== null && wakeAt <= next) return;
  if (wakeTimer !== null) clearTimeout(wakeTimer);

  wakeAt = next;
  wakeTimer = setTimeout(() => {
    wakeTimer = null;
    wakeAt = Infinity;
    frameRequested = true;
    raf(flush);
  }, Math.max(0, next - Date.now()));
}

function flush() {
  frameRequested = false;
  const now = Date.now();

  Object.keys(state).forEach(time => {
    if (+time > now) return;
    const entries = state[time];
    delete state[time];
    entries.forEach(entry => safeCall(entry.cb));
  });

  schedule();
}

function add(time, cb) {
  const entry = { cb };

  if (!state[time]) state[time] = [entry];
  else state[time].push(entry);

  schedule();

  // unsubscribe
  return () => {
    const list = state[time];
    if (!list) return;
    const index = list.indexOf(entry);
    if (index === -1) return;
    list.splice(index, 1);
    if (list.length === 0) {
      delete state[time];
      schedule();
    }
  };
}

// API:
const at = (time, cb) => add(time, cb);
const after = (ms, cb) => add(Date.now() + ms, cb);
const nextTick = cb => after(1, cb);

const every = (ms, cb) => {
  let stopped = false;
  let clear = () => {};

  const register = () => {
    clear = after(ms, () => {
      if (stopped) return;
      cb();
      if (!stopped) register();
    });
  };

  register();

  return () => {
    stopped = true;
    clear();
  };
};

// Every frame, for animations.
const tick = cb => {
  let stopped = false;

  const loop = () => {
    if (stopped) return;
    safeCall(cb);
    if (!stopped) raf(loop);
  };

  raf(loop);

  return () => {
    stopped = true;
  };
};

// Create timers store
function create() {
  const store = new Map();

  return {
    after(ms, cb) {
      const prev = store.get(cb);
      if (prev) prev();

      const clear = after(ms, () => {
        store.delete(cb);
        cb();
      });

      store.set(cb, clear);

      return () => {
        clear();
        if (store.get(cb) === clear) store.delete(cb);
      };
    },
    clear(cb) {
      if (cb) {
        const clear = store.get(cb);
        if (clear) clear();
        store.delete(cb);
        return;
      }

      store.forEach(clear => clear());
      store.clear();
    },
  };
}

export { create, at, after, every, tick, nextTick };
