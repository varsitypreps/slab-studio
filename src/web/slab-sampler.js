/* SLAB Sampler: local audio slicing and performance, no model or network calls. */
(function(root) {
  "use strict";
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, Number(n) || 0));
  function slices(start, end, count = 16) {
    count = Math.max(1, Math.floor(count));
    if (!(end > start)) return [];
    return Array.from({length: count}, (_, i) => ({start: start + (end-start)*i/count, end: start + (end-start)*(i+1)/count}));
  }
  function wav24(channels, rate) {
    const count = channels.length, frames = channels[0]?.length || 0;
    if (!count || !frames || channels.some(c => c.length !== frames)) throw new Error("Invalid channel data");
    const bytes = frames * count * 3;
    const data = new ArrayBuffer(44 + bytes + (bytes % 2)), v = new DataView(data);
    const str = (at, value) => [...value].forEach((ch,i) => v.setUint8(at+i,ch.charCodeAt(0)));
    str(0,"RIFF"); v.setUint32(4,data.byteLength-8,true); str(8,"WAVE"); str(12,"fmt ");
    v.setUint32(16,16,true); v.setUint16(20,1,true); v.setUint16(22,count,true);
    v.setUint32(24,rate,true); v.setUint32(28,rate*count*3,true); v.setUint16(32,count*3,true); v.setUint16(34,24,true);
    str(36,"data"); v.setUint32(40,bytes,true);
    let at=44;
    for(let i=0;i<frames;i++) for(let c=0;c<count;c++) {
      const n = Math.round(clamp(channels[c][i],-1,1)*8388607);
      v.setUint8(at++,n&255); v.setUint8(at++,n>>8&255); v.setUint8(at++,n>>16&255);
    }
    return data;
  }
  const api = {slices,wav24};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (!root.document) return;
  const keys = "1234qwerasdfzxcv";
  const state = {buffer:null,ctx:null,start:0,end:0,selected:0,pitch:0,speed:1,attack:0.005,release:0.03,reverse:false,voices:new Set(),title:"sample",panel:null,generation:0};
  const by = id => state.panel?.querySelector("#"+id);
  const status = msg => {if(by("slab-sample-status")) by("slab-sample-status").textContent=msg;};
  function audioContext() {return state.ctx ||= new AudioContext({sampleRate:48000});}
  function stop() {
    for(const voice of state.voices) {try{voice.stop();}catch{}}
    state.voices.clear();
  }
  function close() {stop(); state.panel=null; state.generation++;}
  function readBuffer(buffer,title) {
    stop();state.buffer=buffer;state.title=title;state.start=0;state.end=buffer.duration;state.selected=0;
    if(by("slab-sample-start")) {
      by("slab-sample-start").max=buffer.duration;by("slab-sample-start").value=0;
      by("slab-sample-end").max=buffer.duration;by("slab-sample-end").value=buffer.duration;
    }
    redraw(); status(title+" · "+buffer.duration.toFixed(2)+"s · "+buffer.sampleRate+" Hz");
  }
  async function loadFile(file) {
    if(!file)return;
    const ticket=++state.generation;
    try {
      if(file.size>80*1024*1024)throw Error("Choose audio smaller than 80 MB");
      const ctx=audioContext();await ctx.resume();
      const buffer=await ctx.decodeAudioData(await file.arrayBuffer());
      if(ticket===state.generation&&state.panel)readBuffer(buffer,file.name);
    } catch(e){if(ticket===state.generation)status(e.message);}
  }
  function selectedSlice(i=state.selected){return slices(state.start,state.end)[i];}
  function cut(ctx,range) {
    if(!state.buffer || !range)return null;
    const buffer=state.buffer, from=Math.min(buffer.length-1,Math.floor(range.start*buffer.sampleRate)),to=Math.min(buffer.length,Math.max(from+1,Math.ceil(range.end*buffer.sampleRate)));
    const part=ctx.createBuffer(Math.min(2,buffer.numberOfChannels),to-from,buffer.sampleRate);
    for(let c=0;c<part.numberOfChannels;c++){
      const data=buffer.getChannelData(c).slice(from,to);
      if(state.reverse)data.reverse();part.copyToChannel(data,c);
    }
    return part;
  }
  const rate = () => state.speed * 2**(state.pitch/12);
  function schedule(ctx,part,destination,velocity=1) {
    const source=ctx.createBufferSource(), gain=ctx.createGain();
    source.buffer=part;source.playbackRate.value=rate();
    const duration=part.duration/rate(), now=ctx.currentTime;
    const a=Math.min(state.attack,duration/2),r=Math.min(state.release,duration/2);
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(velocity,now+a);
    gain.gain.setValueAtTime(velocity,now+duration-r);
    gain.gain.linearRampToValueAtTime(0,now+duration);
    source.connect(gain).connect(destination);source.start(now);
    return source;
  }
  async function trigger(i,velocity=1) {
    if(!state.buffer)return;
    state.selected=i;redraw();
    const ctx=audioContext();await ctx.resume();
    if(!state.panel)return;
    // Four-note maximum keeps auditioning lightweight on a small Mac.
    if(state.voices.size>=4){const oldest=state.voices.values().next().value;try{oldest.stop();}catch{}state.voices.delete(oldest);}
    const part=cut(ctx,selectedSlice(i));if(!part)return;
    const voice=schedule(ctx,part,ctx.destination,clamp(velocity,0,1));
    state.voices.add(voice);voice.onended=()=>state.voices.delete(voice);
  }
  function redraw() {
    const canvas=by("slab-sample-wave");if(!canvas)return;
    const ctx=canvas.getContext("2d");const w=canvas.width,h=canvas.height;
    ctx.fillStyle="#140f1c";ctx.fillRect(0,0,w,h);
    if(!state.buffer)return;
    const data=state.buffer.getChannelData(0), spans=slices(state.start,state.end);
    const picked=spans[state.selected];
    if(picked){ctx.fillStyle="#553778";ctx.fillRect(picked.start/state.buffer.duration*w,0,(picked.end-picked.start)/state.buffer.duration*w,h);}
    ctx.strokeStyle="#d8b4fe";ctx.beginPath();
    for(let x=0;x<w;x++){
      const a=Math.floor(x*data.length/w),b=Math.max(a+1,Math.floor((x+1)*data.length/w));
      let peak=0;for(let n=a;n<b;n+=Math.max(1,Math.floor((b-a)/32)))peak=Math.max(peak,Math.abs(data[n]||0));
      ctx.moveTo(x,h/2-peak*h/2);ctx.lineTo(x,h/2+peak*h/2);
    }ctx.stroke();ctx.strokeStyle="#d3a35c";
    for(const span of spans){const x=span.start/state.buffer.duration*w;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();}
    state.panel.querySelectorAll("[data-sample-pad]").forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.samplePad)===state.selected)));
  }
  async function exportSlice() {
    if(!state.buffer){status("Load audio first.");return;}
    try{
      const part=cut(audioContext(),selectedSlice());
      const duration=part.duration/rate(),frames=Math.max(1,Math.ceil(duration*48000));
      if(frames>48000*120)throw Error("Choose a shorter slice (up to 2 minutes after slowdown).");
      const offline=new OfflineAudioContext(part.numberOfChannels,frames,48000);
      schedule(offline,part,offline.destination);
      const rendered=await offline.startRendering();
      const bytes=wav24(Array.from({length:rendered.numberOfChannels},(_,i)=>rendered.getChannelData(i)),48000);
      const url=URL.createObjectURL(new Blob([bytes],{type:"audio/wav"})),a=document.createElement("a");
      a.href=url;a.download=state.title.replace(/[^a-zA-Z0-9_-]+/g,"-")+"-pad-"+(state.selected+1)+".wav";a.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);status("Exported selected pad · 24-bit 48 kHz WAV");
    }catch(e){status(e.message);}
  }
  function draw(panel) {
    state.panel=panel;
    panel.innerHTML='<button type="button" class="quiet" id="slab-close">Close</button><h2 class="slab-neon">SLAB Sampler</h2><div class="slab-sampler"><div class="slab-sampler-toolbar"><label>Load audio <input type="file" id="slab-sample-file" accept="audio/*"></label><select id="slab-sample-stem" aria-label="Mixer stem"></select><button id="slab-sample-use">Use loaded stem</button><button id="slab-sample-stop">Stop</button></div><canvas id="slab-sample-wave" width="900" height="150" aria-label="Sample waveform and slice markers"></canvas><div class="slab-sampler-toolbar"><label>Start <input type="range" id="slab-sample-start" min="0" max="1" step="0.001" value="0"></label><label>End <input type="range" id="slab-sample-end" min="0" max="1" step="0.001" value="1"></label></div><div class="slab-sample-pads">'+Array.from({length:16},(_,i)=>'<button type="button" data-sample-pad="'+i+'" aria-pressed="false"><strong>'+String(i+1).padStart(2,"0")+'</strong><small>'+keys[i].toUpperCase()+'</small></button>').join("")+'</div><div class="slab-sampler-toolbar"><label>Pitch (semitones) <input type="number" id="slab-sample-pitch" min="-12" max="12" step="1" value="0"></label><label>Screw speed <input type="number" id="slab-sample-speed" min="0.5" max="2" step="0.05" value="1"></label><label>Attack (s) <input type="number" id="slab-sample-attack" min="0" max="1" step="0.005" value="0.005"></label><label>Release (s) <input type="number" id="slab-sample-release" min="0" max="1" step="0.005" value="0.03"></label><label><input type="checkbox" id="slab-sample-reverse"> Reverse</label><button class="primary" id="slab-sample-export">Export selected pad</button></div><div id="slab-sample-status" role="status" class="figures">Load or drop your audio here.</div></div>';
    const desk=root.SlabDesk;
    by("slab-close").onclick=desk.closePanel;
    const select=by("slab-sample-stem");
    for(const name of desk.STEMS){const opt=document.createElement("option");opt.value=name;opt.textContent=name;select.append(opt);}
    select.value=desk.state.selected||"vocals";
    by("slab-sample-file").onchange=e=>loadFile(e.target.files[0]);
    by("slab-sample-use").onclick=()=>{const b=desk.state.nodes?.buffers?.[select.value];if(b){state.generation++;readBuffer(b,select.value);}else status("Load stems in the mixer first.");};
    by("slab-sample-stop").onclick=stop;
    by("slab-sample-export").onclick=exportSlice;
    const bindNumber=(id,key,lo,hi)=>{const el=by(id);el.value=state[key];el.onchange=()=>{state[key]=clamp(el.value,lo,hi);el.value=state[key];};};
    bindNumber("slab-sample-pitch","pitch",-12,12);bindNumber("slab-sample-speed","speed",0.5,2);
    bindNumber("slab-sample-attack","attack",0,1);bindNumber("slab-sample-release","release",0,1);
    by("slab-sample-reverse").checked=state.reverse;by("slab-sample-reverse").onchange=e=>state.reverse=e.target.checked;
    const trim=()=>{if(!state.buffer)return;state.start=clamp(by("slab-sample-start").value,0,state.buffer.duration-0.001);state.end=clamp(by("slab-sample-end").value,state.start+0.001,state.buffer.duration);by("slab-sample-start").value=state.start;by("slab-sample-end").value=state.end;redraw();};
    by("slab-sample-start").oninput=trim;by("slab-sample-end").oninput=trim;
    panel.querySelectorAll("[data-sample-pad]").forEach(b=>b.onclick=()=>trigger(Number(b.dataset.samplePad)));
    const surface=panel.querySelector(".slab-sampler");
    surface.ondragover=e=>e.preventDefault();surface.ondrop=e=>{e.preventDefault();loadFile(e.dataTransfer.files[0]);};
    if(state.buffer){by("slab-sample-start").max=by("slab-sample-end").max=state.buffer.duration;by("slab-sample-start").value=state.start;by("slab-sample-end").value=state.end;status(state.title+" · "+state.buffer.duration.toFixed(2)+"s");redraw();}
  }
  document.addEventListener("keydown",e=>{if(!state.panel||e.repeat||e.metaKey||e.ctrlKey||e.altKey||["INPUT","SELECT","TEXTAREA"].includes(e.target?.tagName)||e.target?.isContentEditable)return;const i=keys.indexOf(e.key.toLowerCase());if(i>=0){e.preventDefault();trigger(i);}});
  root.SlabSampler={draw,close};
})(typeof window!=="undefined"?window:globalThis);
