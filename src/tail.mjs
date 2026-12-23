import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { TextDecoder } from 'node:util';

const CHUNK_SIZE = 64 * 1024;
const ANCHOR_SIZE = 32;
const NEWLINE = 0x0a;
const CARRIAGE_RETURN = 0x0d;
const decoder = new TextDecoder('utf-8', { fatal: true });
const READ_BUFFER = Buffer.allocUnsafe(CHUNK_SIZE);

export class Tail {
  #filename;
  #offset = 0;
  #pending = [];
  #anchor = Buffer.alloc(0);

  constructor(filename) {
    this.#filename = filename;
  }

  read() {
    const fd = openSync(this.#filename, 'r');
    try {
      this.reset = false;
      const { size } = fstatSync(fd);
      if (size < this.#offset || !this.#matchesAnchor(fd)) {
        this.#reset(); this.reset = true;
      }
      if (size === this.#offset) return [];

      const results = [];
      while (true) {
        const bytesRead = readSync(fd, READ_BUFFER, 0, READ_BUFFER.length, this.#offset);
        if (bytesRead === 0) break;
        this.#offset += bytesRead;
        this.#consume(READ_BUFFER.subarray(0, bytesRead), results);
      }
      this.#saveAnchor(fd);
      return results;
    } finally {
      closeSync(fd);
    }
  }

  #reset() {
    this.#offset = 0;
    this.#pending = [];
    this.#anchor = Buffer.alloc(0);
  }

  #matchesAnchor(fd) {
    if (this.#anchor.length === 0) return true;
    const buffer = Buffer.allocUnsafe(this.#anchor.length);
    const bytesRead = readSync(
      fd,
      buffer,
      0,
      buffer.length,
      this.#offset - buffer.length,
    );
    return bytesRead === buffer.length && buffer.equals(this.#anchor);
  }

  #saveAnchor(fd) {
    const length = Math.min(this.#offset, ANCHOR_SIZE);
    if (length === 0) {
      this.#anchor = Buffer.alloc(0);
      return;
    }
    const anchor = Buffer.allocUnsafe(length);
    const bytesRead = readSync(fd, anchor, 0, length, this.#offset - length);
    this.#anchor = bytesRead === length ? anchor : Buffer.alloc(0);
  }

  #consume(chunk, results) {
    let start = 0;

    if (this.#pending.length > 0) {
      const newline = chunk.indexOf(NEWLINE);
      if (newline === -1) {
        this.#pending.push(Buffer.from(chunk));
        return;
      }
      this.#pending.push(Buffer.from(chunk.subarray(0, newline)));
      this.#emit(Buffer.concat(this.#pending), results);
      this.#pending = [];
      start = newline + 1;
    }

    while (start < chunk.length) {
      const newline = chunk.indexOf(NEWLINE, start);
      if (newline === -1) {
        this.#pending.push(Buffer.from(chunk.subarray(start)));
        break;
      }
      this.#emit(chunk.subarray(start, newline), results);
      start = newline + 1;
    }
  }

  #emit(line, results) {
    if (line.length > 0 && line[line.length - 1] === CARRIAGE_RETURN) {
      line = line.subarray(0, line.length - 1);
    }
    if (line.length === 0) return;

    try {
      const text = decoder.decode(line);
      if (text.trim() === '') return;
      results.push(JSON.parse(text));
    } catch {}
  }
}
