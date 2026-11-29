// 1. Grab the <canvas> element and its 2D drawing context
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

// World settings
const GROUND_HEIGHT = 60;
const groundY = canvas.height - GROUND_HEIGHT;
const GRAVITY = 1600; // Downward acceleration in pixels per second squared

// Spike settings
const SPIKE_WIDTH = 32;
const SPIKE_HEIGHT = 38;
const SPIKE_SPEED = 280;

// Purple cube enemy settings
const ENEMY_SIZE = 40;
const ENEMY_SPEED = 170;
const STOMP_BOUNCE = 440;

// Brown dog mount settings
const DOG_WIDTH = 68;
const DOG_HEIGHT = 34;
const DOG_WALK_SPEED = 120;
const DOG_RIDE_SPEED = 360;
const DOG_JUMP_FORCE = 660;

// 2. Define the player character as an object holding its state
const player = {
  width: 48,
  height: 48,
  x: canvas.width / 2 - 24, // Start horizontally centered
  y: groundY - 48,          // Stand directly on top of the ground
  speed: 320,               // Horizontal speed in pixels per second
  jumpForce: 620,           // Initial upward velocity when jumping
  vx: 0,                    // Current horizontal velocity
  vy: 0,                    // Current vertical velocity (negative = up, positive = down)
  onGround: true,           // True only while standing on the ground
  facing: 1,                // 1 = right, -1 = left
  color: "#4fd1c5"
};

// Game state for obstacles, enemies, the brown dog, score, and game over
let spikes = [];
let enemies = [];
let dog = null;
let score = 0;
let defeatedCount = 0;
let gameOver = false;
let spawnTimer = 0.8;      // Seconds until the next spike spawns
let enemySpawnTimer = 1.8; // Seconds until the next purple cube guy spawns
let dogSpawnTimer = 1.0;   // Seconds until the brown dog appears
let mountCooldown = 0;     // Prevents immediately re-mounting right after hopping off
let invulnerableTimer = 0; // Brief shield after being knocked off the dog
let restartCooldown = 0;

function hasHazardNearSpawn() {
  const safeMargin = 140;
  return (
    spikes.some((spike) => spike.x > canvas.width - safeMargin) ||
    enemies.some((enemy) => enemy.x > canvas.width - safeMargin) ||
    (dog && !dog.mounted && dog.x > canvas.width - safeMargin)
  );
}

function spawnSpike() {
  spikes.push({
    x: canvas.width,
    y: groundY - SPIKE_HEIGHT,
    width: SPIKE_WIDTH,
    height: SPIKE_HEIGHT,
    speed: SPIKE_SPEED,
    passed: false // Becomes true once the player jumps past this spike
  });
}

function spawnEnemy() {
  enemies.push({
    x: canvas.width,
    y: groundY - ENEMY_SIZE,
    width: ENEMY_SIZE,
    height: ENEMY_SIZE,
    speed: ENEMY_SPEED,
    color: "#9f7aea"
  });
}

function spawnDog() {
  dog = {
    x: canvas.width,
    y: groundY - DOG_HEIGHT,
    width: DOG_WIDTH,
    height: DOG_HEIGHT,
    vy: 0,
    onGround: true,
    facing: -1, // Trots in from the right facing left
    mounted: false
  };
}

function resetGame() {
  player.x = canvas.width / 2 - player.width / 2;
  player.y = groundY - player.height;
  player.vx = 0;
  player.vy = 0;
  player.onGround = true;
  player.facing = 1;

  spikes = [];
  enemies = [];
  dog = null;
  score = 0;
  defeatedCount = 0;
  gameOver = false;
  spawnTimer = 0.8;
  enemySpawnTimer = 1.8;
  dogSpawnTimer = 10.5;
  mountCooldown = 0;
  invulnerableTimer = 0;
  restartCooldown = 0;
}

