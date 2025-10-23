const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const W = canvas.width, H = canvas.height;
const paddle = {w:120, h:14, x: (W-120)/2, y: H-60, speed:7};
const ball = {r:8, x: W/2, y: paddle.y - 10, vx:0, vy:0, stuck:true};
let bricks = [];
const rowsBase = 5; const cols = 12;
let score = 0, lives = 3, level = 1;
let paused = false;
let soundEnabled = true;
const difficultySlider = document.getElementById('difficulty');

const scoreEl = document.getElementById('score');
const livesEl = document.getElementById('lives');
const levelEl = document.getElementById('level');
const btnLaunch = document.getElementById('btnLaunch');
const btnReset = document.getElementById('btnReset');
const btnSound = document.getElementById('btnSound');

const AudioContext = window.AudioContext || window.webkitAudioContext;
let audioCtx = AudioContext ? new AudioContext() : null;
if(audioCtx && audioCtx.state === 'suspended'){
  const resume = () => { audioCtx.resume().catch(()=>{}); window.removeEventListener('pointerdown', resume); window.removeEventListener('keydown', resume); };
  window.addEventListener('pointerdown', resume);
  window.addEventListener('keydown', resume);
}

// Simple sound helpers
function playTone(freq=440, dur=0.12, type='sine', volume=0.04){
  if(!audioCtx || !soundEnabled) return;
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.value = 0.0001;
  o.connect(g); g.connect(audioCtx.destination);
  const now = audioCtx.currentTime;
  g.gain.exponentialRampToValueAtTime(volume, now + 0.01);
  o.start(now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  o.stop(now + dur + 0.02);
}

function playHit(){ playTone(750,0.06,'square',0.045); }
function playBrick(){ playTone(520,0.10,'sawtooth',0.05); }
function playLife(){ playTone(220,0.18,'triangle',0.06); }
function playWin(){ playTone(900,0.4,'sine',0.06); }

// Setup bricks
function buildBricks(level=1){
  bricks = [];
  const rows = rowsBase + Math.floor(level/2);
  const padding = 8;
  const offsetTop = 60;
  const brickWidth = Math.floor((W - (cols+1)*padding) / cols);
  const brickHeight = 20;
  for(let r=0;r<rows;r++){
    for(let c=0;c<cols;c++){
      const x = padding + c*(brickWidth + padding);
      const y = offsetTop + r*(brickHeight + padding);
      // Some bricks golden every few positions
      const special = (r + c + level) % 13 === 0;
      const hits = special ? 2 : 1;
      bricks.push({x,y,w:brickWidth,h:brickHeight,alive:true,special,hits});
    }
  }
}

// Reset ball on paddle
function stickBall(){
  ball.stuck = true;
  ball.vx = 0; ball.vy = 0;
  ball.x = paddle.x + paddle.w/2;
  ball.y = paddle.y - ball.r - 2;
}

// Launch ball
function launchBall(){
  if(!ball.stuck) return;
  const angle = (Math.random()*Math.PI/3) + Math.PI/6; // 30-90 deg
  const speed = 5 * parseFloat(difficultySlider.value);
  ball.vx = speed * Math.cos(angle) * (Math.random()<0.5?-1:1);
  ball.vy = -Math.abs(speed * Math.sin(angle));
  ball.stuck = false;
  if(soundEnabled) playTone(660,0.08,'square',0.05);
}

// Update UI
function updateUI(){ scoreEl.textContent = score; livesEl.textContent = lives; levelEl.textContent = level; }

// Controls
const keys = {};
window.addEventListener('keydown', e=>{
  keys[e.key.toLowerCase()] = true;
  if(e.key === ' '){ launchBall(); }
  if(e.key === 'p' || e.key === 'P'){ paused = !paused; }
  if(e.key === 'r' || e.key === 'R'){ resetGame(); }
  if(audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(()=>{});
});
window.addEventListener('keyup', e=>{ keys[e.key.toLowerCase()] = false; });

// Touch support: move paddle by touch
canvas.addEventListener('touchstart', e=>{
  const t = e.touches[0];
  const rect = canvas.getBoundingClientRect();
  const x = t.clientX - rect.left;
  paddle.x = Math.max(0, Math.min(W - paddle.w, x - paddle.w/2));
  stickBall();
}, {passive:true});
canvas.addEventListener('touchmove', e=>{
  const t = e.touches[0];
  const rect = canvas.getBoundingClientRect();
  const x = t.clientX - rect.left;
  paddle.x = Math.max(0, Math.min(W - paddle.w, x - paddle.w/2));
  if(ball.stuck) stickBall();
}, {passive:true});

// Game logic
function resetLevel(){
  buildBricks(level);
  stickBall();
}

function resetGame(){
  score = 0; lives = 3; level = 1;
  updateUI();
  resetLevel();
  if(soundEnabled) playTone(330,0.08,'square',0.05);
}

function nextLevel(){
  level++;
  resetLevel();
  if(soundEnabled) playWin();
}

function rectsCollide(a,b){
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function update(){
  if(paused) return;
  // paddle movement
  if(keys['arrowleft'] || keys['a']) paddle.x -= paddle.speed;
  if(keys['arrowright'] || keys['d']) paddle.x += paddle.speed;
  paddle.x = Math.max(0, Math.min(W - paddle.w, paddle.x));

  // ball on paddle?
  if(ball.stuck){
    ball.x = paddle.x + paddle.w/2;
    ball.y = paddle.y - ball.r - 2;
    return;
  }

  // move ball
  ball.x += ball.vx; ball.y += ball.vy;

  // wall collisions
  if(ball.x - ball.r < 0){ ball.x = ball.r; ball.vx *= -1; if(soundEnabled) playHit(); }
  if(ball.x + ball.r > W){ ball.x = W - ball.r; ball.vx *= -1; if(soundEnabled) playHit(); }
  if(ball.y - ball.r < 0){ ball.y = ball.r; ball.vy *= -1; if(soundEnabled) playHit(); }

  // paddle collision
  const paddleRect = {x: paddle.x, y: paddle.y, w: paddle.w, h: paddle.h};
  const ballRect = {x: ball.x - ball.r, y: ball.y - ball.r, w: ball.r*2, h: ball.r*2};
  if(rectsCollide(ballRect, paddleRect) && ball.vy > 0){
    // compute hit relative
    const hitPos = (ball.x - (paddle.x + paddle.w/2)) / (paddle.w/2); // -1..1
    const angle = hitPos * (Math.PI/3); // -60..60 deg
    const speed = Math.hypot(ball.vx, ball.vy) * 1.02;
    ball.vx = speed * Math.sin(angle);
    ball.vy = -Math.abs(speed * Math.cos(angle));
    ball.y = paddle.y - ball.r - 1;
    if(soundEnabled) playTone(720,0.05,'square',0.05);
  }

  // bricks collision
  for(let i=0;i<bricks.length;i++){
    const b = bricks[i];
    if(!b.alive) continue;
    const rect = {x:b.x, y:b.y, w:b.w, h:b.h};
    if(rectsCollide(ballRect, rect)){
      // simple collision response: invert vy or vx depending on side
      // compute center differences
      const overlapX = (ball.x) - (b.x + b.w/2);
      const overlapY = (ball.y) - (b.y + b.h/2);
      if(Math.abs(overlapX) > Math.abs(overlapY)){
        ball.vx *= -1;
      } else {
        ball.vy *= -1;
      }

      b.hits--;
      if(b.hits <= 0){ b.alive = false; score += (b.special ? 150 : 50); if(soundEnabled) playBrick(); }
      else { score += (b.special ? 75 : 25); if(soundEnabled) playHit(); }
      updateUI();
      break; // only one brick per frame
    }
  }

  // check falling below
  if(ball.y - ball.r > H){
    lives--;
    updateUI();
    if(soundEnabled) playLife();
    if(lives <= 0){
      // game over -> reset
      paused = true;
      setTimeout(()=>{ alert('Game Over — Reiniciando nivel.'); resetGame(); paused = false; }, 80);
    } else {
      stickBall();
    }
  }

  // check level cleared
  const anyAlive = bricks.some(b=>b.alive);
  if(!anyAlive){
    // increase difficulty slightly
    setTimeout(()=>{ nextLevel(); updateUI(); }, 250);
  }

  // cap speeds to avoid runaway
  const maxSpeed = 12 * parseFloat(difficultySlider.value);
  if(Math.abs(ball.vx) > maxSpeed) ball.vx = Math.sign(ball.vx) * maxSpeed;
  if(Math.abs(ball.vy) > maxSpeed) ball.vy = Math.sign(ball.vy) * maxSpeed;
}

// Draw
function drawGrid(){
  ctx.strokeStyle = 'rgba(255,255,255,0.03)';
  for(let x=0;x<W;x+=28){ ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,H); ctx.stroke(); }
}

function draw(){
  ctx.clearRect(0,0,W,H);

  // background
  const g = ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,'rgba(3,6,20,0.95)'); g.addColorStop(1,'rgba(0,1,6,0.95)');
  ctx.fillStyle = g; ctx.fillRect(0,0,W,H);

  drawGrid();

  // draw bricks
  for(const b of bricks){
    if(!b.alive) continue;
    if(b.special){
      ctx.fillStyle = 'linear-gradient(90deg, #ffd600, #ffb84d)'; // not used, fallback below
      ctx.fillStyle = '#ffcf6b';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      // shine
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(b.x+2, b.y+2, Math.max(8, b.w/3), 4);
    } else {
      ctx.fillStyle = '#39ff14';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.strokeRect(b.x, b.y, b.w, b.h);
    }
  }

  // paddle
  ctx.fillStyle = '#39ff14';
  roundRect(ctx, paddle.x, paddle.y, paddle.w, paddle.h, 8, true);

  // ball
  ctx.beginPath(); ctx.fillStyle = '#ffd600'; ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI*2); ctx.fill();

  // HUD small
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.font = '14px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('Score: ' + score, 12, 22);
  ctx.textAlign = 'right';
  ctx.fillText('Level: ' + level, W-12, 22);
}

function roundRect(ctx,x,y,w,h,r,fill){
  ctx.beginPath(); ctx.moveTo(x+r,y);
  ctx.arcTo(x+w,y,x+w,y+h,r);
  ctx.arcTo(x+w,y+h,x,y+h,r);
  ctx.arcTo(x,y+h,x,y,r);
  ctx.arcTo(x,y,x+w,y,r);
  ctx.closePath(); if(fill) ctx.fill(); else ctx.stroke();
}

function loop(){
  update();
  draw();
  requestAnimationFrame(loop);
}

// Buttons
btnLaunch.addEventListener('click', ()=>{ launchBall(); });
btnReset.addEventListener('click', ()=>{ resetGame(); });
btnSound.addEventListener('click', ()=>{
  soundEnabled = !soundEnabled;
  btnSound.textContent = 'Sonidos: ' + (soundEnabled ? 'ON' : 'OFF');
  if(!soundEnabled && audioCtx && audioCtx.state !== 'suspended') audioCtx.suspend().catch(()=>{});
  else if(audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(()=>{});
});

// Init
buildBricks(level);
stickBall();
updateUI();
loop();