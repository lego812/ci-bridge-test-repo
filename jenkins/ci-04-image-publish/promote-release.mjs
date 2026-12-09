import { spawnSync } from 'node:child_process';
import { lstatSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [sourceUrl, imageRepository, imageTag] = process.argv.slice(2);
const valuesPath = 'app/values.yaml';

function runGit(directory, args) {
  const result = spawnSync('git', ['-c', 'credential.helper=', ...args], {
    cwd: directory,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Git failed with ${result.signal ?? `exit code ${result.status}`}.`);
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

function updateRelease(directory) {
  runGit(directory, ['clone', '--single-branch', '--branch', 'release', '--depth', '1', '--', sourceUrl, '.']);
  const values = join(directory, valuesPath);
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
  if (tag.value === imageTag) {
    if (repository.value !== imageRepository) {
      throw new Error('Release already has this tag but image.repository points to a different image.');
    }
    console.log(`Release already references ${imageRepository}:${imageTag}.`);
    return;
  }

  if (repository.value !== imageRepository) lines[start + repository.index] = repository.format(imageRepository);
  lines[start + tag.index] = tag.format(imageTag);
  writeFileSync(values, lines.join(newline), 'utf8');

  runGit(directory, ['add', '--', valuesPath]);
  runGit(directory, ['-c', 'user.name=Jenkins', '-c', 'user.email=jenkins@users.noreply.github.com',
    'commit', '-m', `Deploy ITSM image ${imageTag}`]);
  runGit(directory, ['push', 'origin', 'HEAD:refs/heads/release']);
}

if (!sourceUrl || !/^ghcr\.io\/[\w./-]+$/.test(imageRepository ?? '') || !/^[a-f0-9]{40}$/.test(imageTag ?? '')) {
  throw new Error('Expected a Git repository, a GHCR image repository, and a 40-character commit SHA.');
}

const directory = mkdtempSync(join(tmpdir(), 'itsm-gitops-release-'));
try {
  updateRelease(directory);
} finally {
  rmSync(directory, { recursive: true, force: true });
}
