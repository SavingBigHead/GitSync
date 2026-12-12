import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { compare, upstream } from './check.mjs';

// The fork was created from official main AFTER v1.8.66, not from a release.
// Only allow that exact original source tree on the first transition.
const initialFork = '0cd3c812e24b8417225d1e77d00ffed17a7601d0';
const prefix = 'Sync official GitSync release ';
const preserved = new Set(['.github', 'personal']);
const git = (cwd, ...args) => execFileSync('git', args, {cwd, encoding:'utf8'}).trimEnd();

// Assemble a root tree from existing Git objects. Never stage the working tree or
// execute upstream code with write access. Keep gitlinks, permissions and deletes.
export function sourceTree(cwd, base, official) {
  function entries(ref, keep) {
    return git(cwd, 'ls-tree', '-z', ref).split('\0').filter(entry =>
      entry && preserved.has(entry.slice(entry.indexOf('\t') + 1)) === keep);
  }
  const local = entries(base, true);
  if (local.length !== preserved.size || local.some(e => !e.startsWith('040000 tree '))) {
    throw Error('Expected both .github/ and personal/ in the fork');
  }
  const input = [...local, ...entries(official, false)].join('\0') + '\0';
  return execFileSync('git', ['mktree','--missing','-z'], {cwd, input, encoding:'utf8'}).trim();
}

export function syncRelease(cwd, base, tag, sha, initial = initialFork) {
  if (!/^[a-f0-9]{40}$/.test(sha) || compare(tag, 'v1.8.66') < 0) throw Error('Invalid release');
  const version = git(cwd,'show',`${sha}:pubspec.yaml`).match(/^version:\s+([\d.]+)\+/m)?.[1];
  if ('v' + version !== tag) throw Error('Tag and Flutter version differ');
  // merge-base alone is ambiguous: old development commits can already contain
  // an official release as an ancestor. Track our own last merge's second parent.
  const marker = git(cwd,'log','-1','--first-parent','--merges','--format=%H',
    '--grep=^' + prefix, base);
  const previous = marker ? git(cwd,'rev-parse',marker + '^2') : initial;
  const current = git(cwd,'rev-parse',base + '^{tree}');
  if (sourceTree(cwd,base,previous) !== current) {
    throw Error('Local changes outside .github/ and personal/; refusing to overwrite. Review main before retrying.');
  }
  if (marker) {
    const previousTag = git(cwd,'show','-s','--format=%s',marker).slice(prefix.length);
    if (compare(tag, previousTag) < 0 || (tag === previousTag && sha !== previous)) {
      throw Error('Refusing rollback or a moved release tag');
    }
    if (sha !== previous) git(cwd,'merge-base','--is-ancestor',previous,sha);
  }
  const tree = sourceTree(cwd,base,sha);
  if (tree === current) return base;
  return git(cwd,'commit-tree',tree,'-p',base,'-p',sha,'-m',prefix + tag);
}

export function pushIfCurrent(cwd, base, next) {
  if (git(cwd,'ls-remote','origin','refs/heads/main').split('\t')[0] !== base) {
    throw Error('main changed during sync; rerun on current main');
  }
  if (next !== base) git(cwd,'push','origin',`${next}:refs/heads/main`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cwd = process.cwd();
  const {GITHUB_REF, GITHUB_SHA:base, UPSTREAM_TAG:tag, UPSTREAM_SHA:sha, GITHUB_OUTPUT} = process.env;
  if (GITHUB_REF !== 'refs/heads/main' || git(cwd,'rev-parse','HEAD') !== base) throw Error('Expected triggering main commit');
  compare(tag, 'v1.8.66'); // Validate before passing a tag to Git.
  git(cwd,'fetch','--no-tags','--no-recurse-submodules',`https://github.com/${upstream}.git`, `refs/tags/${tag}`);
  if (git(cwd,'rev-parse','FETCH_HEAD^{commit}') !== sha) throw Error('Tag changed after version check');
  const next = syncRelease(cwd,base,tag,sha);
  pushIfCurrent(cwd,base,next);
  const report = `${tag} (${sha}): ${next === base ? 'already in sync' : 'synced main to ' + next}`;
  console.log(report);
  appendFileSync(GITHUB_OUTPUT, `main_sha=${next}\n`);
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
}
