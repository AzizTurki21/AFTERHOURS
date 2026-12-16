const $ = (s, r=document) => r.querySelector(s);
const app = $('#app');
let supabase = null;
const configReady = fetch('/api/config').then(r => r.ok ? r.json() : {}).then(cfg => {
  if (cfg.url && cfg.anonKey && window.supabase?.createClient) supabase = window.supabase.createClient(cfg.url, cfg.anonKey);
}).catch(() => {}).then(() => {
  const status = document.querySelector('.panel-footer span:first-child');
  if (status) status.innerHTML = `<i class="tiny-dot"></i> ${supabase ? 'REALTIME NETWORK CONNECTED' : 'LOCAL MODE AVAILABLE'}`;
});

let ambientContext = null;\nlet ambientNodes = [];\nfunction syncAmbient() {\n  const AudioCtx = window.AudioContext || window.webkitAudioContext;\n  if (!AudioCtx) return;\n  if (state.screen !== 'game' || !state.sound) { if (ambientContext?.state === 'running') ambientContext.suspend(); return; }\n  if (!ambientContext) {\n    ambientContext = new AudioCtx();\n    const master = ambientContext.createGain(); master.gain.value = 0.018; master.connect(ambientContext.destination);\n    [48, 51.4, 73].forEach((hz, i) => { const osc = ambientContext.createOscillator(); const gain = ambientContext.createGain(); osc.type = i === 2 ? 'triangle' : 'sine'; osc.frequency.value = hz; gain.gain.value = i === 2 ? 0.12 : 0.22; osc.connect(gain); gain.connect(master); osc.start(); ambientNodes.push(osc, gain); });\n  }\n  if (ambientContext.state !== 'running') ambientContext.resume();\n}\n\nconst state = {
  screen: 'title', name: localStorage.getItem('ah_name') || 'YOU', room: null,
  isHost: false, channel: null, peers: new Map(), player: null,
  sound: localStorage.getItem('ah_sound') !== 'off', difficulty: 'normal',
  game: null, raf: 0, lastFrame: 0, lastBroadcast: 0, toastTimer: 0,
};

const rawMapLayout = [
  '#########################',
  '#S....#......#..........#',
  '#.##..#.####.#.#####.##..#',
  '#....##....#.#.....#.....#',
  '####.#####.#.#####.#####.#',
  '#....#.....#.....#.....#..#',
  '#.####.#########.#.###.##.#',
  '#......#.....#...#...#....#',
  '######.#.###.#.#####.####.#',
  '#......#...#.#.....#......#',
  '#.########.#.#####.####.#..#',
  '#..........#.....#....#...#',
  '#.#############.#.##..#...#',
  '#.....#.........#...E####',
  '#########################'
];
const mapLayout = rawMapLayout.map((row, i) => {
  if (i === 13) return row; 
  return row.slice(0, 24) + '#';
});

function renderTitle() {
  state.screen = 'title';
  app.innerHTML = `
    <div class="title-screen">
      <div class="film-grain"></div><div class="vignette"></div>
      <div class="title-top"><div class="brand"><span class="brand-symbol">A</span><span>BLACK<br>HOLLOW STUDIOS</span></div><div class="top-right"><span class="status-dot"></span> SYSTEM ONLINE <span class="top-divider">/</span> BUILD 0.1.0</div></div>
      <div class="title-content">
        <div class="eyebrow"><span class="eyebrow-line"></span> AN CO-OP SUPERNATURAL HORROR EXPERIENCE</div>
        <h1 class="wordmark">AFTER<span>HOURS</span><b>®</b></h1>
        <p class="tagline">THE NIGHT SHIFT NEVER ENDS.</p>
        <div class="title-rule"><span></span><i>01 : 47 AM</i><span></span></div>
        <div class="title-actions"><button class="btn btn-primary" id="enter-btn">ENTER THE SANATORIUM <span>↗</span></button><button class="btn btn-ghost" id="how-btn">HOW TO SURVIVE <span>＋</span></button></div>
        <div class="warning-line"><span class="warning-icon">⚠</span> HEADPHONES RECOMMENDED <i>•</i> YOU ARE NOT ALONE</div>
      </div>
      <div class="title-bottom"><div class="coordinates">45°27'51.2"N<br>09°11'25.8"E</div><div class="bottom-center"><span class="pulse"></span> SIGNAL DETECTED FROM WARD 03</div><div class="version">© 2026 BLACK HOLLOW<br>ALL RIGHTS RESERVED</div></div>
      <div class="background-label">ST. AGNES<br><span>NEUROPSYCHIATRIC SANATORIUM</span></div>
    </div>`;
  $('#enter-btn').onclick = renderLobby;
  $('#how-btn').onclick = showHow;
}

