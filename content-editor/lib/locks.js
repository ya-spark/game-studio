'use strict';

// Async mutex: run(fn) runs fn when every earlier call has finished.
class Mutex {
  constructor() { this.tail = Promise.resolve(); }
  run(fn) {
    const result = this.tail.then(fn);
    this.tail = result.then(() => {}, () => {});
    return result;
  }
}

// Async read-write lock. Readers share; a writer waits for readers and holds everyone else off.
class RWLock {
  constructor() { this.readers = 0; this.writing = false; this.queue = []; }
  _pump() {
    while (this.queue.length) {
      const w = this.queue[0];
      if (w.write) {
        if (this.readers > 0 || this.writing) return;
        this.queue.shift(); this.writing = true; w.go();
        return;
      }
      if (this.writing) return;
      this.queue.shift(); this.readers++; w.go();
    }
  }
  _acquire(write) {
    return new Promise((go) => { this.queue.push({ write, go }); this._pump(); });
  }
  async withRead(fn) {
    await this._acquire(false);
    try { return await fn(); } finally { this.readers--; this._pump(); }
  }
  async withWrite(fn) {
    await this._acquire(true);
    try { return await fn(); } finally { this.writing = false; this._pump(); }
  }
}

// Counting semaphore.
class Semaphore {
  constructor(n) { this.n = n; this.waiting = []; }
  async run(fn) {
    if (this.n > 0) this.n--; else await new Promise((r) => this.waiting.push(r));
    try { return await fn(); } finally {
      const next = this.waiting.shift();
      if (next) next(); else this.n++;
    }
  }
}

module.exports = { Mutex, RWLock, Semaphore };
