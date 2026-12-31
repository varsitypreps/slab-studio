/* SLAB Visuals: beat-grid storyboard and opt-in cloud scene generation. */
(function(root) {
  "use strict";
  const ratioOf = shape => shape === "9:16" ? "720:1280" : "1280:720";
  const slot = (bpm, bars) => 240 * bars / bpm;
  function plan(bpm, bars, count, concept) {
    if (!Number.isFinite(bpm) || bpm < 30 || bpm > 240 || ![1,2,4].includes(bars) || !Number.isInteger(count) || count < 1 || count > 24) throw Error("Choose 30–240 BPM, 1–4 bars and 1–24 shots.");
    const length = slot(bpm,bars);
    if (length > 10) throw Error("Choose fewer bars per shot (maximum 10 seconds).");
    const looks = ["wide establishing shot, cinematic lighting", "medium tracking shot, natural movement", "close-up detail, shallow depth of field", "wide moving shot, atmospheric background"];
    return Array.from({length:count},(_,i)=>({start:i*length,length,duration:length<=5?5:10,prompt:(concept ? concept+", " : "")+looks[i%looks.length],status:"DRAFT",id:null,clip:null}));
  }
  function cost(scenes) { return scenes.reduce((sum,s)=>sum+s.duration*12,0)/100; }
  const exported={plan,cost,ratioOf};
  if(typeof module!=="undefined"&&module.exports)module.exports=exported;
  if(!root.document)return;
  const KEY="slab-visuals-storyboard-v1";
  let saved={};try{saved=JSON.parse(localStorage.getItem(KEY)||"{}");}catch{}
  const state={panel:null,scenes:Array.isArray(saved.scenes)?saved.scenes:[],shape:saved.shape==="9:16"?"9:16":"16:9",bpm:saved.bpm||72,bars:saved.bars||2,count:saved.count||4,concept:saved.concept||"",song:saved.song||"",configured:false,busy:false,project:saved.project||"",polls:new Set()};
  for(const scene of state.scenes)if(scene.status==="SUBMITTING")scene.status="CHECK ACCOUNT";
  const by=id=>state.panel?.querySelector("#"+id);
  const say=msg=>{if(by("sv-status"))by("sv-status").textContent=msg;};
  function persist(){try{localStorage.setItem(KEY,JSON.stringify({scenes:state.scenes,shape:state.shape,bpm:state.bpm,bars:state.bars,count:state.count,concept:state.concept,song:state.song,project:state.project}));}catch{}}
  async function api(path,data) {
    const res=await fetch(path,data===undefined?{}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
    const body=await res.json();if(!res.ok||body.error)throw Error(body.error||"Request failed ("+res.status+")");return body;
  }
  const endpoint="/api/slab/visuals/";
  function close(){state.panel=null;}
  function node(tag,content){const e=document.createElement(tag);if(content!==undefined)e.textContent=content;return e;}
  function button(label,action){const b=node("button",label);b.type="button";b.onclick=action;return b;}
  function renderScenes(){
    const list=by("sv-scenes");if(!list)return;list.replaceChildren();
    const total=state.scenes.at(-1);by("sv-estimate").textContent=total?state.scenes.length+" scenes · "+(total.start+total.length).toFixed(1)+"s · estimated $"+cost(state.scenes).toFixed(2)+" for one generation each":"Plan a storyboard.";
    if(by("sv-project"))by("sv-project").disabled=state.busy||!state.scenes.some(s=>s.status==="SUCCEEDED")||!state.song;
    for(const [i,s] of state.scenes.entries()){
      const card=node("article");card.className="sv-scene";
      const head=node("div");head.className="sv-scene-head";head.append(node("strong","Scene "+(i+1)),node("span",s.start.toFixed(2)+" – "+(s.start+s.length).toFixed(2)+"s"),node("span",s.status));card.append(head);
      const preview=node("div");preview.className="sv-preview";
      if(s.clip&&s.status==="SUCCEEDED"){const video=node("video");video.src=s.clip;video.controls=true;video.muted=true;video.preload="metadata";preview.append(video);}else preview.append(node("span","Scene "+(i+1)+" · "+s.duration+"s generation"));card.append(preview);
      const label=node("label","Scene direction");const input=node("textarea");input.rows=3;input.maxLength=1000;input.value=s.prompt;input.disabled=Boolean(s.id)||s.status==="SUBMITTING";input.oninput=()=>{s.prompt=input.value;persist();};label.append(input);card.append(label);
      const actions=node("div");actions.className="sv-actions";
      const gen=button("Generate · ~$"+(s.duration*.12).toFixed(2),()=>generate(s));gen.disabled=!state.configured||Boolean(s.id)||s.status==="SUBMITTING";actions.append(gen);
      if(s.id&&s.status!=="SUCCEEDED"){const check=button("Check / resume",()=>poll(s));check.disabled=state.polls.has(s);actions.append(check);}
      if(s.status==="SUCCEEDED"){const dl=node("a","Save MP4");dl.href=s.clip;dl.download="SLAB-scene-"+(i+1)+".mp4";actions.append(dl);}
      card.append(actions);list.append(card);
    }
  }
  async function generate(s){
    if(s.id||s.status==="SUBMITTING"||!state.configured)return;
    if(!s.prompt.trim()){say("Enter a scene direction.");return;}
    if(!root.confirm("Send this scene prompt to Runway? Estimated charge $"+(s.duration*.12).toFixed(2)+" to your developer account."))return;
    s.status="SUBMITTING";persist();renderScenes();
    try{const result=await api(endpoint+"generate",{prompt:s.prompt,duration:s.duration,ratio:ratioOf(state.shape),confirm_charge:true});s.id=result.id;s.status=result.status;persist();poll(s);}
    catch(e){s.status="CHECK ACCOUNT";say(e.message+" — verify Runway did not charge before trying again.");}
    finally{persist();renderScenes();}
  }
  const terminal=new Set(["SUCCEEDED","FAILED","CANCELLED","CANCELED","ABORTED"]);
  async function poll(s){
    if(!s.id||state.polls.has(s)||s.status==="SUCCEEDED")return;
    state.polls.add(s);renderScenes();
    try{
      for(let tries=0;tries<180;tries++){
        const r=await api(endpoint+"status",{id:s.id});s.status=r.status;s.clip=r.clip||null;persist();renderScenes();
        if(terminal.has(s.status)){say(s.status==="SUCCEEDED"?"Scene saved locally.": "Runway task "+s.status+".");break;}
        if(!state.panel)break;
        await new Promise(resolve=>setTimeout(resolve,5000));
      }
    }catch(e){say(e.message+" — use Check / resume; no new charge is submitted.");}
    finally{state.polls.delete(s);persist();renderScenes();}
  }
  async function metadata(src){
    return new Promise((resolve,reject)=>{
      const v=node("video");v.preload="metadata";const timeout=setTimeout(()=>{v.removeAttribute("src");reject(Error("Video metadata timed out"));},20000);
      const done=(fn,val)=>{clearTimeout(timeout);v.removeAttribute("src");fn(val);};
      v.onloadedmetadata=()=>done(resolve,{length:Math.round(v.duration*48000),width:v.videoWidth,height:v.videoHeight,sound:false});
      v.onerror=()=>done(reject,Error("Cannot read clip metadata"));v.src=src;
    });
  }
  async function makeProject(){
    const song=state.song, scenes=state.scenes.filter(s=>s.clip&&s.status==="SUCCEEDED");
    if(!song||!scenes.length||state.busy)return;
    if(!root.confirm("Create a new video project with "+scenes.length+" finished scene(s) and the selected original song? Unfinished slots remain blank."))return;
    const shape=state.shape;state.busy=true;state.project="";persist();renderScenes();
    try{
      const songs=(await api("/api/slab/songs")).songs;
      const chosen=songs.find(s=>s.id===song);if(!chosen)throw Error("Select a song in your library.");
      const editor=await import("/project.js");
      const id=await editor.startProject(chosen);state.project=id;persist();
      const ops=[{op:"project",name:chosen.title+" — SLAB Visuals",shape}];
      for(const [i,s] of scenes.entries()){
        say("Importing scene "+(i+1)+" of "+scenes.length+"…");
        const facts=await metadata(s.clip);
        const local=await api(endpoint+"import",{id:s.id,project:id});
        const file=await api("/api/projects/"+id+"/files",{file:local.file,name:"SLAB Scene "+(i+1),...facts});
        ops.push({op:"place",source:{kind:"video",name:file.name},start:s.start,length:Math.min(s.length,facts.length/48000),silent:true});
      }
      await api("/api/projects/"+id+"/edits",{base:1,by:"SLAB Visuals",ops});
      say("Video project created. Open the editor to finish and export.");
      if(by("sv-open"))by("sv-open").hidden=false;
    }catch(e){say(e.message+(state.project?" — a partial project may exist; open it to inspect.":""));if(by("sv-open")&&state.project)by("sv-open").hidden=false;}
    finally{state.busy=false;renderScenes();}
  }
  function draw(panel){
    state.panel=panel;
    panel.innerHTML='<button class="quiet" id="sv-close">Close</button><h2 class="slab-neon">SLAB Visuals</h2><div class="sv-workspace"><div class="sv-toolbar"><label>Song <select id="sv-song"><option value="">Select a library song</option></select></label><label>BPM <input id="sv-bpm" type="number" min="30" max="240"></label><label>Bars per scene <select id="sv-bars"><option>1</option><option>2</option><option>4</option></select></label><label>Scenes <input id="sv-count" type="number" min="1" max="24"></label><label>Format <select id="sv-shape"><option>16:9</option><option>9:16</option></select></label></div><label>Video concept <textarea id="sv-concept" maxlength="800" rows="2" placeholder="Candy painted cars, city lights, intimate performance…"></textarea></label><div class="sv-toolbar"><button class="primary" id="sv-plan">Plan storyboard</button><span id="sv-estimate" class="figures"></span><span id="sv-connection"></span></div><div id="sv-scenes"></div><div class="sv-toolbar"><button class="primary" id="sv-project">Create video project</button><button id="sv-open" hidden>Open video editor</button><a href="https://dev.runway.com/" target="_blank" rel="noopener noreferrer">Runway developer account</a></div><div id="sv-status" role="status">No song audio is sent to Runway. Each video generation requires confirmation.</div></div>';
    by("sv-close").onclick=()=>root.SlabDesk.closePanel();
    for(const k of ["bpm","bars","count","shape","concept"]) {const e=by("sv-"+k);e.value=state[k];e.onchange=()=>{state[k]=["bpm","bars","count"].includes(k)?Number(e.value):e.value;persist();};}
    by("sv-plan").onclick=()=>{if(state.busy||state.scenes.some(s=>s.status==="SUBMITTING"))return;if(state.scenes.some(s=>s.id)&&!root.confirm("Replace storyboard? Existing generated clips remain on disk, but their links will be removed from this storyboard."))return;try{state.scenes=plan(state.bpm,state.bars,state.count,state.concept);persist();renderScenes();say("Edit each prompt, then generate only the scenes you want.");}catch(e){say(e.message);}};
    by("sv-project").onclick=makeProject;by("sv-open").hidden=!state.project;
    by("sv-open").onclick=()=>{if(!state.project)return;root.SlabDesk.closePanel();if(location.pathname==="/slab.html")location.assign("/#project="+state.project);else location.hash="project="+state.project;};
    api(endpoint+"config").then(r=>{state.configured=r.configured;if(by("sv-connection"))by("sv-connection").textContent=r.configured?"Runway key configured · Gen-4.5":"Set RUNWAYML_API_SECRET in local service environment";renderScenes();}).catch(e=>say(e.message));
    api("/api/slab/songs").then(r=>{const select=by("sv-song");if(!select)return;for(const s of r.songs||[]){const option=node("option",s.title);option.value=s.id;select.append(option);}const loaded=root.SlabDesk.state.song;if(!state.song&&loaded?.id){state.song=loaded.id;if(loaded.bpm){state.bpm=loaded.bpm;by("sv-bpm").value=loaded.bpm;}}select.value=state.song;select.onchange=()=>{state.song=select.value;const song=r.songs.find(s=>s.id===state.song);if(song?.bpm){state.bpm=song.bpm;by("sv-bpm").value=song.bpm;}persist();renderScenes();};renderScenes();}).catch(e=>say(e.message));
    renderScenes();
  }
  root.SlabVisuals={draw,close};
})(typeof window!=="undefined"?window:globalThis);