function showHow() {
  modal(`<div class="modal-kicker">FIELD MANUAL / 001</div><h2>DON'T TRUST<br>THE QUIET.</h2><div class="instruction-grid"><div><kbd>W A S D</kbd><p>Move through the building</p></div><div><kbd>E</kbd><p>Interact with objects</p></div><div><kbd>F</kbd><p>Toggle your flashlight</p></div><div><kbd>SHIFT</kbd><p>Run. It hears you.</p></div></div><p class="modal-copy">Recover the evidence, restore the power and find your way out. Stay in the light. The thing in the halls is listening.</p><button class="btn btn-primary full" id="modal-close">UNDERSTOOD</button>`);
  $('#modal-close').onclick = closeModal;
}

function renderLobby() {
  state.screen = 'lobby';
  app.innerHTML = `
    <div class="lobby-screen">
      <div class="lobby-noise"></div>
      <header class="lobby-header"><div class="brand"><span class="brand-symbol">A</span><span>BLACK<br>HOLLOW STUDIOS</span></div><div class="lobby-center"><span class="tiny-dot"></span> MULTIPLAYER TEST BUILD <span class="divider">/</span> ST. AGNES FACILITY</div><button class="icon-btn" id="settings-btn" aria-label="Settings">⚙</button></header>
      <main class="lobby-main">
        <section class="lobby-intro"><div class="eyebrow"><span class="eyebrow-line"></span> THE FACILITY IS OPEN</div><h1>THE NIGHT<br>IS <em>YOURS.</em></h1><p>Four floors. One way out.<br>Something has been waiting for you.</p><div class="facility-stats"><div><b>04</b><span>FLOORS</span></div><i></i><div><b>01</b><span>ENTITY</span></div><i></i><div><b>00</b><span>SURVIVORS</span></div></div></section>
        <section class="lobby-panel"><div class="panel-top"><span>SESSION TERMINAL</span><span class="panel-status"><i></i> READY</span></div><label class="field-label" for="player-name">YOUR CALLSIGN</label><input id="player-name" maxlength="14" value="${escapeHtml(state.name)}" autocomplete="off" />
          <div class="mode-label">SELECT YOUR ENTRY</div>
          <button class="mode-card selected" id="solo-mode"><span class="mode-icon">◉</span><span><b>SOLO INVESTIGATION</b><small>Enter alone. If you dare.</small></span><span class="mode-arrow">↗</span></button>
          <button class="mode-card" id="create-room"><span class="mode-icon">⌘</span><span><b>CREATE A LOBBY</b><small>Host a session. Invite your crew.</small></span><span class="mode-arrow">↗</span></button>
          <div class="join-row"><input id="room-code" placeholder="ENTER INVITE CODE" maxlength="6" /><button class="btn btn-outline" id="join-room">JOIN <span>→</span></button></div>
          <div class="panel-footer"><span><i class="tiny-dot"></i> ${'NETWORK STATUS CHECKING'}</span><span>MAX 4 PLAYERS</span></div>
        </section>
      </main>
      <footer class="lobby-footer"><span>AFTERHOURS <b>/</b> V 0.1.0</span><span>NO ONE IS COMING.</span><span><a href="#" id="manual-link">FIELD MANUAL ↗</a></span></footer>
    </div>`;
  $('#player-name').addEventListener('change', e => { state.name = e.target.value.trim().slice(0,14) || 'YOU'; localStorage.setItem('ah_name', state.name); });
  $('#player-name').addEventListener('input', e => { state.name = e.target.value.trim().slice(0,14) || 'YOU'; localStorage.setItem('ah_name', state.name); });
  $('#solo-mode').onclick = () => { saveName(); startGame(true); };
  $('#create-room').onclick = async () => { saveName(); await configReady; if (!supabase) return showNetworkModal(); await createRoom(); };
  $('#join-room').onclick = async () => { saveName(); const code = $('#room-code').value.trim().toUpperCase(); if (code.length !== 6) return toast('ENTER A 6-CHARACTER INVITE CODE'); await configReady; if (!supabase) return showNetworkModal(); await joinRoom(code); };
  $('#room-code').addEventListener('keydown', e => { if (e.key === 'Enter') $('#join-room').click(); });
  $('#settings-btn').onclick = showSettings;
  $('#manual-link').onclick = e => { e.preventDefault(); showHow(); };
}
function saveName(){ state.name = ($('#player-name')?.value || state.name).trim().slice(0,14) || 'YOU'; localStorage.setItem('ah_name', state.name); }
function showNetworkModal(){ modal(`<div class="modal-kicker">NETWORK / OFFLINE</div><h2>THE LINE<br>IS DEAD.</h2><p class="modal-copy">Solo investigation is ready. Online lobbies need the dedicated realtime service to be configured before friends can join from other devices.</p><button class="btn btn-primary full" id="modal-close">CONTINUE SOLO</button>`); $('#modal-close').onclick = () => { closeModal(); startGame(true); }; }
function showSettings(){ modal(`<div class="modal-kicker">CONFIGURATION / 002</div><h2>PERSONAL<br>SETTINGS.</h2><div class="setting-row"><div><b>AMBIENT AUDIO</b><small>Atmosphere and sound cues</small></div><button class="toggle ${state.sound?'on':''}" id="sound-toggle"><i></i></button></div><div class="setting-row"><div><b>DIFFICULTY</b><small>Entity aggression and battery drain</small></div><select id="difficulty"><option value="normal" ${state.difficulty==='normal'?'selected':''}>NORMAL</option><option value="hard" ${state.difficulty==='hard'?'selected':''}>NIGHTMARE</option></select></div><button class="btn btn-primary full" id="settings-done">SAVE SETTINGS</button>`); $('#sound-toggle').onclick=()=>{state.sound=!state.sound;localStorage.setItem('ah_sound',state.sound?'on':'off');$('#sound-toggle').classList.toggle('on',state.sound);syncAmbient();}; $('#difficulty').onchange=e=>state.difficulty=e.target.value; $('#settings-done').onclick=closeModal; }

