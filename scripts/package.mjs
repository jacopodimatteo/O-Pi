// Builds the installer: node scripts/package.mjs win32 x64
// The Windows installer can be built on a Mac. Everything from outside npm is pinned by its checksum.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Arch, build, Platform } from 'electron-builder';
import { unzipSync } from 'fflate';

const [platform, arch] = process.argv.slice(2);
const isWindows = platform === 'win32';
if (!['win32 x64', 'darwin arm64', 'darwin x64'].includes(`${platform} ${arch}`)) {
  throw new Error('Usage: node scripts/package.mjs <win32 x64 | darwin arm64 | darwin x64>');
}

const project = JSON.parse(readFileSync('package.json', 'utf8'));
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages;
const stage = join('build', 'stage', `${platform}-${arch}`);
const executable = isWindows ? '.exe' : '';

const UV_VERSION = '0.11.11';
const UV_CHECKSUMS = {
  'uv.exe': 'b1645e948603c12dd741987d0c072471195e18dd299b42334477ceac694f0af8',
  'uvx.exe': '0305c488dc29c16df1483c02a902d21a6798b0744f8e9eb34271d6b3e4bf6e2a',
};
// goose.exe needs Microsoft's C++ runtime, which a fresh Windows does not have.
const CPP_RUNTIME = {
  url: 'https://download.visualstudio.microsoft.com/download/pr/45d3b8dd-bced-4b37-9974-142f748d710c/4aaf54db0bfc9435f7c3660e1a00237a4b556042bfeea64bde44c2e0194e6ee5/Microsoft.VC.14.44.17.14.CRT.Redist.X64.base.vsix',
  sha256: '4aaf54db0bfc9435f7c3660e1a00237a4b556042bfeea64bde44c2e0194e6ee5',
  files: ['msvcp140.dll', 'vcruntime140.dll', 'vcruntime140_1.dll'],
};

rmSync(stage, { recursive: true, force: true });
for (const folder of ['engine', 'tools', 'node_modules']) mkdirSync(join(stage, folder), { recursive: true });

const engine = `@aaif/goose-binary-${platform}-${arch}`;
const goose = fromNpm(engine, project.optionalDependencies[engine]);
write(join('engine', `goose${executable}`), readFileSync(join(goose, 'bin', `goose${executable}`)));

const calculation = `@ironcalc/nodejs-${platform}-${arch}${isWindows ? '-msvc' : ''}`;
fromNpm(calculation, lock['node_modules/@ironcalc/nodejs'].version, join(stage, 'node_modules', calculation));

if (isWindows) {
  const runtime = unzipSync(await download(CPP_RUNTIME.url, CPP_RUNTIME.sha256));
  for (const name of CPP_RUNTIME.files) {
    const entry = Object.keys(runtime).find((path) => path.toLowerCase().endsWith(`.crt/${name}`));
    if (!entry) throw new Error(`${name} is not in the C++ runtime package.`);
    write(join('engine', name), runtime[entry]);
  }
  const uv = unzipSync(
    await download(
      `https://github.com/astral-sh/uv/releases/download/${UV_VERSION}/uv-x86_64-pc-windows-msvc.zip`,
    ),
  );
  for (const [name, checksum] of Object.entries(UV_CHECKSUMS)) {
    verify(name, uv[name], checksum);
    write(join('tools', name), uv[name]);
  }
}

await build({
  targets: isWindows
    ? Platform.WINDOWS.createTarget('nsis', Arch[arch])
    : Platform.MAC.createTarget('dir', Arch[arch]),
  publish: 'never',
  config: {
    appId: 'de.o-pi.app',
    productName: 'O-Pi',
    electronLanguages: ['de', 'en-US'],
    directories: { output: 'dist', buildResources: 'build' },
    files: [
      'out/**',
      '!node_modules/@aaif/**',
      '!node_modules/@ironcalc/nodejs-*/**', // Those of this computer. The right one comes from the stage.
      { from: join(stage, 'node_modules'), to: 'node_modules' },
    ],
    asarUnpack: ['**/*.node'],
    extraResources: [
      { from: join(stage, 'engine'), to: 'engine' },
      { from: join(stage, 'tools'), to: 'tools' },
      { from: 'licenses', to: 'licenses' },
      { from: 'NOTICE', to: 'licenses/NOTICE.txt' },
    ],
    npmRebuild: false,
    win: { icon: 'build/icon.png' },
    nsis: {
      oneClick: true,
      perMachine: false,
      artifactName: 'O-Pi-Setup-${version}.${ext}',
      shortcutName: 'O-Pi',
      // His chats, settings and backups stay when the app is removed or installed again.
      deleteAppDataOnUninstall: false,
    },
    mac: {
      icon: 'build/icon.png',
      identity: null,
      extendInfo: { NSMicrophoneUsageDescription: 'O-Pi schreibt auf, was Sie diktieren.' },
    },
  },
});

/** Gets a package as npm publishes it. npm compares the checksum itself. */
function fromNpm(name, version, target = join(stage, 'npm', name)) {
  mkdirSync(target, { recursive: true });
  const output = execFileSync('npm', ['pack', `${name}@${version}`, '--json', '--pack-destination', stage], {
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  const archive = join(stage, JSON.parse(output)[0].filename);
  execFileSync('tar', ['-xzf', archive, '-C', target, '--strip-components', '1']);
  rmSync(archive);
  return target;
}

async function download(url, checksum) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (checksum) verify(url, bytes, checksum);
  return bytes;
}

function verify(name, bytes, checksum) {
  if (
    createHash('sha256')
      .update(bytes ?? '')
      .digest('hex') !== checksum
  ) {
    throw new Error(`${name} does not have the expected checksum.`);
  }
}

function write(path, bytes) {
  writeFileSync(join(stage, path), bytes, { mode: 0o755 });
}
