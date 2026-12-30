const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const engine = require("../../web/slab-engine.js");

const web = path.resolve(__dirname, "../../web");

test("one start plan keeps every stem on the same offset and loop", () => {
  const plan = engine.schedulePlan(1.25, 2.5, 12, true);
  assert.equal(plan.when, 1.25);
  assert.equal(plan.offset, 2.5);
  assert.equal(plan.loopEnd, 12);
  const wrapped = engine.schedulePlan(0, 13, 12, true);
  assert.equal(wrapped.offset, 1);
});

test("the shared clock stays aligned through seek and loop", () => {
  const position = engine.positionAt(10, true, 1.5, 12, false, 12.25);
  assert.equal(position, 3.75);
  const looped = engine.positionAt(10, true, 11, 12, true, 12);
  assert.equal(looped, 1);
});

test("automation holds the ends and reads the middle", () => {
  const points = [{t: 1, v: 0.2}, {t: 3, v: 0.8}];
  assert.equal(engine.valueAt(points, 0, 1), 0.2);
  assert.equal(engine.valueAt(points, 2, 1), 0.5);
  assert.equal(engine.valueAt(points, 4, 1), 0.8);
  assert.equal(engine.valueAt([], 1, 0.4), 0.4);
});

test("master readings catch a clip and hold it until reset", () => {
  const quiet = engine.measure(new Float32Array([0.1, -0.2, 0.05]));
  assert.equal(quiet.clipped, false);
  assert.ok(quiet.rms > 0);
  const hot = engine.measure(new Float32Array([0.2, 1.0, -0.4]));
  assert.equal(hot.clipped, true);
  assert.equal(engine.holdClip(false, hot.peak), true);
  assert.equal(engine.holdClip(true, 0.1), true);
});

test("chop grid follows the song tempo", () => {
  assert.equal(engine.beatSeconds(120), 0.5);
  assert.equal(engine.chopSlice(120, 0.5), 0.25);
  assert.equal(engine.chopSlice(60, 0.25), 0.25);
});

test("the master effect selector cannot write a missing stem channel", () => {
  const state = {channels: {vocals: {effect: ""}}, masterChannel: {effect: ""}};
  const master = engine.channelFor(state, "master");
  master.effect = "saturate";
  assert.equal(state.masterChannel.effect, "saturate");
  assert.equal(state.channels.master, undefined);
  const slab = fs.readFileSync(path.join(web, "slab.js"), "utf8");
  assert.match(slab, /channelFor\(state, name\)/);
  assert.match(slab, /new AudioContext\(\{sampleRate: 48000\}\)/);
  assert.match(slab, /source\.start\(plan\.when, plan\.offset\)/);
  assert.match(slab, /\/api\/slab\/songs/);
  assert.match(slab, /htdemucs-6s/);
  assert.doesNotMatch(slab, /state\.channels\[name\]\.effect = event\.target\.value/);
});
