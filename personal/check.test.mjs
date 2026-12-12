import test from 'node:test';
import assert from 'node:assert/strict';
import {due,select} from './check.mjs';
const latest = {tag_name:'v1.8.66',published_at:'2026-11-18T02:21:21Z',draft:false,prerelease:false};
const built = {tag_name:'personal-v1.8.66-r1',draft:false,prerelease:false};
test('only published stable releases',()=>{
  for(const change of [{draft:true},{prerelease:true},{published_at:null},{tag_name:'v1.8.67-rc.1'},{tag_name:'main'},{tag_name:'v1.8.67\nsha=bad'}])
    assert.throws(()=>select({...latest,...change}));
});
test('first build, skip existing, stop on draft, skip rollback',()=>{
  assert.deepEqual(select(latest),{tag:'v1.8.66',personal:built.tag_name,build:true,sync:true});
  assert.deepEqual(select(latest,[built]),{tag:'v1.8.66',personal:built.tag_name,build:false,sync:true});
  assert.equal(select(latest,[built,{...built,tag_name:'personal-v1.8.67-r1'}]).sync,false);
  assert.throws(()=>select(latest,[{...built,draft:true}]));
  assert.equal(select(latest,[{...built,tag_name:'personal-v1.8.100-r1'}]).build,false);
  assert.equal(select({...latest,tag_name:'v1.8.65'}).build,false);
  assert.equal(select({...latest,tag_name:'v1.9.0'},[built]).build,true);
});
test('72-hour cadence crosses months; manual checks run immediately',()=>{
  const start = Date.UTC(2026,9,31);
  for(let i=0;i<10;i++)assert.equal(due('schedule',start+i*86400000),i%3===0);
  assert.ok(due('workflow_dispatch',start+86400000));
});
