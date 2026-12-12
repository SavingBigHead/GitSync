import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
export const upstream = 'ViscousPot/GitSync';
const base = 'v1.8.66';
const revision = 1;
const stable = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
export function due(event, time = Date.now()) {
  return event !== 'schedule' || (Math.floor(time / 86400000) - Date.UTC(2026,9,25) / 86400000) % 3 === 0;
}
export function compare(a,b) {
  const parts = t => { if(!stable.test(t)) throw Error('Invalid stable tag'); return t.slice(1).split('.').map(BigInt); };
  const x = parts(a), y = parts(b);
  for(let i = 0; i < 3; i++) if(x[i] !== y[i]) return x[i] > y[i] ? 1 : -1;
  return 0;
}
export function select(latest, published = []) {
  const tag = latest.tag_name;
  if (latest.draft !== false || latest.prerelease !== false || !latest.published_at || !stable.test(tag))
    throw Error('Not a published stable vX.Y.Z release');
  const personal = `personal-${tag}-r${revision}`;
  if (compare(tag, base) < 0) return {tag,personal,build:false,sync:false};
  let build = true;
  for (const entry of published) {
    const match = /^personal-(v\d+\.\d+\.\d+)-r(\d+)$/.exec(entry.tag_name);
    if (!match) continue;
    if (entry.draft || entry.prerelease) {
      if (personal === entry.tag_name) throw Error('Existing draft or prerelease: inspect before retrying');
      continue;
    }
    const cmp = compare(match[1], tag);
    if (cmp > 0) return {tag,personal,build:false,sync:false};
    if (cmp === 0 && +match[2] >= revision) build = false;
  }
  return {tag,personal,build,sync:true};
}
async function api(path) {
  const res = await fetch('https://api.github.com/repos/' + path, {
    headers: {Accept:'application/vnd.github+json', Authorization:`Bearer ${process.env.GH_TOKEN}`},
    signal:AbortSignal.timeout(30000)
  });
  if (!res.ok) throw Error(`GitHub ${res.status}: ${path}`);
  return res.json();
}
async function run() {
  const { GITHUB_EVENT_NAME:event, GITHUB_REPOSITORY:repo, GITHUB_OUTPUT:out } = process.env;
  if (!due(event)) {console.log('Not scheduled for today'); return;}
  const latest = await api(`${upstream}/releases/latest`);
  const releases = [];
  for (let page=1; ; page++) {
    const items = await api(`${repo}/releases?per_page=100&page=${page}`);
    releases.push(...items);
    if (items.length < 100) break;
  }
  const result = select(latest,releases);
  // An existing personal Release suppresses the APK, not the main-branch sync.
  if (result.sync) {
    const ref = await api(`${upstream}/git/ref/tags/${result.tag}`);
    let obj = ref.object;
    for (let i=0; i<5 && obj.type==='tag'; i++) obj = (await api(`${upstream}/git/tags/${obj.sha}`)).object;
    if (obj.type !== 'commit' || !/^[a-f0-9]{40}$/.test(obj.sha)) throw Error('No pinned commit');
    result.sha = obj.sha;
  }
  console.log(result);
  for(const [k,v] of Object.entries(result)) appendFileSync(out,`${k}=${v}\n`);
}
if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await run();