// Shared AABB rectangle overlap check
function boxesOverlap(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

// Forgiving rectangle hitbox for a triangular spike so near-misses feel fair
function isCollidingWithSpike(box, spike) {
  const spikeHitbox = {
    x: spike.x + 6,
    y: spike.y + 8,
    width: spike.width - 12,
    height: spike.height - 8
  };
  return boxesOverlap(box, spikeHitbox);
}

// 3. Track which keys are currently held down
const keys = {
  left: false,
  right: false,
  jump: false,
  down: false,
  Shift: false
};

window.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") {
    keys.left = true;
  }
  if (event.key === "ArrowRight" || event.key === "d" || event.key === "D") {
    keys.right = true;
  }
  if (event.key === " " || event.key === "ArrowUp" || event.key === "w" || event.key === "W") {
    event.preventDefault(); // Prevent the browser from scrolling on Space/ArrowUp
    keys.jump = true;
  }
  if (event.key === "ArrowDown" || event.key === "s" || event.key === "S") {
    event.preventDefault();
    keys.down = true;
  }
  if (event.key === "Shift") {
    keys.Shift = true;
  }

  // Allow restarting on Game Over
  if (gameOver && !event.repeat) {
    if (event.key === "r" || event.key === "R" || event.key === "Enter") {
      resetGame();
    } else if (event.key === " " && restartCooldown <= 0) {
      resetGame();
    }
  }
});

window.addEventListener("keyup", (event) => {
  if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") {
    keys.left = false;
  }
  if (event.key === "ArrowRight" || event.key === "d" || event.key === "D") {
    keys.right = false;
  }
  if (event.key === " " || event.key === "ArrowUp" || event.key === "w" || event.key === "W") {
    keys.jump = false;
  }
  if (event.key === "ArrowDown" || event.key === "s" || event.key === "S") {
    keys.down = false;
  }
  if (event.key === "Shift") {
    keys.Shift = false;
  }
});

// Clear pressed keys if the browser tab loses focus so the player doesn't get "stuck" moving
window.addEventListener("blur", () => {
  keys.left = false;
  keys.right = false;
  keys.jump = false;
  keys.down = false;
  keys.Shift = false;
});

function handleHazardHit() {
  if (dog && dog.mounted) {
    // Riding the brown dog absorbs one hit and knocks you off safely
    dog = null;
    dogSpawnTimer = 10.0;
    player.vy = -420;
    player.onGround = false; 
    invulnerableTimer = 1.2;
    return;
  }

  if (invulnerableTimer <= 0) {
    gameOver = true;
    restartCooldown = 0.35;
  }
}

