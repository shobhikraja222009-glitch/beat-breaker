// Get canvas and UI elements
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const startScreen = document.getElementById("startScreen");
const startButton = document.getElementById("startButton");
const scoreValue = document.getElementById("scoreValue");
const timerValue = document.getElementById("timerValue");
const levelValue = document.getElementById("levelValue");

// Basic game state ("menu" or "started")
let gameState = "menu";

// Placeholder HUD values (gameplay logic will update these later)
const stats = {
  score: 0,
  elapsedSeconds: 0,
  level: 1,
};

// Centered 2D game arena dimensions
const arena = {
  x: 60,
  y: 44,
  width: 680,
  height: 512,
  radius: 22,
  centerX: canvas.width / 2,
  centerY: canvas.height / 2,
};

// Neon circular player centered in the arena
const player = {
  x: arena.centerX,
  y: arena.centerY,
  vx: 0,
  vy: 0,
  radius: 22,
  angle: -Math.PI / 2, // Start facing up
  angularVelocity: 0,
  orbitAngle: 0,
  moveSpeed: 310, // Pixels per second
  acceleration: 1800,
  friction: 10,
  turnSpeed: 4.4, // Radians per second
  turnAccel: 26,
  turnFriction: 11,
  attackCooldown: 0,
  attackCooldownDuration: 0.22,
  attackFlash: 0,
  attackScale: 0,
  recoilDistance: 7,
  trail: [],
  trailTimer: 0,
};

// Visual effects for player attacks (clipped inside the arena)
const attackSlashes = [];
const attackRings = [];
const attackParticles = [];

// Keyboard input state
const keys = {
  up: false,
  down: false,
  left: false,
  right: false,
  rotateLeft: false,
  rotateRight: false,
  attack: false,
};

// Visual beat pulse settings (100 BPM = 600 ms per beat)
const BEAT_INTERVAL_MS = 600;
let beatPulse = 0;
let lastTimestamp = 0;
let arenaFlash = 0;

// Decorative background stars for a futuristic depth feel
const bgStars = Array.from({ length: 42 }, (_, index) => {
  const x = (index * 197 + 43) % canvas.width;
  const y = (index * 131 + 29) % canvas.height;
  const radius = index % 5 === 0 ? 1.8 : 1.1;
  const alpha = 0.2 + (index % 4) * 0.12;
  return { x, y, radius, alpha };
});

// Helper to trace a rounded rectangle path
function traceRoundedRect(x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

// Format seconds as MM:SS
function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return (
    String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0")
  );
}

// Update the Score, Timer and Level HUD text
function updateHUD() {
  scoreValue.textContent = stats.score;
  timerValue.textContent = formatTime(stats.elapsedSeconds);
  levelValue.textContent = stats.level;
}