async function createRoom(){
  const code = randomCode(); state.room=code; state.isHost=true; state.peers.clear();
  await connectRoom(code);
  if(!state.channel) return;
  await state.channel.track({id:clientId,name:state.name,ready:true});
  renderRoom();
}
async function joinRoom(code){ state.room=code; state.isHost=false; state.peers.clear(); await connectRoom(code); if(!state.channel)return; await state.channel.track({id:clientId,name:state.name,ready:true}); renderRoom(); }
const clientId = crypto.randomUUID();
async function connectRoom(code){
  if(state.channel) await supabase.removeChannel(state.channel);
  const channel=supabase.channel(`afterhours-${code}`,{config:{broadcast:{self:false},presence:{key:clientId}}});
  channel.on('presence',{event:'sync'},()=>{const p=channel.presenceState();state.peers=new Map(Object.entries(p).flatMap(([key,arr])=>arr.map(x=>[key,x])));if(state.screen==='room')updateRoomPlayers();});
  channel.on('broadcast',{event:'start'},({payload})=>{if(!state.isHost&&state.screen==='room')startGame(false,payload?.seed);});
  channel.on('broadcast',{event:'player'},({payload})=>{if(payload?.id!==clientId)state.peers.set(payload.id,payload);});
  channel.on('broadcast',{event:'objective'},({payload})=>{if(!payload?.itemId||!state.game)return;const item=state.game.items.find(x=>x.id===payload.itemId);if(item&&!item.found){item.found=true;if(item.type==='evidence')state.game.evidence++;if(item.type==='fuse')state.game.fuses++;state.game.power=state.game.fuses>=3;$('#evidence-count')&&($('#evidence-count').textContent=`${state.game.evidence} / 3`);$('#fuse-count')&&($('#fuse-count').textContent=`${state.game.fuses} / 3`);if(state.game.evidence>=3)$('#objective')&&($('#objective').textContent='RESTORE POWER / FIND THE EXIT');}});
  const status=await new Promise(resolve=>{channel.subscribe(s=>{if(s==='SUBSCRIBED')resolve('ok');if(s==='CHANNEL_ERROR'||s==='TIMED_OUT')resolve(s);});setTimeout(()=>resolve('timeout'),9000);});
  if(status!=='ok'){toast('COULD NOT REACH THE FACILITY');state.channel=null;return;}
  state.channel=channel;
}
function renderRoom(){state.screen='room';app.innerHTML=`<div class="lobby-screen"><div class="lobby-noise"></div><header class="lobby-header"><div class="brand"><span class="brand-symbol">A</span><span>BLACK<br>HOLLOW STUDIOS</span></div><div class="lobby-center"><span class="tiny-dot"></span> SESSION ESTABLISHED <span class="divider">/</span> PRIVATE CHANNEL</div><button class="icon-btn" id="leave-room">×</button></header><main class="room-main"><div class="room-heading"><div class="eyebrow"><span class="eyebrow-line"></span> PRIVATE INVESTIGATION</div><h1>YOUR CREW.<br><em>YOUR FUNERAL.</em></h1><p>Waiting for the others to answer the call.</p></div><section class="room-card"><div class="panel-top"><span>INVITATION CHANNEL</span><span class="panel-status"><i></i> LIVE</span></div><div class="invite-code"><span>${codeLetters(state.room)}</span><button id="copy-code">COPY ↗</button></div><div class="players" id="players-list"></div><div class="room-actions"><button class="btn btn-primary full" id="start-run">${state.isHost?'BEGIN INVESTIGATION':'READY UP / WAITING'}</button><p>${state.isHost?'Your crew will be pulled into the facility.':'The host will start the investigation.'}</p></div></section></main><footer class="lobby-footer"><span>AFTERHOURS <b>/</b> V 0.1.0</span><span>DO NOT SEPARATE.</span><span><a href="#" id="leave-link">LEAVE SESSION</a></span></footer></div>`;
  $('#copy-code').onclick=()=>{navigator.clipboard?.writeText(state.room);toast('INVITE CODE COPIED');};
  $('#start-run').onclick=async()=>{if(!state.isHost){toast('WAIT FOR THE HOST');return;}await state.channel?.send({type:'broadcast',event:'start',payload:{seed:Date.now()}});startGame(false);};
  $('#leave-room').onclick=$('#leave-link').onclick=e=>{e?.preventDefault?.();leaveRoom();}; updateRoomPlayers();
}
function updateRoomPlayers(){const list=$('#players-list');if(!list)return;const peers=[{id:clientId,name:state.name},...Array.from(state.peers.values()).filter(p=>p.id!==clientId)];list.innerHTML=peers.slice(0,4).map((p,i)=>`<div class="player-chip"><span class="avatar">${escapeHtml(p.name?.[0]||'?')}</span><span><b>${escapeHtml(p.name||'UNKNOWN')}</b><small>${p.id===clientId?'YOU / CONNECTED':'CONNECTED'}</small></span><i class="online-dot"></i></div>`).join('')+Array.from({length:Math.max(0,4-peers.length)}).map(()=>`<div class="player-chip empty"><span class="avatar">?</span><span><b>OPEN SLOT</b><small>AWAITING SIGNAL</small></span></div>`).join('');}
async function leaveRoom(){if(state.channel)await supabase.removeChannel(state.channel);state.channel=null;state.room=null;state.isHost=false;renderLobby();}
function randomCode(){return Array.from({length:6},()=> 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random()*32)]).join('');}
function codeLetters(s){return s.split('').join(' ');}