// 4. Update game state (runs every frame)
function update(dt) {
  if (gameOver) {
    restartCooldown = Math.max(0, restartCooldown - dt);
    return;
  }

  if (mountCooldown > 0) {
    mountCooldown = Math.max(0, mountCooldown - dt);
  }
  if (invulnerableTimer > 0) {
    invulnerableTimer = Math.max(0, invulnerableTimer - dt);
  }

  // Remember previous bottom edges before this frame's movement
  const prevBottom = player.y + player.height;
  const prevDogBottom = dog ? dog.y + dog.height : 0;
  const currentSpeed = keys.Shift ? player.speed * 2 : player.speed;

  let direction = 0;
  if (keys.left) direction -= 1;
  if (keys.right) direction += 1;

  // --- Player & Brown Dog movement ---
  if (dog && dog.mounted) {
    // Steer the brown dog while riding on his back
    if (direction !== 0) {
      dog.facing = direction;
      player.facing = direction;
    }

    dog.x += direction * DOG_RIDE_SPEED * dt;
    if (dog.x < 0) dog.x = 0;
    if (dog.x + dog.width > canvas.width) dog.x = canvas.width - dog.width;

    if (keys.jump && dog.onGround) {
      dog.vy = -DOG_JUMP_FORCE;
      dog.onGround = false;
    }

    dog.vy += GRAVITY * dt;
    dog.y += dog.vy * dt;

    const dogFloorTop = groundY - dog.height;
    if (dog.y >= dogFloorTop) {
      dog.y = dogFloorTop;
      dog.vy = 0;
      dog.onGround = true;
    }

    // Keep the player seated on the dog's back
    player.x = dog.x + (dog.width - player.width) / 2;
    player.y = dog.y - player.height + 6;
    player.vx = direction * DOG_RIDE_SPEED;
    player.vy = dog.vy;
    player.onGround = dog.onGround;

    // Optional dismount with Down Arrow / S
    if (keys.down) {
      dog.mounted = false;
      dog.facing = -1;
      mountCooldown = 0.4;
      player.vy = -340;
      player.onGround = false;
    }
  } else {
    // Normal on-foot movement
    if (direction !== 0) {
      player.facing = direction;
    }

    player.vx = direction * currentSpeed;
    player.x += player.vx * dt;

    if (player.x < 0) player.x = 0;
    if (player.x + player.width > canvas.width) {
      player.x = canvas.width - player.width;
    }

    if (keys.jump && player.onGround) {
      player.vy = -player.jumpForce;
      player.onGround = false;
    }

    player.vy += GRAVITY * dt;
    player.y += player.vy * dt;

    const floorTop = groundY - player.height;
    if (player.y >= floorTop) {
      player.y = floorTop;
      player.vy = 0;
      player.onGround = true;
    }

    // Spawn and update the unmounted brown dog
    if (!dog) {
      dogSpawnTimer -= dt;
      if (dogSpawnTimer <= 0) {
        if (hasHazardNearSpawn()) {
          dogSpawnTimer = 0.4;
        } else {
          spawnDog();
        }
      }
    } else {
      dog.x -= DOG_WALK_SPEED * dt;
      dog.vy += GRAVITY * dt;
      dog.y += dog.vy * dt;

      const dogFloorTop = groundY - dog.height;
      if (dog.y >= dogFloorTop) {
        dog.y = dogFloorTop;
        dog.vy = 0;
        dog.onGround = true;
      }

      // Check if the player jumps onto the brown dog's back
      if (
        mountCooldown <= 0 &&
        boxesOverlap(player, dog) &&
        player.vy > 0 &&
        prevBottom <= dog.y + 18
      ) {
        dog.mounted = true;
        dog.vy = 0;
        dog.onGround = true;
        player.vy = 0;
        player.onGround = true;
      } else if (dog.x + dog.width <= 0) {
        // Dog walked off-screen; he'll come back again after a while
        dog = null;
        dogSpawnTimer = 10.0;
      }
    }
  }

  // --- Spikes spawning, movement, scoring, and collision ---
  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    if (hasHazardNearSpawn()) {
      spawnTimer = 0.35;
    } else {
      spawnSpike();
      spawnTimer = 1.3 + Math.random() * 1.1;
    }
  }

  for (const spike of spikes) {
    spike.x -= spike.speed * dt;

    if (!spike.passed && spike.x + spike.width < player.x) {
      spike.passed = true;
      score += 1;
    }

    const hitSpike =
      isCollidingWithSpike(player, spike) ||
      (dog && dog.mounted && isCollidingWithSpike(dog, spike));

    if (hitSpike) {
      handleHazardHit();
    }
  }

  spikes = spikes.filter((spike) => spike.x + spike.width > 0);

  // --- Purple cube guys: spawn, move left, stomp to defeat, or die on touch ---
  enemySpawnTimer -= dt;
  if (enemySpawnTimer <= 0) {
    if (hasHazardNearSpawn()) {
      enemySpawnTimer = 0.35;
    } else {
      spawnEnemy();
      enemySpawnTimer = 2.0 + Math.random() * 1.5;
    }
  }

  const remainingEnemies = [];
  for (const enemy of enemies) {
    enemy.x -= enemy.speed * dt;

    const hitPlayer = boxesOverlap(player, enemy);
    const hitDog = dog && dog.mounted && boxesOverlap(dog, enemy);

    if (hitPlayer || hitDog) {
      const stompedByPlayer = player.vy > 0 && prevBottom <= enemy.y + 14;
      const stompedByDog = dog && dog.mounted && dog.vy > 0 && prevDogBottom <= enemy.y + 16;

      if (stompedByPlayer || stompedByDog) {
        defeatedCount += 1;
        if (dog && dog.mounted) {
          dog.vy = -STOMP_BOUNCE;
          dog.onGround = false;
        } else {
          player.vy = -STOMP_BOUNCE;
          player.onGround = false;
        }
        continue; // Defeated enemy is removed
      } else {
        handleHazardHit();
      }
    }

    if (enemy.x + enemy.width > 0) {
      remainingEnemies.push(enemy);
    }
  }
  enemies = remainingEnemies;
}

