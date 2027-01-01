// SLAB arrangement markers and full-length song choices (no models or browser required).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const load = name => import('data:text/javascript;base64,' + Buffer.from(fs.readFileSync(path.resolve(__dirname, '../../web/' + name), 'utf8')).toString('base64'));

test('length choices honor the active generation model', async () => {
  const {durationPresets, modelOptions} = await load('song-options.js');
  assert.deepEqual(durationPresets(modelOptions({model:'flash'}).duration), [30,60,120,180,240,360,600]);
  assert.deepEqual(durationPresets(modelOptions({model:'ace-step-1.0'}).duration), [30,60,120,180,240]);
  assert.deepEqual(durationPresets(null), []);
});
test('named markers use project time and retain existing IDs when renamed', async () => {
  const {markSection, RATE} = await load('project-edit.js');
  const original = {marks:[{id:'keep',time:RATE,name:'First'}]};
  const next = markSection(original, RATE, 'Hook');
  assert.deepEqual(next.marks,[{id:'keep',time:RATE,name:'Hook'}]);
  assert.equal(original.marks[0].name,'First');
  assert.equal(markSection(next,2*RATE,'Verse').marks.length,2);
});
test('song layouts fit the project, keep existing markers and align to the beat grid', async () => {
  const {layoutSongMarks, RATE} = await load('project-edit.js');
  const p = {clips:[{start:0,length:240*RATE}],marks:[{id:'keep',time:120*RATE,name:'Custom'}]};
  const next = layoutSongMarks(p, 68, 64);
  assert.equal(next.marks.find(m=>m.name==='Hook 1').time,Math.round(4*RATE*240/68));
  assert.ok(next.marks.find(m=>m.id==='keep'));
  assert.equal(layoutSongMarks(next,68,64).marks.length,next.marks.length);
  assert.equal(layoutSongMarks({clips:[{start:0,length:45*RATE}]},68,64),null);
  assert.equal(layoutSongMarks(p,0,32),null);
});
