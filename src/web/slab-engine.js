/* Shared mixer clock, automation curves, and master-bus readings. */
(function (root) {
  const CLIP_AT = 0.999;

  function channelFor(state, name) {
    if (name === "master") return state.masterChannel;
    return state.channels ? state.channels[name] : undefined;
  }

  function valueAt(points, seconds, fallback) {
    if (!points || !points.length) return fallback;
    const cleaned = points
      .map((point) => ({t: Math.max(0, Number(point.t) || 0), v: Number(point.v)}))
      .sort((a, b) => a.t - b.t);
    if (seconds <= cleaned[0].t) return cleaned[0].v;
    if (seconds >= cleaned[cleaned.length - 1].t) return cleaned[cleaned.length - 1].v;
    for (let i = 1; i < cleaned.length; i += 1) {
      if (seconds <= cleaned[i].t) {
        const span = cleaned[i].t - cleaned[i - 1].t || 1;
        const mix = (seconds - cleaned[i - 1].t) / span;
        return cleaned[i - 1].v + (cleaned[i].v - cleaned[i - 1].v) * mix;
      }
    }
    return fallback;
  }

  function schedulePlan(startTime, offset, duration, loop) {
    const length = Math.max(0, Number(duration) || 0);
    let at = Math.max(0, Number(offset) || 0);
    if (length > 0) at = loop ? at % length : Math.min(at, length);
    return {
      when: Number(startTime) || 0,
      offset: at,
      loop: Boolean(loop),
      loopStart: 0,
      loopEnd: length,
    };
  }

  function positionAt(origin, startedAt, offset, duration, loop, now) {
    if (!startedAt && startedAt !== 0) return offset || 0;
    let elapsed = (Number(now) || 0) - Number(origin);
    if (elapsed < 0) elapsed = 0;
    let position = (Number(offset) || 0) + elapsed;
    const length = Number(duration) || 0;
    if (loop && length > 0) position %= length;
    else if (length > 0) position = Math.min(position, length);
    return position;
  }

  function measure(samples) {
    let peak = 0;
    let sum = 0;
    let clips = 0;
    const count = samples ? samples.length : 0;
    for (let i = 0; i < count; i += 1) {
      const value = samples[i];
      const mag = Math.abs(value);
      if (mag > peak) peak = mag;
      if (mag >= CLIP_AT) clips += 1;
      sum += value * value;
    }
    const mean = count ? sum / count : 0;
    const rms = Math.sqrt(mean);
    const lufs = -0.691 + 10 * Math.log10(mean + 1e-12);
    return {peak, rms, lufs, clipped: clips > 0 || peak >= CLIP_AT, clipSamples: clips};
  }

  function holdClip(held, peak) {
    return Boolean(held) || peak >= CLIP_AT;
  }

  function beatSeconds(bpm) {
    const tempo = Number(bpm);
    if (!tempo || tempo <= 0) return 0;
    return 60 / tempo;
  }

  function chopSlice(bpm, division) {
    return beatSeconds(bpm) * (Number(division) || 0.5);
  }

  const api = {CLIP_AT, channelFor, valueAt, schedulePlan, positionAt, measure, holdClip, beatSeconds, chopSlice};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.SlabEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
