import { spawnSync } from 'node:child_process';
import { cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [sourceUrl, imageRepository, imageTag, sourceDirectory = process.cwd()] = process.argv.slice(2);
const valuesPath = 'app/values.yaml';
const gitEnv = { ...process.env, GIT_TERMINAL_PROMPT: '0' };
// Keep Git's destructive commands scoped to the temporary checkout.
for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_COMMON_DIR', 'GIT_INDEX_FILE',
  'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES']) {
  delete gitEnv[key];
}

function runGit(directory, args, { capture = false, acceptedCodes = [0] } = {}) {
  const result = spawnSync('git', ['-c', 'credential.helper=', ...args], {
    cwd: directory,
    env: gitEnv,
    encoding: 'utf8',
    stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit'],
  });
  if (result.error) throw result.error;
  if (!acceptedCodes.includes(result.status)) {
    throw new Error(`Git failed with ${result.signal ?? `exit code ${result.status}`}.`);
  }
  return result;
}

function findImageField(lines, indent, key) {
  const matches = lines.map((line, index) => ({ line, index }))
    .filter(({ line }) => line.startsWith(`${indent}${key}:`));
  if (matches.length !== 1) throw new Error(`Expected one image.${key} in ${valuesPath}.`);

  // The chart uses block mappings and simple scalars. Preserve comments and surrounding YAML.
  const { line, index } = matches[0];
  const scalar = line.slice(indent.length + key.length + 1)
    .match(/^[ \t]*(?:"([^"\\]*)"|'([^']*)'|([\w./:@-]*))([ \t]*(?:#.*)?)$/);
  if (!scalar) throw new Error(`Unsupported format for image.${key} in ${valuesPath}.`);
  const [, doubleQuoted, singleQuoted, plain, suffix] = scalar;
  return {
    index,
    value: doubleQuoted ?? singleQuoted ?? plain,
    format(value) {
      const comment = suffix.startsWith('#') ? ` ${suffix}` : suffix;
      return `${indent}${key}: ${JSON.stringify(value)}${comment}`;
    },
  };
}

function updateImage(values) {
  if (!lstatSync(values).isFile()) throw new Error(`${valuesPath} must be a regular file.`);

  const original = readFileSync(values, 'utf8');
  const newline = original.includes('\r\n') ? '\r\n' : '\n';
  const lines = original.split(newline);
  const headers = lines.map((line, index) => ({ line, index })).filter(({ line }) => line.startsWith('image:'));
  if (headers.length !== 1 || !/^image:[ \t]*(?:#.*)?$/.test(headers[0].line)) {
    throw new Error(`Expected one top-level image block in ${valuesPath}.`);
  }

  const start = headers[0].index + 1;
  const end = lines.findIndex((line, index) => index >= start && /^[^\s#]/.test(line));
  const imageLines = lines.slice(start, end === -1 ? undefined : end);
  const indent = imageLines.find((line) => /^ +[^\s#]/.test(line))?.match(/^ +/)[0];
  if (!indent) throw new Error(`Expected image fields in ${valuesPath}.`);
  const repository = findImageField(imageLines, indent, 'repository');
  const tag = findImageField(imageLines, indent, 'tag');
  if (repository.value !== imageRepository) lines[start + repository.index] = repository.format(imageRepository);
  if (tag.value !== imageTag) lines[start + tag.index] = tag.format(imageTag);
  const updated = lines.join(newline);
  if (updated !== original) writeFileSync(values, updated, 'utf8');
}

function updateRelease(directory, chartBackup) {
  runGit(directory, ['init', '--quiet', '--initial-branch=main']);
  runGit(directory, ['remote', 'add', 'origin', sourceUrl]);

  // ls-remote returns 2 for an absent ref. Network and authentication failures are fatal.
  const release = runGit(directory, ['ls-remote', '--exit-code', 'origin', 'refs/heads/release'],
    { capture: true, acceptedCodes: [0, 2] });
  if (release.status === 0) {
    runGit(directory, ['fetch', '--no-tags', '--depth=1', 'origin', 'refs/heads/release:refs/remotes/origin/release']);
    runGit(directory, ['checkout', '-B', 'release', 'origin/release']);
  } else {
    runGit(directory, ['checkout', '--orphan', 'release']);
  }

  runGit(directory, ['rm', '-rf', '--ignore-unmatch', '--', '.']);
  runGit(directory, ['clean', '-ffdx']);
  cpSync(chartBackup, join(directory, 'app'), { recursive: true, verbatimSymlinks: true });
  updateImage(join(directory, valuesPath));

  runGit(directory, ['add', '-A', '--force']);
  const { stdout: tree } = runGit(directory, ['write-tree'], { capture: true });
  const { stdout: root } = runGit(directory, ['ls-tree', '-z', '--format=%(objecttype):%(path)', tree.trim()],
    { capture: true });
  if (root !== 'tree:app\0') throw new Error('The release commit must contain only app/ at the root.');

  const changes = runGit(directory, ['diff', '--cached', '--quiet'], { acceptedCodes: [0, 1] });
  if (changes.status === 0) {
    console.log(`Release already contains the same chart for ${imageRepository}:${imageTag}.`);
    return;
  }

  runGit(directory, ['-c', 'user.name=Jenkins', '-c', 'user.email=jenkins@users.noreply.github.com',
    'commit', '-m', `chore(release): deploy image ${imageTag}`]);
  const { stdout: committed } = runGit(directory, ['rev-parse', 'HEAD', 'HEAD^{tree}'], { capture: true });
  const [commit, committedTree] = committed.trim().split(/\r?\n/);
  if (committedTree !== tree.trim()) throw new Error('The release commit differs from the verified app/ tree.');

  runGit(directory, ['push', 'origin', `${commit}:refs/heads/release`]);
}

if (!sourceUrl || !/^ghcr\.io\/[\w./-]+$/.test(imageRepository ?? '') || !/^[a-f0-9]{40}$/.test(imageTag ?? '')) {
  throw new Error('Expected a Git repository, a GHCR image repository, and a 40-character commit SHA.');
}

const sourceChart = resolve(sourceDirectory, 'app');
if (!lstatSync(sourceChart).isDirectory()) throw new Error('The source checkout must contain an app/ directory.');
const temporary = mkdtempSync(join(tmpdir(), 'itsm-gitops-release-'));
try {
  const chartBackup = join(temporary, 'app-chart');
  cpSync(sourceChart, chartBackup, { recursive: true, verbatimSymlinks: true });
  const checkout = join(temporary, 'checkout');
  mkdirSync(checkout);
  updateRelease(checkout, chartBackup);
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
