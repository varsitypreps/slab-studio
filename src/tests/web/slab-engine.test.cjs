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

test("playback uses one clock, preserves changed lengths, and clears the rendered master", async () => {
  const vm = require("node:vm");
  const started = [], connections = [];
  const el = {"slab-seek": {}, "slab-loop": {checked: false}, "slab-play": {}};
  const window = {SlabEngine: engine, addEventListener() {}};
  const document = {addEventListener() {}, getElementById: id => el[id] || null, querySelector: () => null};
  const app = vm.createContext({window, document, localStorage: {getItem() {return null;}}, requestAnimationFrame: () => 1, Float32Array});
  vm.runInContext(fs.readFileSync(path.join(web, "slab.js"), "utf8"), app);
  const state = window.SlabDesk.state;
  const param = {setTargetAtTime() {}};
  const ctx = {currentTime: 10, sampleRate: 48000, createBufferSource() {return {connect(dest) {connections.push(dest);}, start(when, offset) {started.push([when, offset]);}, stop() {}};}};
  const stems = window.SlabDesk.STEMS;
  state.nodes = {ctx, buffers: {}, sources: {}, gains: {}, pans: {}, analysers: {}, masterGain: {gain: param}, masterAnalyser: {fftSize: 4, getFloatTimeDomainData() {}}, loop: false};
  for (const name of stems) {
    state.nodes.buffers[name] = {duration: name === "guitar" ? 15 : 8};
    state.nodes.gains[name] = {gain: param};
    state.nodes.pans[name] = {pan: param};
  }
  vm.runInContext("startSources(4)", app);
  assert.equal(state.nodes.duration, 15);
  assert.equal(el["slab-seek"].max, "15");
  assert.equal(started.length, 6);
  for (const [when, offset] of started) { assert.equal(when, 10.04); assert.equal(offset, 4); }
  state.masterChannel.effect = "bass";
  state.nodes.mixBuffer = {duration: 20};
  vm.runInContext("startSources(4)", app);
  assert.equal(state.nodes.duration, 20);
  assert.equal(connections.at(-1), state.nodes.masterAnalyser);
  state.masterChannel.effect = "";
  await vm.runInContext("renderMasterPreview()", app);
  assert.equal(state.nodes.mixBuffer, null);
  assert.equal(state.nodes.duration, 15);
  assert.equal(started.length, 13);
});