// 5. Draw everything for the current frame
function drawSpike(spike) {
  const tipX = spike.x + spike.width / 2;
  const tipY = spike.y;
  const baseY = spike.y + spike.height;

  ctx.fillStyle = "#f56565";
  ctx.beginPath();
  ctx.moveTo(spike.x, baseY);
  ctx.lineTo(tipX, tipY);
  ctx.lineTo(spike.x + spike.width, baseY);
  ctx.closePath();
  ctx.fill();
}

function drawEnemy(enemy) {
  // Purple cube body
  ctx.fillStyle = enemy.color;
  ctx.fillRect(enemy.x, enemy.y, enemy.width, enemy.height);

  // Subtle top highlight
  ctx.fillStyle = "#d6bcfa";
  ctx.fillRect(enemy.x, enemy.y, enemy.width, 4);

  // Eyes facing left
  ctx.fillStyle = "#141824";
  ctx.fillRect(enemy.x + 8, enemy.y + 13, 5, 7);
  ctx.fillRect(enemy.x + 18, enemy.y + 13, 5, 7);

  // Angry eyebrows
  ctx.fillRect(enemy.x + 7, enemy.y + 9, 7, 2);
  ctx.fillRect(enemy.x + 17, enemy.y + 9, 7, 2);
}

function drawDog(dogObj) {
  const dir = dogObj.facing;
  const bodyY = dogObj.y + 6;
  const bodyHeight = dogObj.height - 14;

  // Tail on the back side
  ctx.fillStyle = "#5c3a1b";
  const tailX = dir === 1 ? dogObj.x - 8 : dogObj.x + dogObj.width - 2;
  ctx.fillRect(tailX, bodyY + 2, 10, 5);

  // Four brown legs
  ctx.fillStyle = "#5c3a1b";
  const legY = dogObj.y + dogObj.height - 8;
  ctx.fillRect(dogObj.x + 8, legY, 8, 8);
  ctx.fillRect(dogObj.x + 20, legY, 8, 8);
  ctx.fillRect(dogObj.x + dogObj.width - 28, legY, 8, 8);
  ctx.fillRect(dogObj.x + dogObj.width - 16, legY, 8, 8);

  // Main brown body
  ctx.fillStyle = "#8b5a2b";
  ctx.fillRect(dogObj.x + 4, bodyY, dogObj.width - 8, bodyHeight);

  // Head on the facing side
  const headX = dir === 1 ? dogObj.x + dogObj.width - 24 : dogObj.x;
  const headY = dogObj.y - 6;
  ctx.fillStyle = "#8b5a2b";
  ctx.fillRect(headX, headY, 24, 20);

  // Lighter brown snout & black nose
  const snoutX = dir === 1 ? headX + 18 : headX - 6;
  ctx.fillStyle = "#b87a4b";
  ctx.fillRect(snoutX, headY + 8, 12, 10);

  ctx.fillStyle = "#141824";
  const noseX = dir === 1 ? snoutX + 7 : snoutX;
  ctx.fillRect(noseX, headY + 8, 5, 4);

  // Floppy dark-brown ear
  ctx.fillStyle = "#5c3a1b";
  const earX = dir === 1 ? headX + 3 : headX + 14;
  ctx.fillRect(earX, headY + 2, 7, 11);

  // Eye
  ctx.fillStyle = "#141824";
  const eyeX = dir === 1 ? headX + 14 : headX + 6;
  ctx.fillRect(eyeX, headY + 5, 4, 4);
}

