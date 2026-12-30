const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const sampler = require("../../web/slab-sampler.js");
test("sixteen slices cover the selected region without gaps", () => {
  const parts=sampler.slices(2,10);
  assert.equal(parts.length,16);assert.equal(parts[0].start,2);assert.equal(parts[15].end,10);
  for(let i=1;i<parts.length;i++)assert.equal(parts[i-1].end,parts[i].start);
  assert.deepEqual(sampler.slices(1,1),[]);
});
test("24-bit WAV header and signed stereo samples", () => {
  const b=sampler.wav24([Float32Array.of(1,-1),Float32Array.of(0,0.5)],48000);
  const v=new DataView(b);assert.equal(b.byteLength,56);
  assert.equal(v.getUint16(22,true),2);assert.equal(v.getUint32(24,true),48000);
  assert.equal(v.getUint16(34,true),24);assert.equal(v.getUint32(40,true),12);
  assert.equal(v.getUint8(46),127);assert.equal(v.getUint8(52),128);
});
test("sampler is served from both studio entry pages", () => {
  for(const file of ["index.html","slab.html"])assert.match(fs.readFileSync(path.resolve(__dirname,"../../web",file),"utf8"),/slab-sampler\.js/);
});
