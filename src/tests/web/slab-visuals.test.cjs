const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const {plan,cost,ratioOf} = require("../../web/slab-visuals.js");
test("storyboard cuts align to a four-beat bar grid",()=>{
  const scenes=plan(72,2,4,"night drive");
  assert.equal(scenes.length,4);
  assert.equal(scenes[0].length,480/72);
  assert.equal(scenes[1].start,480/72);
  assert.equal(scenes[3].duration,10);
  assert.equal(cost(scenes),4.8);
  assert.match(scenes[0].prompt,/night drive/);
});
test("generation length covers each cut; invalid inputs do not silently truncate",()=>{
  assert.equal(plan(120,2,1,"")[0].duration,5);
  assert.throws(()=>plan(30,4,1,""));
  assert.throws(()=>plan(0,1,1,""));
  assert.throws(()=>plan(120,1,25,""));
  assert.equal(ratioOf("9:16"),"720:1280");
});
test("both page entrypoints and native asset table include Visuals",()=>{
  const src=path.resolve(__dirname,"../..");
  for(const f of ["index.html","slab.html"])assert.match(fs.readFileSync(path.join(src,"web",f),"utf8"),/src="\/slab-visuals.js"/);
  const rs=fs.readFileSync(path.join(src,"crates/acemusic/src/daemon/web_files.rs"),"utf8");
  assert.equal(rs.split('"/slab-visuals.js"').length-1,2);
  const declared=Number(rs.match(/STATIC_PATHS: \[&str; (\d+)\]/)[1]);
  const count=rs.slice(rs.indexOf("const STATIC_PATHS"),rs.indexOf("];")).match(/"\/[^"]*"/g).length;
  assert.equal(count,declared);
});