function startGame(solo=true,seed=Date.now()){
  cancelAnimationFrame(state.raf);
  const cols=mapLayout[0].length, rows=mapLayout.length;
  const walls=[]; const floor=[]; const items=[];
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const c=mapLayout[y][x];if(c==='#')walls.push({x,y});else floor.push({x,y});if(c==='S')items.push({id:'journal',type:'evidence',x:x+0.5,y:y+0.5,found:false,label:'PATIENT JOURNAL'});if(c==='E')items.push({id:'exit',type:'exit',x:x+0.5,y:y+0.5,found:false,label:'EMERGENCY EXIT'});}
  const reachable=[];const queue=[{x:1,y:1}];const seen=new Set(['1,1']);while(queue.length){const t=queue.shift();reachable.push(t);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=t.x+dx,ny=t.y+dy,key=`${nx},${ny}`;if(nx>=0&&ny>=0&&nx<cols&&ny<rows&&mapLayout[ny]?.[nx]!== '#'&&!seen.has(key)){seen.add(key);queue.push({x:nx,y:ny});}}}
  const candidates=reachable.filter(t=>!(t.x<4&&t.y<3)&&!(t.x>cols-4&&t.y>rows-4));
  for(let i=0;i<5;i++){const t=candidates[(i*17+9)%candidates.length];items.push({id:'evidence'+i,type:'evidence',x:t.x+.5,y:t.y+.5,found:false,label:['MISSING PATIENT FILE','BLOOD-SOAKED NOTE','WARD RECORDING','STAFF BADGE','TORN PHOTOGRAPH'][i]});}
  for(let i=0;i<3;i++){const t=candidates[(i*23+31)%candidates.length];items.push({id:'fuse'+i,type:'fuse',x:t.x+.5,y:t.y+.5,found:false,label:'FUSE BOX'});}
  const spawn=mapLayout.join('').indexOf('S');
  state.game={cols,rows,walls,floor,items,player:{x:1.5,y:1.5,angle:0,speed:2.6,battery:100,flash:true},ghost:{x:cols-3.5,y:rows-3.5,awake:false,alert:0},keys:{},evidence:0,fuses:0,power:false,health:100,elapsed:0,finished:false,solo,seed,remote:{},hint:'Find evidence. Restore the power. Get out.',lastThreat:0,shake:0};
  state.screen='game'; renderGame(); syncAmbient(); requestAnimationFrame(gameFrame);
}
function renderGame(){app.innerHTML=`<div class="game-screen"><canvas id="game-canvas"></canvas><div class="game-vignette"></div><div class="hud-top"><div class="hud-brand"><span>A</span> AFTERHOURS <i>/</i> ST. AGNES</div><div class="hud-objective"><small>PRIMARY OBJECTIVE</small><b id="objective">RECOVER 3 EVIDENCE FILES</b></div><div class="hud-session"><span class="record-dot"></span> LIVE FEED <button id="exit-game">×</button></div></div><div class="hud-left"><div class="hud-stat"><span>BATTERY</span><div class="meter"><i id="battery-fill" style="width:100%"></i></div><b id="battery-text">100%</b></div><div class="hud-stat"><span>COMPOSURE</span><div class="meter sanity"><i id="sanity-fill" style="width:100%"></i></div><b id="sanity-text">100%</b></div></div><div class="hud-bottom"><div class="hint-box"><span class="hint-key">E</span><span id="hint-text">${state.game.hint}</span></div><div class="inventory"><div class="inventory-item"><b id="evidence-count">0 / 3</b><small>FILES</small></div><div class="inventory-item"><b id="fuse-count">0 / 3</b><small>FUSES</small></div></div><div class="controls-hint">WASD MOVE <i>·</i> SHIFT RUN <i>·</i> F LIGHT</div></div><div class="center-message" id="center-message"></div><div class="interaction-prompt" id="interaction-prompt"></div></div>`;
  $('#exit-game').onclick=()=>confirmExit();
  const canvas=$('#game-canvas');const ctx=canvas.getContext('2d');state.game.ctx=ctx;state.game.canvas=canvas;resizeCanvas();window.addEventListener('resize',resizeCanvas,{once:false});
  document.onkeydown=e=>{const key=e.key.toLowerCase();state.game.keys[key]=true;if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(key))e.preventDefault();if(key==='f')toggleFlash();if(key==='e')interact();if(key==='escape')confirmExit();};
  document.onkeyup=e=>{state.game.keys[e.key.toLowerCase()]=false;};
  showMessage('YOU SHOULDN’T HAVE COME BACK.',2500);
}
function resizeCanvas(){const c=$('#game-canvas');if(!c)return;c.width=window.innerWidth*devicePixelRatio;c.height=window.innerHeight*devicePixelRatio;c.style.width=window.innerWidth+'px';c.style.height=window.innerHeight+'px';state.game?.ctx?.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0);}
function gameFrame(time){if(state.screen!=='game'||!state.game)return;const g=state.game;const dt=Math.min(.04,(time-(state.lastFrame||time))/1000);state.lastFrame=time;updateGame(dt);drawGame();state.raf=requestAnimationFrame(gameFrame);}
function updateGame(dt){const g=state.game,p=g.player;if(g.finished)return;g.elapsed+=dt;const k=g.keys;let vx=(k.d||k.arrowright?1:0)-(k.a||k.arrowleft?1:0),vy=(k.s||k.arrowdown?1:0)-(k.w||k.arrowup?1:0);const len=Math.hypot(vx,vy)||1;vx/=len;vy/=len;const running=k.shift;const speed=running?3.9:2.6;const nx=p.x+vx*speed*dt,ny=p.y+vy*speed*dt;if(!isWall(nx,p.y))p.x=nx;if(!isWall(p.x,ny))p.y=ny;if(vx||vy)p.angle=Math.atan2(vy,vx);
  if(p.flash){p.battery=Math.max(0,p.battery-dt*(state.difficulty==='hard'?1.1:.7));if(p.battery===0)p.flash=false;}
  const ghost=g.ghost;const dist=Math.hypot(p.x-ghost.x,p.y-ghost.y);if(dist<7)ghost.awake=true;if(ghost.awake){const dx=p.x-ghost.x,dy=p.y-ghost.y,d=Math.hypot(dx,dy)||1;const chase=(dist<9?1:.48)*(state.difficulty==='hard'?1.22:1);const gx=ghost.x+dx/d*dt*1.05*chase,gy=ghost.y+dy/d*dt*1.05*chase;if(!isWall(gx,ghost.y))ghost.x=gx;if(!isWall(ghost.x,gy))ghost.y=gy;if(dist<1.05){g.health=Math.max(0,g.health-dt*(state.difficulty==='hard'?28:19));g.shake=5;}}
  if(g.health<=0){finishGame(false);return;}
  const nearby=nearestItem();$('#hint-text').textContent=nearby?`[E] ${nearby.label}`:(ghost.awake&&dist<5?'IT IS CLOSE. KEEP MOVING.':'Explore the ward. Listen carefully.');$('#interaction-prompt').textContent=nearby?'E  /  '+nearby.label:'';
  $('#battery-fill').style.width=p.battery+'%';$('#battery-text').textContent=Math.round(p.battery)+'%';$('#sanity-fill').style.width=g.health+'%';$('#sanity-text').textContent=Math.round(g.health)+'%';
  if(state.channel&&time-state.lastBroadcast>90){state.lastBroadcast=time;state.channel.send({type:'broadcast',event:'player',payload:{id:clientId,name:state.name,x:p.x,y:p.y,angle:p.angle}});}
}
function isWall(x,y){const g=state.game;return g.walls.some(w=>x>w.x-.18&&x<w.x+1.18&&y>w.y-.18&&y<w.y+1.18);}
function nearestItem(){const g=state.game;let best=null,dmin=1.15;for(const it of g.items){if(it.found)continue;const d=Math.hypot(g.player.x-it.x,g.player.y-it.y);if(d<dmin){dmin=d;best=it;}}return best;}
function interact(){const g=state.game;if(!g||g.finished)return;const it=nearestItem();if(!it){toast('NOTHING WITHIN REACH');return;}if(it.type==='evidence'){it.found=true;g.evidence++;state.channel?.send({type:'broadcast',event:'objective',payload:{itemId:it.id}});showMessage('EVIDENCE RECOVERED',1600);$('#evidence-count').textContent=`${g.evidence} / 3`;if(g.evidence>=3)$('#objective').textContent='RESTORE POWER / FIND THE EXIT';}
  else if(it.type==='fuse'){it.found=true;g.fuses++;state.channel?.send({type:'broadcast',event:'objective',payload:{itemId:it.id}});$('#fuse-count').textContent=`${g.fuses} / 3`;showMessage('FUSE ACQUIRED',1400);if(g.fuses===3){g.power=true;showMessage('POWER RESTORED. THE EXIT IS OPEN.',2600);}}
  else if(it.type==='exit'){if(g.evidence>=3&&g.power)finishGame(true);else showMessage('LOCKED. YOU ARE STILL MISSING SOMETHING.',1800);}}
