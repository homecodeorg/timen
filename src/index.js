// Timers scheduled with setTimeout.
//
// Each timer is its own setTimeout, so an idle page does no work between
// timers. (Before 0.2.0 one requestAnimationFrame loop polled every frame while
// any timer was pending, which kept the main thread busy at 60 fps.) Only
// `tick` runs every frame, as asked.

function safeCall(cb) {
  try {
    cb();
  } catch (e) {
    // One failing callback never breaks the others.
    console.error(e); // eslint-disable-line no-console
  }
}

const after = (ms, cb) => {
  let id = setTimeout(() => {
    id = null;
    safeCall(cb);
  }, Math.max(0, ms));

  // unsubscribe
  return () => {
    if (id !== null) clearTimeout(id);
    id = null;
  };
};

const at = (time, cb) => after(time - Date.now(), cb);

const every = (ms, cb) => {
  let stopped = false;
  let clear = () => {};

  const register = () => {
    clear = after(ms, () => {
      if (stopped) return;
      safeCall(cb);
      if (!stopped) register();
    });
  };

  register();

  return () => {
    stopped = true;
    clear();
  };
};

const raf =
  typeof requestAnimationFrame === 'function'
    ? cb => requestAnimationFrame(cb)
    : cb => setTimeout(cb, 16);
const caf =
  typeof cancelAnimationFrame === 'function'
    ? id => cancelAnimationFrame(id)
    : id => clearTimeout(id);

const tick = cb => {
  let id = null;
  let stopped = false;

  const loop = () => {
    if (stopped) return;
    safeCall(cb);
    if (!stopped) id = raf(loop);
  };

  id = raf(loop);

  return () => {
    stopped = true;
    if (id !== null) caf(id);
    id = null;
  };
};

const nextTick = cb => after(1, cb);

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