function draw() {
  // Clear the previous frame
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Draw the ground
  ctx.fillStyle = "#2b3654";
  ctx.fillRect(0, groundY, canvas.width, GROUND_HEIGHT);

  // Draw ground top highlight line
  ctx.fillStyle = "#4c5f8f";
  ctx.fillRect(0, groundY, canvas.width, 4);

  // Draw all active spikes and purple cube guys
  for (const spike of spikes) {
    drawSpike(spike);
  }
  for (const enemy of enemies) {
    drawEnemy(enemy);
  }

  // Draw the brown dog if present
  if (dog) {
    drawDog(dog);
  }

  // Draw the player (blink briefly while invulnerable after taking a hit on the dog)
  const hideForBlink = invulnerableTimer > 0 && Math.floor(invulnerableTimer * 12) % 2 === 0;
  if (!hideForBlink) {
    ctx.fillStyle = gameOver ? "#fc8181" : player.color;
    ctx.fillRect(player.x, player.y, player.width, player.height);

    // Draw eyes facing the player's current direction
    ctx.fillStyle = "#141824";
    const eyeY = player.y + 14;
    const eyeOffsetX = player.facing === 1 ? 26 : 10;
    ctx.fillRect(player.x + eyeOffsetX, eyeY, 5, 8);
    ctx.fillRect(player.x + eyeOffsetX + 9, eyeY, 5, 8);
  }

  // Draw counters at the top of the game
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 22px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(
    `Spikes Jumped: ${score}   |   Cubes Defeated: ${defeatedCount}`,
    canvas.width / 2,
    38
  );

  if (dog && dog.mounted) {
    ctx.fillStyle = "#d69e2e";
    ctx.font = "14px system-ui, sans-serif";
    ctx.fillText("Riding the brown dog! (Press ↓ or S to hop off)", canvas.width / 2, 62);
  } else if (dog && !dog.mounted) {
    ctx.fillStyle = "#d69e2e";
    ctx.font = "14px system-ui, sans-serif";
    ctx.fillText("A brown dog appeared! Jump on his back to ride!", canvas.width / 2, 62);
  }
  ctx.textAlign = "left";

  // Draw simple debug text inside the ground bar
  ctx.fillStyle = "#8895ad";
  ctx.font = "13px monospace";
  ctx.fillText(
    `x: ${Math.round(player.x)}  y: ${Math.round(player.y)}  vx: ${Math.round(player.vx)}  vy: ${Math.round(player.vy)}  onGround: ${player.onGround}`,
    16,
    groundY + 36
  );

  // Draw Game Over overlay
  if (gameOver) {
    ctx.fillStyle = "rgba(14, 18, 28, 0.72)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 36px system-ui, sans-serif";
    ctx.fillText("Game Over!", canvas.width / 2, canvas.height / 2 - 26);

    ctx.fillStyle = "#a9b4c7";
    ctx.font = "20px system-ui, sans-serif";
    ctx.fillText(
      `Spikes Jumped: ${score}   |   Cubes Defeated: ${defeatedCount}`,
      canvas.width / 2,
      canvas.height / 2 + 12
    );
    ctx.fillText("Press R or Space to Restart", canvas.width / 2, canvas.height / 2 + 48);
    ctx.textAlign = "left";
  }
}

// 6. Main game loop using requestAnimationFrame
let lastTime = 0;

function gameLoop(timestamp) {
  // Convert milliseconds since last frame into seconds (delta time)
  const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
  lastTime = timestamp;

  update(dt);
  draw();

  // Ask the browser to call gameLoop again before the next screen repaint
  requestAnimationFrame(gameLoop);
}

// Start the loop
requestAnimationFrame((timestamp) => {
  lastTime = timestamp;
  gameLoop(timestamp);
});