function toggleFlash(){const p=state.game?.player;if(!p)return;if(p.battery<=0){toast('BATTERY DEPLETED');return;}p.flash=!p.flash;toast(p.flash?'FLASHLIGHT ON':'FLASHLIGHT OFF');}
function drawGame(){const g=state.game,ctx=g.ctx,w=window.innerWidth,h=window.innerHeight,p=g.player;ctx.clearRect(0,0,w,h);ctx.fillStyle='#080b0c';ctx.fillRect(0,0,w,h);const tile=Math.min(w/(g.cols*.72),h/(g.rows*.78));const ox=(w-g.cols*tile)/2-p.x*tile,oy=(h-g.rows*tile)/2-p.y*tile;g.offset={ox,oy,tile};
  for(const f of g.floor){const x=ox+f.x*tile,y=oy+f.y*tile;ctx.fillStyle=((f.x+f.y)%2?'#171a1a':'#191c1b');ctx.fillRect(x,y,tile+.5,tile+.5);ctx.strokeStyle='rgba(180,170,140,.035)';ctx.strokeRect(x,y,tile,tile);}
  for(const wall of g.walls){const x=ox+wall.x*tile,y=oy+wall.y*tile;ctx.fillStyle='#252728';ctx.fillRect(x,y,tile,tile);ctx.fillStyle='rgba(255,255,255,.035)';ctx.fillRect(x,y,tile,2);ctx.fillStyle='rgba(0,0,0,.35)';ctx.fillRect(x,y+tile-3,tile,3);}
  // scattered floor stains and institutional tile marks
  for(let i=0;i<24;i++){const x=ox+((i*37)%g.cols)*tile,y=oy+((i*19+3)%g.rows)*tile;ctx.fillStyle='rgba(93,20,20,.12)';ctx.beginPath();ctx.ellipse(x+tile*.5,y+tile*.5,tile*.1,tile*.04,i,.0,Math.PI*2);ctx.fill();}
  // objective markers
  for(const it of g.items){if(it.found)continue;const x=ox+it.x*tile,y=oy+it.y*tile;if(Math.hypot(p.x-it.x,p.y-it.y)>5.5)continue;ctx.fillStyle=it.type==='exit'?'#9b453f':it.type==='fuse'?'#d0a76e':'#d7c9a7';ctx.shadowBlur=15;ctx.shadowColor=ctx.fillStyle;ctx.beginPath();ctx.arc(x,y,tile*.12,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;}
  // ghost silhouette
  const gh=g.ghost,gd=Math.hypot(p.x-gh.x,p.y-gh.y);if(gh.awake&&gd<8){const x=ox+gh.x*tile,y=oy+gh.y*tile;ctx.save();ctx.globalAlpha=Math.max(.08,1-gd/11)*.65;ctx.fillStyle='#020303';ctx.shadowBlur=25;ctx.shadowColor='#9b1d1d';ctx.beginPath();ctx.ellipse(x,y,tile*.29,tile*.46,0,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.fillStyle='#b84b42';ctx.fillRect(x-tile*.14,y-tile*.14,tile*.07,tile*.045);ctx.fillRect(x+tile*.07,y-tile*.14,tile*.07,tile*.045);ctx.restore();}
  // teammates share the same floor coordinates through the realtime room channel
  if(state.room){for(const [id,peer] of state.peers){if(id===clientId||typeof peer.x!=='number')continue;const rx=ox+peer.x*tile,ry=oy+peer.y*tile;ctx.save();ctx.globalAlpha=.9;ctx.fillStyle='#8eb0a0';ctx.shadowBlur=14;ctx.shadowColor='#8eb0a0';ctx.beginPath();ctx.arc(rx,ry,tile*.15,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.fillStyle='#c9d5c9';ctx.font=`${Math.max(8,tile*.2)}px DM Mono`;ctx.textAlign='center';ctx.fillText(peer.name||'CREW',rx,ry-tile*.35);ctx.restore();}}
  // player
  const px=w/2,py=h/2;ctx.save();ctx.translate(px,py);ctx.rotate(p.angle);ctx.fillStyle='#e3d6b9';ctx.shadowBlur=15;ctx.shadowColor='#e3d6b9';ctx.beginPath();ctx.arc(0,0,tile*.16,0,Math.PI*2);ctx.fill();ctx.fillStyle='#eee';ctx.fillRect(tile*.04,-tile*.06,tile*.22,tile*.12);ctx.restore();
  // Draw darkness on a separate layer so the flashlight reveals the world instead of erasing it.
  if(!g.darkCanvas){g.darkCanvas=document.createElement('canvas');g.darkCtx=g.darkCanvas.getContext('2d');}
  if(g.darkCanvas.width!==w||g.darkCanvas.height!==h){g.darkCanvas.width=w;g.darkCanvas.height=h;}
  const dc=g.darkCtx;dc.clearRect(0,0,w,h);dc.fillStyle='rgba(0,0,0,.94)';dc.fillRect(0,0,w,h);dc.globalCompositeOperation='destination-out';
  const radius=p.flash?tile*4.5:tile*.9;const beam=dc.createRadialGradient(px,py,8,px,py,radius);beam.addColorStop(0,'rgba(0,0,0,.98)');beam.addColorStop(.7,'rgba(0,0,0,.52)');beam.addColorStop(1,'rgba(0,0,0,0)');
  if(p.flash){dc.fillStyle=beam;dc.beginPath();dc.moveTo(px,py);dc.arc(px,py,radius,p.angle-.62,p.angle+.62);dc.closePath();dc.fill();}
  const ambient=dc.createRadialGradient(px,py,0,px,py,tile*1.05);ambient.addColorStop(0,'rgba(0,0,0,.85)');ambient.addColorStop(1,'rgba(0,0,0,0)');dc.fillStyle=ambient;dc.beginPath();dc.arc(px,py,tile*1.05,0,Math.PI*2);dc.fill();dc.globalCompositeOperation='source-over';ctx.drawImage(g.darkCanvas,0,0,w,h);
  // HUD scanline overlay
  ctx.fillStyle='rgba(255,255,255,.018)';for(let y=0;y<h;y+=4)ctx.fillRect(0,y,w,1);
  if(g.shake>0){g.shake=Math.max(0,g.shake-.18);document.querySelector('.game-screen').style.transform=`translate(${(Math.random()-.5)*g.shake}px,${(Math.random()-.5)*g.shake}px)`;}else document.querySelector('.game-screen').style.transform='';
}
function showMessage(msg,duration=2000){const el=$('#center-message');if(!el)return;el.textContent=msg;el.classList.add('show');clearTimeout(state.messageTimer);state.messageTimer=setTimeout(()=>el.classList.remove('show'),duration);}
function finishGame(win){const g=state.game;if(g.finished)return;g.finished=true;cancelAnimationFrame(state.raf);state.screen='result';syncAmbient();app.innerHTML=`<div class="result-screen ${win?'win':'loss'}"><div class="film-grain"></div><div class="result-content"><div class="eyebrow"><span class="eyebrow-line"></span> INCIDENT REPORT / ${win?'SURVIVOR':'FATALITY'}</div><h1>${win?'YOU MADE<br><em>IT OUT.</em>':'THE NIGHT<br><em>KEPT YOU.</em>'}</h1><p>${win?'The evidence is secured. The doors are open. But something followed you home.':'The facility has claimed another name. The night shift continues.'}</p><div class="result-stats"><div><b>${g.evidence}</b><span>FILES</span></div><div><b>${g.fuses}</b><span>FUSES</span></div><div><b>${Math.floor(g.elapsed/60).toString().padStart(2,'0')}:${Math.floor(g.elapsed%60).toString().padStart(2,'0')}</b><span>TIME</span></div></div><button class="btn btn-primary" id="again-btn">RETURN TO LOBBY ↗</button></div></div>`;$('#again-btn').onclick=()=>{state.lastFrame=0;if(state.room)leaveRoom();else renderLobby();};document.onkeydown=null;document.onkeyup=null;}
function confirmExit(){modal(`<div class="modal-kicker">ABORT INVESTIGATION / 003</div><h2>LEAVE THEM<br>BEHIND?</h2><p class="modal-copy">Progress from this investigation will be lost.</p><div class="modal-actions"><button class="btn btn-ghost" id="stay-btn">STAY</button><button class="btn btn-primary" id="leave-btn">LEAVE FACILITY</button></div>`);$('#stay-btn').onclick=closeModal;$('#leave-btn').onclick=()=>{closeModal();cancelAnimationFrame(state.raf);document.onkeydown=null;document.onkeyup=null;state.lastFrame=0;if(state.room)leaveRoom();else renderLobby();};}
function modal(content){closeModal();const el=document.createElement('div');el.className='modal-backdrop';el.id='modal';el.innerHTML=`<div class="modal-card"><button class="modal-x" id="modal-x">×</button>${content}</div>`;app.appendChild(el);$('#modal-x').onclick=closeModal;el.addEventListener('click',e=>{if(e.target===el)closeModal();});}
function closeModal(){$('#modal')?.remove();}
function toast(msg){let t=$('#toast');if(!t){t=document.createElement('div');t.id='toast';t.className='toast';app.appendChild(t);}t.textContent=msg;t.classList.add('visible');clearTimeout(state.toastTimer);state.toastTimer=setTimeout(()=>t.classList.remove('visible'),1900);}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
renderTitle();