import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pushIfCurrent, syncRelease } from './sync-release.mjs';

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(),'gitsync-test-'));
  t.after(() => rmSync(dir, {recursive:true,force:true}));
  const git = (...args) => execFileSync('git',args,{cwd:dir,encoding:'utf8'}).trim();
  const put = (file, text) => writeFileSync(join(dir,file),text);
  const commit = msg => {
    git('add','-A'); git('commit','-qm',msg); return git('rev-parse','HEAD');
  };
  git('init','-q','-b','main');
  git('config','user.name','Test'); git('config','user.email','test@example.org');
  git('config','core.autocrlf','false');
  for(const name of ['.github','personal']) mkdirSync(join(dir,name));
  put('.github/a','official'); put('personal/a','official'); put('old','old');
  put('pubspec.yaml','version: 1.8.66+1866\n');
  const release = commit('official release');
  put('dev-only','not released'); const initial = commit('upstream development');
  put('.github/a','local'); put('personal/a','local'); const base = commit('fork');
  const sync = (head = base, tag = 'v1.8.66', sha = release) => syncRelease(dir,head,tag,sha,initial);
  return {git, put, commit, release, initial, base, sync, dir};
}

test('bootstrap from later development source, preserve both histories and skip repeats',t=>{
  const {git,base,release,sync} = fixture(t);
  const head = sync();
  assert.equal(git('show','-s','--format=%P',head),`${base} ${release}`);
  assert.equal(git('diff','--name-only',base,head),'dev-only');
  assert.equal(git('diff','--name-only',release,head,'--','.',':(exclude).github',':(exclude)personal'),'');
  assert.equal(sync(head),head);
});

test('later release reflects renames, adds, removals, file mode and submodule pin',t=>{
  const {git,put,commit,release,initial,sync} = fixture(t);
  const head = sync();
  git('checkout','-q','--detach',head); put('personal/a','new local patch');
  const edited = commit('local patch edit');
  git('checkout','-q','--detach',initial);
  git('mv','old','renamed'); git('rm','-q','dev-only');
  put('.github/a','new workflow'); put('personal/a','upstream'); put('added','x');
  put('pubspec.yaml','version: 1.8.67+1867\n');
  git('add','-A'); git('update-index','--chmod=+x','added');
  git('update-index','--add','--cacheinfo',`160000,${release},submodule`);
  git('commit','-qm','next official'); const next = git('rev-parse','HEAD');
  const result = sync(edited,'v1.8.67',next);
  assert.equal(git('diff','--name-only',next,result,'--','.',':(exclude).github',':(exclude)personal'),'');
  assert.equal(git('diff','--name-only',edited,result,'--','.github','personal'),'');
  assert.equal(sync(result,'v1.8.67',next),result);
  assert.throws(()=>sync(result),/rollback/);
});

test('refuse hand edits before or after sync, moved tags and incorrect versions',t=>{
  const {git,put,commit,base,initial,sync} = fixture(t);
  const head = sync();
  put('old','hand edit'); assert.throws(()=>sync(commit('local edit')),/Local changes/);
  git('checkout','-q','--detach',head); put('manual','local');
  assert.throws(()=>sync(commit('manual edit')),/Local changes/);
  assert.throws(()=>sync(head,'v1.8.66',initial),/moved release tag/);
  assert.throws(()=>sync(base,'v1.8.67'),/Flutter version/);
  assert.throws(()=>sync(base,'v1.8.66-rc'),/Invalid/);
});

test('do not push over a concurrent change to main',t=>{
  const {git,dir,base,initial,sync} = fixture(t);
  git('remote','add','origin',dir);
  assert.throws(()=>pushIfCurrent(dir,initial,sync()),/main changed/);
  assert.equal(git('rev-parse','main'),base);
});
