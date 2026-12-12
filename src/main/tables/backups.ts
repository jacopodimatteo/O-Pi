import { createHash, randomUUID } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { FileInUseError, isLocked } from './workbook';

const KEEP = 50;

interface Change {
  backup: string;
  /** Fingerprint of the workbook after the change. Undo is refused when someone else changed it since. */
  after: string;
}

/** Keeps a copy of a workbook from before every change, so that each change can be taken back. */
export class Backups {
  constructor(private folder: string) {}

  private folderFor(path: string): string {
    const key = process.platform === 'win32' ? resolve(path).toLowerCase() : resolve(path);
    return join(
      this.folder,
      `${basename(path)}-${createHash('sha256').update(key).digest('hex').slice(0, 12)}`,
    );
  }

  private async changes(path: string): Promise<Change[]> {
    const text = await readFile(join(this.folderFor(path), 'changes.json'), 'utf8').catch(() => '[]');
    return JSON.parse(text) as Change[];
  }

  private async saveChanges(path: string, changes: Change[]): Promise<void> {
    await writeFile(join(this.folderFor(path), 'changes.json'), JSON.stringify(changes));
  }

  /** Copies the workbook, runs the change, and records it when it worked. */
  async around<T>(path: string, change: () => Promise<T>): Promise<T> {
    const folder = this.folderFor(path);
    await mkdir(folder, { recursive: true });
    const backup = `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 4)}.xlsx`;
    const existed = await copyFile(path, join(folder, backup)).then(
      () => true,
      (error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return false;
        throw error;
      },
    );
    let result: T;
    try {
      result = await change();
    } catch (error) {
      await rm(join(folder, backup), { force: true });
      throw error;
    }
    if (existed) {
      const changes = [...(await this.changes(path)), { backup, after: await fingerprint(path) }].slice(
        -KEEP,
      );
      await this.saveChanges(path, changes);
      await this.prune(folder);
    }
    return result;
  }

  async canUndo(path: string): Promise<boolean> {
    const last = (await this.changes(path)).at(-1);
    return last !== undefined && last.after === (await fingerprint(path));
  }

  /** Puts back the version from before the last change. The replaced version stays in the backup folder. */
  async undo(path: string): Promise<void> {
    const changes = await this.changes(path);
    const last = changes.pop();
    if (!last) throw new Error('There is no change to take back.');
    if (last.after !== (await fingerprint(path))) {
      throw new Error(
        'The workbook was changed outside O-Pi since then, so the change cannot be taken back here.',
      );
    }
    const folder = this.folderFor(path);
    await copyFile(path, join(folder, `undone-${last.backup}`));
    const temporary = join(dirname(path), `.o-pi-${randomUUID()}.tmp`);
    try {
      await copyFile(join(folder, last.backup), temporary);
      await rename(temporary, path);
    } catch (error) {
      await rm(temporary, { force: true });
      throw isLocked(error) ? new FileInUseError(path, error) : error;
    }
    await this.saveChanges(path, changes);
  }

  private async prune(folder: string): Promise<void> {
    const files = (await readdir(folder)).filter((name) => name.endsWith('.xlsx'));
    const age = (name: string) => name.replace('undone-', '');
    files.sort((a, b) => age(a).localeCompare(age(b)));
    for (const name of files.slice(0, -2 * KEEP)) await rm(join(folder, name), { force: true });
  }
}

async function fingerprint(path: string): Promise<string> {
  return createHash('sha256')
    .update(await readFile(path))
    .digest('hex');
}
