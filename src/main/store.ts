import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/** A small JSON file. A damaged or missing file counts as empty, so O-Pi always starts. */
export class JsonFile<T extends object> {
  readonly value: T;

  constructor(
    private path: string,
    defaults: T,
  ) {
    this.value = { ...defaults, ...this.read() };
  }

  private read(): Partial<T> {
    try {
      return JSON.parse(readFileSync(this.path, 'utf8')) as Partial<T>;
    } catch {
      return {};
    }
  }

  save(): void {
    mkdirSync(dirname(this.path), { recursive: true });
    const temporary = `${this.path}.tmp`;
    writeFileSync(temporary, JSON.stringify(this.value, null, 2), { mode: 0o600 });
    renameSync(temporary, this.path);
  }
}
