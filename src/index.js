const state = {};
let timer;

function add(time, data) {
  if (!state[time]) {
    state[time] = [data];
  } else {
    state[time].push(data);
  }

  runWorker();

  // unsubscribe
  return () => {
    if (!state[time]) return;
    const index = state[time].indexOf(data);

    state[time].splice(index, 1);
    if (state[time].length === 0) delete state[time];
  };
}

// API:
const at = (time, cb) => add(time, { cb });
const after = (ms, cb) => add(Date.now() + ms, { cb });
const every = (ms, cb) => {
  let stopped;

  const register = () => {
    add(Date.now() + ms, {
      cb: () => {
        if (stopped) return;
        cb();
        register();
      },
    });
  };

  register();
  return () => (stopped = true);
};
const tick = cb =>
  add(Date.now(), {
    cb: () => {
      cb();
      every(1, cb);
    },
  });
const nextTick = cb => at(Date.now() + 1, cb);

// Create timers store
function create() {
  const store = new Map();

  return {
    after(ms, cb) {
      const clear = store.get(cb);
      if (clear) clear();
      store.set(cb, after(ms, cb));
    },
    clear(cb) {
      if (cb) {
        const clear = store.get(cb);
        if (clear) clear();
        return;
      }

      store.forEach(clear => clear());
    },
  };
}

function worker() {
  const now = Date.now();

  Object.keys(state).some(time => {
    if (parseInt(time, 10) > now) return;

    // flush all callbacks, registered at current time
    state[time] &&
      state[time].forEach(({ cb }) => {
        try {
          cb();
        } catch (e) {} // eslint-disable-line
      });

    delete state[time];
  });

  if (Object.keys(state).length > 0) runWorker();
}

// Sleep until the earliest timer is due, then flush it in a frame
function runWorker() {
  if (typeof window === 'undefined') return;
  clearTimeout(timer);
  const delay = Math.min(...Object.keys(state)) - Date.now();
  timer = setTimeout(() => window.requestAnimationFrame(worker), delay);
}

export { create, at, after, every, tick, nextTick };
