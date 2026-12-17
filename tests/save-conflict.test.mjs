import test from 'node:test';
import assert from 'node:assert/strict';
const key='sengoku-yokai-progress-v070';
const store=new Map();
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
test('a stale quiz or restore cannot remove a newly acquired warrior',async()=>{
 const a=await import('../game-state-v187.mjs?first');
 const b=await import('../game-state-v187.mjs?second');
 const previous=b.exportProgress();
 assert.ok(a.pull(()=>.01).isNew);
 const acquired=store.get(key);
 assert.equal(JSON.parse(acquired).owned.length,3);
 b.startQuiz('easy');
 assert.equal(store.get(key),acquired);
 assert.throws(()=>b.restoreProgress(previous));
 assert.equal(store.get(key),acquired);
 const reloaded=await import('../game-state-v187.mjs?reload');
 reloaded.startQuiz('easy');
 assert.deepEqual(reloaded.snapshot().owned,a.snapshot().owned);
 assert.equal(JSON.parse(store.get(key)).quiz.level,'easy');
});
test('unreadable storage never silently replaces an existing record',async()=>{
 store.set(key,'not JSON');
 const broken=await import('../game-state-v187.mjs?invalid');
 broken.startQuiz('easy');
 assert.equal(store.get(key),'not JSON');
});