// Draw the dark futuristic background
function drawBackground() {
  const { width, height } = canvas;

  // Deep radial space gradient
  const gradient = ctx.createRadialGradient(
    width / 2,
    height / 2,
    40,
    width / 2,
    height / 2,
    width * 0.72
  );
  gradient.addColorStop(0, "#190e44");
  gradient.addColorStop(0.55, "#0a0720");
  gradient.addColorStop(1, "#04020c");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  // Outer futuristic dot/line grid
  const gridSize = 40;
  ctx.save();
  ctx.strokeStyle = "rgba(0, 240, 255, 0.06)";
  ctx.lineWidth = 1;

  for (let x = 0; x <= width; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  for (let y = 0; y <= height; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Faint ambient stars
  for (const star of bgStars) {
    ctx.fillStyle = `rgba(180, 235, 255, ${star.alpha})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Draw the centered 2D game arena
function drawArena() {
  const { x, y, width, height, radius, centerX, centerY } = arena;

  ctx.save();

  // Soft glowing arena floor
  traceRoundedRect(x, y, width, height, radius);
  const floorGradient = ctx.createRadialGradient(
    centerX,
    centerY,
    24,
    centerX,
    centerY,
    width * 0.56
  );
  floorGradient.addColorStop(0, `rgba(26, 16, 68, ${0.88 + beatPulse * 0.08})`);
  floorGradient.addColorStop(1, "rgba(7, 5, 22, 0.92)");
  ctx.fillStyle = floorGradient;
  ctx.fill();

  // Clip interior grid and rings to the arena shape
  ctx.save();
  traceRoundedRect(x, y, width, height, radius);
  ctx.clip();

  // Inner arena grid
  const step = 48;
  ctx.strokeStyle = "rgba(0, 240, 255, 0.11)";
  ctx.lineWidth = 1;
  for (let gx = x; gx <= x + width; gx += step) {
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.lineTo(gx, y + height);
    ctx.stroke();
  }
  for (let gy = y; gy <= y + height; gy += step) {
    ctx.beginPath();
    ctx.moveTo(x, gy);
    ctx.lineTo(x + width, gy);
    ctx.stroke();
  }

  // Subtle center crosshair guides
  ctx.strokeStyle = "rgba(139, 92, 246, 0.25)";
  ctx.beginPath();
  ctx.moveTo(centerX, y);
  ctx.lineTo(centerX, y + height);
  ctx.moveTo(x, centerY);
  ctx.lineTo(x + width, centerY);
  ctx.stroke();

  // Concentric radar/beat rings
  const ringRadii = [78, 150, 224];
  ringRadii.forEach((ringRadius, i) => {
    ctx.beginPath();
    ctx.arc(centerX, centerY, ringRadius + beatPulse * (4 + i * 2), 0, Math.PI * 2);
    ctx.strokeStyle =
      i === 0
        ? `rgba(255, 42, 133, ${0.24 + beatPulse * 0.35})`
        : `rgba(0, 240, 255, ${0.14 + beatPulse * 0.12})`;
    ctx.lineWidth = i === 0 ? 2 : 1;
    ctx.stroke();
  });
  ctx.restore();

  // Glowing neon arena border
  traceRoundedRect(x, y, width, height, radius);
  const borderGlow = beatPulse * 0.25 + arenaFlash * 0.25;
  ctx.strokeStyle =
    arenaFlash > 0.1
      ? `rgba(255, 120, 200, ${0.7 + borderGlow * 0.5})`
      : `rgba(0, 240, 255, ${0.65 + beatPulse * 0.25})`;
  ctx.lineWidth = 2.5 + arenaFlash * 1;
  ctx.shadowColor = arenaFlash > 0.1 ? "#ff2a85" : "#00f0ff";
  ctx.shadowBlur = 14 + beatPulse * 10 + arenaFlash * 12;
  ctx.stroke();

  // Corner accent brackets
  const corner = 24;
  ctx.strokeStyle = "#ff2a85";
  ctx.lineWidth = 3;
  ctx.shadowColor = "#ff2a85";
  ctx.shadowBlur = 10;
  ctx.beginPath();
  // Top-left
  ctx.moveTo(x - 6, y + corner);
  ctx.lineTo(x - 6, y - 6);
  ctx.lineTo(x + corner, y - 6);
  // Top-right
  ctx.moveTo(x + width - corner, y - 6);
  ctx.lineTo(x + width + 6, y - 6);
  ctx.lineTo(x + width + 6, y + corner);
  // Bottom-left
  ctx.moveTo(x - 6, y + height - corner);
  ctx.lineTo(x - 6, y + height + 6);
  ctx.lineTo(x + corner, y + height + 6);
  // Bottom-right
  ctx.moveTo(x + width - corner, y + height + 6);
  ctx.lineTo(x + width + 6, y + height + 6);
  ctx.lineTo(x + width + 6, y + height - corner);
  ctx.stroke();

  ctx.restore();
}

// Trigger a neon attack visual effect in the direction the player is aiming
function triggerAttack() {
  if (player.attackCooldown > 0) return;

  player.attackCooldown = player.attackCooldownDuration;
  player.attackFlash = 1;
  player.attackScale = 1;
  arenaFlash = 0.7;

  const dirX = Math.cos(player.angle);
  const dirY = Math.sin(player.angle);

  // Subtle recoil kickback opposite the aim direction
  player.vx -= dirX * player.recoilDistance * 22;
  player.vy -= dirY * player.recoilDistance * 22;

  // Sweeping energy slash arc
  attackSlashes.push({
    x: player.x + dirX * (player.radius + 8),
    y: player.y + dirY * (player.radius + 8),
    angle: player.angle,
    radius: player.radius + 14,
    spread: 1.05,
    age: 0,
    duration: 0.26,
  });

  // Expanding shockwave ring from the player center
  attackRings.push({
    x: player.x,
    y: player.y,
    radius: player.radius + 6,
    maxRadius: player.radius + 88,
    age: 0,
    duration: 0.34,
  });

  // Directional neon sparks
  const sparkCount = 14;
  for (let i = 0; i < sparkCount; i++) {
    const spreadOffset = (Math.random() - 0.5) * 0.95;
    const sparkAngle = player.angle + spreadOffset;
    const speed = 170 + Math.random() * 230;
    attackParticles.push({
      x: player.x + Math.cos(sparkAngle) * (player.radius + 12),
      y: player.y + Math.sin(sparkAngle) * (player.radius + 12),
      vx: Math.cos(sparkAngle) * speed,
      vy: Math.sin(sparkAngle) * speed,
      size: 2.2 + Math.random() * 3.2,
      color: i % 2 === 0 ? "#00f0ff" : "#ff2a85",
      age: 0,
      duration: 0.24 + Math.random() * 0.2,
    });
  }
}

// Keep the player and outer rings safely inside the centered arena
function keepPlayerInArena() {
  const innerMargin = player.radius + 15;
  const minX = arena.x + innerMargin;
  const maxX = arena.x + arena.width - innerMargin;
  const minY = arena.y + innerMargin;
  const maxY = arena.y + arena.height - innerMargin;

  if (player.x < minX) {
    player.x = minX;
    if (player.vx < 0) player.vx = 0;
  } else if (player.x > maxX) {
    player.x = maxX;
    if (player.vx > 0) player.vx = 0;
  }

  if (player.y < minY) {
    player.y = minY;
    if (player.vy < 0) player.vy = 0;
  } else if (player.y > maxY) {
    player.y = maxY;
    if (player.vy > 0) player.vy = 0;
  }
}

// Update player animations, rotation, movement and attacks
function updatePlayer(dt) {
  // Always keep idle orbital ring animation smoothly spinning
  const speedRatio = Math.min(
    1,
    Math.hypot(player.vx, player.vy) / player.moveSpeed
  );
  player.orbitAngle += dt * (1.2 + speedRatio * 2.2 + player.attackFlash * 4);

  // Smoothly decay attack feedback animations
  player.attackCooldown = Math.max(0, player.attackCooldown - dt);
  player.attackFlash = Math.max(0, player.attackFlash - dt * 4.5);
  player.attackScale = Math.max(0, player.attackScale - dt * 6);
  arenaFlash = Math.max(0, arenaFlash - dt * 3.8);

  if (gameState !== "started") return;

  // Rotation / aiming input (ArrowLeft/ArrowRight or Q/E)
  let turnInput = 0;
  if (keys.rotateLeft) turnInput -= 1;
  if (keys.rotateRight) turnInput += 1;

  if (turnInput !== 0) {
    player.angularVelocity += turnInput * player.turnAccel * dt;
    player.angularVelocity = Math.max(
      -player.turnSpeed,
      Math.min(player.turnSpeed, player.angularVelocity)
    );
  } else {
    player.angularVelocity *= Math.exp(-player.turnFriction * dt);
    if (Math.abs(player.angularVelocity) < 0.01) {
      player.angularVelocity = 0;
    }
  }
  player.angle += player.angularVelocity * dt;

  // Movement input (WASD)
  let moveX = 0;
  let moveY = 0;
  if (keys.left) moveX -= 1;
  if (keys.right) moveX += 1;
  if (keys.up) moveY -= 1;
  if (keys.down) moveY += 1;

  // Normalize diagonal input so diagonal movement isn't faster
  if (moveX !== 0 && moveY !== 0) {
    const length = Math.hypot(moveX, moveY);
    moveX /= length;
    moveY /= length;
  }

  if (moveX !== 0 || moveY !== 0) {
    player.vx += moveX * player.acceleration * dt;
    player.vy += moveY * player.acceleration * dt;
  } else {
    const damping = Math.exp(-player.friction * dt);
    player.vx *= damping;
    player.vy *= damping;
    if (Math.abs(player.vx) < 1) player.vx = 0;
    if (Math.abs(player.vy) < 1) player.vy = 0;
  }

  // Clamp velocity to max move speed (with brief extra allowance for recoil)
  const maxAllowedSpeed = player.moveSpeed + player.attackFlash * 120;
  const currentSpeed = Math.hypot(player.vx, player.vy);
  if (currentSpeed > maxAllowedSpeed) {
    const scale = maxAllowedSpeed / currentSpeed;
    player.vx *= scale;
    player.vy *= scale;
  }

  // Apply movement and enforce arena boundaries
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  keepPlayerInArena();

  // Trigger attack while Space is pressed (respects cooldown)
  if (keys.attack) {
    triggerAttack();
  }

  // Record subtle neon trail points while moving
  player.trailTimer += dt;
  if (currentSpeed > 35 && player.trailTimer >= 0.025) {
    player.trailTimer = 0;
    player.trail.push({
      x: player.x,
      y: player.y,
      radius: player.radius * 0.72,
      life: 1,
    });
    if (player.trail.length > 10) {
      player.trail.shift();
    }
  }
}

// Update active visual effects and trails
function updateEffects(dt) {
  for (let i = player.trail.length - 1; i >= 0; i--) {
    player.trail[i].life -= dt * 4.5;
    if (player.trail[i].life <= 0) {
      player.trail.splice(i, 1);
    }
  }

  for (let i = attackSlashes.length - 1; i >= 0; i--) {
    const slash = attackSlashes[i];
    slash.age += dt;
    slash.radius += dt * 360;
    if (slash.age >= slash.duration) {
      attackSlashes.splice(i, 1);
    }
  }

  for (let i = attackRings.length - 1; i >= 0; i--) {
    const ring = attackRings[i];
    ring.age += dt;
    const progress = ring.age / ring.duration;
    ring.radius = player.radius + 6 + (ring.maxRadius - player.radius - 6) * (1 - Math.pow(1 - progress, 3));
    if (ring.age >= ring.duration) {
      attackRings.splice(i, 1);
    }
  }

  for (let i = attackParticles.length - 1; i >= 0; i--) {
    const p = attackParticles[i];
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const drag = Math.exp(-5 * dt);
    p.vx *= drag;
    p.vy *= drag;
    if (p.age >= p.duration) {
      attackParticles.splice(i, 1);
    }
  }
}

// Draw player motion trail and attack effects clipped inside the arena
function drawEffects() {
  ctx.save();
  traceRoundedRect(arena.x, arena.y, arena.width, arena.height, arena.radius);
  ctx.clip();

  // Motion trail afterimages
  for (const point of player.trail) {
    ctx.beginPath();
    ctx.arc(point.x, point.y, point.radius * point.life, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(0, 240, 255, ${point.life * 0.22})`;
    ctx.fill();
  }

  // Expanding shockwave rings
  for (const ring of attackRings) {
    const life = 1 - ring.age / ring.duration;
    ctx.save();
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 42, 133, ${life * 0.7})`;
    ctx.lineWidth = 3 * life;
    ctx.shadowColor = "#ff2a85";
    ctx.shadowBlur = 14 * life;
    ctx.stroke();
    ctx.restore();
  }

  // Sweeping energy slash waves
  for (const slash of attackSlashes) {
    const life = 1 - slash.age / slash.duration;
    const startAngle = slash.angle - slash.spread / 2;
    const endAngle = slash.angle + slash.spread / 2;

    ctx.save();
    // Outer magenta glow arc
    ctx.beginPath();
    ctx.arc(slash.x, slash.y, slash.radius, startAngle, endAngle);
    ctx.strokeStyle = `rgba(255, 42, 133, ${life * 0.9})`;
    ctx.lineWidth = 10 * life;
    ctx.lineCap = "round";
    ctx.shadowColor = "#ff2a85";
    ctx.shadowBlur = 22 * life;
    ctx.stroke();

    // Crisp bright cyan/white leading edge
    ctx.beginPath();
    ctx.arc(slash.x, slash.y, slash.radius + 2, startAngle + 0.08, endAngle - 0.08);
    ctx.strokeStyle = `rgba(232, 253, 255, ${life})`;
    ctx.lineWidth = 3.5 * life;
    ctx.shadowColor = "#00f0ff";
    ctx.shadowBlur = 16 * life;
    ctx.stroke();
    ctx.restore();
  }

  // Neon spark particles
  for (const p of attackParticles) {
    const life = 1 - p.age / p.duration;
    ctx.save();
    ctx.globalAlpha = life;
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * life, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

// Draw the neon circular player in the center of the arena
function drawPlayer() {
  const { x, y, radius, angle, orbitAngle, attackFlash, attackScale } = player;
  const animatedRadius = radius + beatPulse * 1.8 + attackScale * 4.5;
  const glowRadius = animatedRadius + 10 + beatPulse * 6 + attackFlash * 10;

  ctx.save();

  // Outer pulsing aura
  const aura = ctx.createRadialGradient(
    x,
    y,
    animatedRadius * 0.4,
    x,
    y,
    glowRadius * 1.65
  );
  aura.addColorStop(
    0,
    attackFlash > 0.1
      ? `rgba(255, 110, 199, ${0.45 + attackFlash * 0.35})`
      : `rgba(0, 240, 255, ${0.42 + beatPulse * 0.25})`
  );
  aura.addColorStop(0.55, `rgba(255, 42, 133, ${0.18 + beatPulse * 0.12})`);
  aura.addColorStop(1, "rgba(0, 240, 255, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(x, y, glowRadius * 1.65, 0, Math.PI * 2);
  ctx.fill();

  // Counter-rotating segmented orbital rings
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(orbitAngle);
  ctx.strokeStyle = `rgba(255, 42, 133, ${0.78 + attackFlash * 0.22})`;
  ctx.lineWidth = 2.2;
  ctx.shadowColor = "#ff2a85";
  ctx.shadowBlur = 12;
  for (let i = 0; i < 3; i++) {
    const start = i * ((Math.PI * 2) / 3);
    ctx.beginPath();
    ctx.arc(0, 0, animatedRadius + 8 + beatPulse * 2, start, start + 1.05);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-orbitAngle * 1.4);
  ctx.strokeStyle = "rgba(0, 240, 255, 0.55)";
  ctx.lineWidth = 1.5;
  ctx.shadowColor = "#00f0ff";
  ctx.shadowBlur = 8;
  for (let i = 0; i < 2; i++) {
    const start = i * Math.PI;
    ctx.beginPath();
    ctx.arc(0, 0, animatedRadius + 13, start, start + 1.15);
    ctx.stroke();
  }
  ctx.restore();

  // Directional aim line and glowing neon pointer chevron
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Faint forward aim ray
  ctx.beginPath();
  ctx.moveTo(animatedRadius + 18, 0);
  ctx.lineTo(animatedRadius + 46 + attackFlash * 10, 0);
  ctx.strokeStyle = `rgba(0, 240, 255, ${0.35 + attackFlash * 0.45})`;
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Aim pointer chevron
  const tipX = animatedRadius + 24 + attackFlash * 5;
  ctx.beginPath();
  ctx.moveTo(tipX, 0);
  ctx.lineTo(tipX - 11, -7.5);
  ctx.lineTo(tipX - 7, 0);
  ctx.lineTo(tipX - 11, 7.5);
  ctx.closePath();
  ctx.fillStyle = attackFlash > 0.2 ? "#ffffff" : "#00f0ff";
  ctx.shadowColor = attackFlash > 0.2 ? "#ff2a85" : "#00f0ff";
  ctx.shadowBlur = 14 + attackFlash * 12;
  ctx.fill();
  ctx.restore();

  // Main neon player body
  const bodyGradient = ctx.createRadialGradient(
    x - 5,
    y - 5,
    3,
    x,
    y,
    animatedRadius
  );
  if (attackFlash > 0.2) {
    bodyGradient.addColorStop(0, "#ffffff");
    bodyGradient.addColorStop(0.5, "#ff7acb");
    bodyGradient.addColorStop(1, "#ff2a85");
  } else {
    bodyGradient.addColorStop(0, "#ffffff");
    bodyGradient.addColorStop(0.45, "#00f0ff");
    bodyGradient.addColorStop(1, "#0077ff");
  }
  ctx.fillStyle = bodyGradient;
  ctx.shadowColor = attackFlash > 0.2 ? "#ff2a85" : "#00f0ff";
  ctx.shadowBlur = 18 + beatPulse * 14 + attackFlash * 16;
  ctx.beginPath();
  ctx.arc(x, y, animatedRadius, 0, Math.PI * 2);
  ctx.fill();

  // Crisp bright rim
  ctx.strokeStyle = "#e8fdff";
  ctx.lineWidth = 2;
  ctx.shadowBlur = 0;
  ctx.stroke();

  // Inner directional core dot showing orientation clearly
  const coreX = x + Math.cos(angle) * (animatedRadius * 0.42);
  const coreY = y + Math.sin(angle) * (animatedRadius * 0.42);
  ctx.beginPath();
  ctx.arc(coreX, coreY, 4.2, 0, Math.PI * 2);
  ctx.fillStyle = "#08122b";
  ctx.fill();

  ctx.restore();
}

// Draw a subtle single-line controls hint beneath the arena during play
function drawControlsHint() {
  if (gameState !== "started") return;

  ctx.save();
  ctx.font = '600 12px "Segoe UI", Tahoma, Geneva, Verdana, sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(244, 247, 255, 0.58)";
  ctx.fillText(
    "WASD: Move   •   ← / → or Q / E: Aim   •   SPACE: Attack",
    canvas.width / 2,
    arena.y + arena.height + 24
  );
  ctx.restore();
}

// Render the current frame
function render() {
  drawBackground();
  drawArena();
  drawEffects();
  drawPlayer();
  drawControlsHint();
}

// Update and render loop with delta-time smoothing
function animate(timestamp) {
  const dt = lastTimestamp ? Math.min((timestamp - lastTimestamp) / 1000, 0.05) : 0;
  lastTimestamp = timestamp;

  const beatProgress = (timestamp % BEAT_INTERVAL_MS) / BEAT_INTERVAL_MS;
  beatPulse = Math.pow(1 - beatProgress, 3);

  // Sync the glowing beat indicator in the HUD
  document.documentElement.style.setProperty("--beat-pulse", beatPulse.toFixed(3));

  updatePlayer(dt);
  updateEffects(dt);
  render();
  requestAnimationFrame(animate);
}

// Handle keyboard input state
function setKeyState(code, isPressed) {
  switch (code) {
    case "KeyW":
    case "ArrowUp":
      keys.up = isPressed;
      break;
    case "KeyS":
    case "ArrowDown":
      keys.down = isPressed;
      break;
    case "KeyA":
      keys.left = isPressed;
      break;
    case "KeyD":
      keys.right = isPressed;
      break;
    case "ArrowLeft":
    case "KeyQ":
      keys.rotateLeft = isPressed;
      break;
    case "ArrowRight":
    case "KeyE":
      keys.rotateRight = isPressed;
      break;
    case "Space":
      keys.attack = isPressed;
      break;
    default:
      break;
  }
}

function clearKeys() {
  Object.keys(keys).forEach((key) => {
    keys[key] = false;
  });
}

function handleKeyDown(event) {
  if (
    gameState === "started" &&
    (event.code === "Space" ||
      event.code === "ArrowUp" ||
      event.code === "ArrowDown" ||
      event.code === "ArrowLeft" ||
      event.code === "ArrowRight")
  ) {
    event.preventDefault();
  }

  setKeyState(event.code, true);
}

function handleKeyUp(event) {
  setKeyState(event.code, false);
}

// Handle Start Game button click
function startGame() {
  gameState = "started";
  startScreen.classList.add("hidden");
  startButton.blur();
  // Future gameplay systems (enemies, full rhythm loop, scoring) will start here
}

// Wire up events and initialize screen
startButton.addEventListener("click", startGame);
window.addEventListener("keydown", handleKeyDown);
window.addEventListener("keyup", handleKeyUp);
window.addEventListener("blur", clearKeys);
updateHUD();
requestAnimationFrame(animate);
