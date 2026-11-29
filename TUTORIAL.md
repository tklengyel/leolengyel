d# Browser Game Tutorial: Moving Left, Right, and Jumping

Welcome! You now have a working browser game starter with zero external dependencies.

## Project Files

- `index.html` — Creates the webpage and the `<canvas>` element where the game renders.
- `style.css` — Centers the canvas on the page and styles the controls.
- `game.js` — Holds the player state, keyboard controls, movement math, and drawing loop.

---

## Step 1: Run the Game

You can open `index.html` directly in your browser (double-click it, or drag it into Chrome/Edge/Firefox), **or** run a local static server from this folder:

```powershell
python -m http.server 8000
```

Then visit `http://localhost:8000` in your browser:
- **Move left/right**: Arrow Left / Arrow Right or A / D
- **Jump**: Space, Arrow Up, or W

---

## Step 2: How the Canvas Works (`index.html` + `game.js`)

In `index.html`, we create a blank drawing surface:

```html
<canvas id="gameCanvas" width="800" height="450"></canvas>
```

At the top of `game.js`, we grab that element and request a `2d` drawing context (`ctx`):

```js
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
```

Think of the canvas as a coordinate grid:
- `(0, 0)` is the **top-left corner**.
- `x` increases as you go **right** (up to `canvas.width`, which is `800`).
- `y` increases as you go **down** (up to `canvas.height`, which is `450`).

---

## Step 3: Representing the Character

Games store everything about a character in variables (here, a `player` object):

```js
const player = {
  width: 48,
  height: 48,
  x: canvas.width / 2 - 24,
  y: groundY - 48,
  speed: 320,
  vx: 0,
  facing: 1,
  color: "#4fd1c5"
};
```

- `x` and `y` are the **top-left corner** of the character box.
- `speed` is how many pixels per second the character moves.
- `vx` is the current horizontal velocity (`-320`, `0`, or `+320`).
- `facing` remembers whether the character last looked left (`-1`) or right (`1`).

---

## Step 4: Handling Keyboard Input Smoothly

If you move the player directly inside a `keydown` event, movement feels choppy because the OS waits before auto-repeating held keys.

Instead, we track **state** in a `keys` object:
1. When a key is pressed (`keydown`), set `keys.left = true` or `keys.right = true`.
2. When a key is released (`keyup`), set it back to `false`.
3. Every frame inside `update(dt)`, check what keys are currently `true`.

Notice how holding **both** Left and Right gives `direction = -1 + 1 = 0`, so the character stops cleanly instead of jittering.

---

## Step 5: The Game Loop and Delta Time (`dt`)

Browsers sync rendering with your monitor's refresh rate (60Hz, 120Hz, 144Hz, etc.) using `requestAnimationFrame`:

```js
function gameLoop(timestamp) {
  const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
  lastTime = timestamp;

  update(dt);
  draw();

  requestAnimationFrame(gameLoop);
}
```

Why multiply by `dt` (seconds elapsed since the last frame)?
- On a 60 FPS screen, `dt` is about `0.0167` seconds.
- On a 120 FPS screen, `dt` is about `0.0083` seconds.
- Doing `player.x += player.vx * dt` guarantees the character always moves `320` pixels in 1 second on **any** monitor.

---

## Step 6: Screen Boundaries

Without boundaries, the player would walk right off the edge of the screen. In `update(dt)`:

```js
if (player.x < 0) {
  player.x = 0;
}
if (player.x + player.width > canvas.width) {
  player.x = canvas.width - player.width;
}
```

Notice the right-side check uses `player.x + player.width` because `player.x` is the **left** edge of the character.

---

## Step 7: Jumping and Gravity

Jumping uses two physics ideas: **vertical velocity (`vy`)** and **gravity (`GRAVITY`)**.

1. **Remember `y` increases downward on a canvas**:
   - Negative `vy` moves the character **up**.
   - Positive `vy` moves the character **down**.

2. **Starting the jump**:
   ```js
   if (keys.jump && player.onGround) {
     player.vy = -player.jumpForce;
     player.onGround = false;
   }
   ```
   Checking `player.onGround` stops the player from jumping infinitely in mid-air.

3. **Applying gravity every frame**:
   ```js
   player.vy += GRAVITY * dt;
   player.y += player.vy * dt;
   ```
   At the start of a jump, `vy` is `-620`. Each frame, gravity adds a positive number to `vy`, so the player slows down, reaches the peak where `vy` crosses `0`, and then accelerates downward.

4. **Landing on the ground**:
   ```js
   const floorTop = groundY - player.height;
   if (player.y >= floorTop) {
     player.y = floorTop;
     player.vy = 0;
     player.onGround = true;
   }
   ```
   When the bottom of the player reaches `groundY`, we snap `player.y` to `floorTop`, reset `vy` to `0`, and mark `onGround = true` so they can jump again.

---

## Step 8: Spikes, Scoring, and Collisions

Obstacles like spikes use three core game programming patterns:

1. **Spawning and moving an array of obstacles**:
   Each spike is an object stored in `spikes`. Every frame, `spawnTimer` counts down; when it hits `0`, `spawnSpike()` adds a new spike at `x = canvas.width` (just off the right edge) and moves every spike left with `spike.x -= spike.speed * dt`. Once a spike leaves the left edge (`spike.x + spike.width <= 0`), `.filter(...)` removes it so memory doesn't grow forever.

2. **Counting spikes you jump over**:
   Each spike starts with `passed: false`. The first frame its right edge passes behind the player (`!spike.passed && spike.x + spike.width < player.x`), we flip `spike.passed = true` and increment `score += 1`. That flag ensures each spike is counted only once, and `draw()` prints `Spikes Jumped: ${score}` at the top center of the canvas.

3. **Collision detection (`isCollidingWithSpike`)**:
   Two rectangles overlap when all four edge checks are true:
   - player's left edge < spike's right edge
   - player's right edge > spike's left edge
   - player's top edge < spike's bottom edge
   - player's bottom edge > spike's top edge

   We shrink the spike's hitbox slightly (`+6` on the sides, `+8` from the tip) so grazing the empty corner around a triangle doesn't feel unfair.

---

## Step 9: Enemies and Stomping

The purple cube guys work just like classic platformer enemies: if you land on top of them, you defeat them and bounce; if they touch you from the side (or while you're jumping up), it's Game Over.

1. **Sharing one collision helper (`boxesOverlap`)**:
   Instead of writing rectangle-overlap math twice, both spikes and purple cube guys call `boxesOverlap(a, b)`.

2. **How the game knows you jumped *on* the enemy**:
   Before moving the player each frame, we save where their feet were:
   ```js
   const prevBottom = player.y + player.height;
   ```
   When `boxesOverlap(player, enemy)` is true, we check two things:
   - `player.vy > 0` — the player is currently falling downward.
   - `prevBottom <= enemy.y + 14` — the player's feet were above (or right at) the top of the purple cube on the previous frame.

   If both are true, it's a **stomp**: we skip keeping that enemy in `remainingEnemies`, add `1` to `defeatedCount`, and bounce the player upward with `player.vy = -STOMP_BOUNCE`. Otherwise, `triggerGameOver()` ends the run.

---

## Step 10: Rideable Brown Dog

After 8 seconds (`dogSpawnTimer`), a friendly brown dog trots in from the right edge (`spawnDog()`).

1. **Mounting when landing on top**:
   Unlike spikes or purple cube guys, touching the dog from the side does not hurt you. If you overlap him while falling (`player.vy > 0 && prevBottom <= dog.y + 18`), `dog.mounted` becomes `true`.

2. **Parenting the player to the dog**:
   While `dog.mounted` is `true`, your Left/Right and Jump inputs move and jump the **dog** (a little faster and higher than walking!), and the player's position is locked to the dog's back:
   ```js
   player.x = dog.x + (dog.width - player.width) / 2;
   player.y = dog.y - player.height + 6;
   ```
   Pressing `↓` or `S` sets `dog.mounted = false` and gives a short `mountCooldown` so you can hop off cleanly.

3. **Extra hit protection**:
   If you touch a spike or the side of a purple cube while riding the dog (`handleHazardHit()`), the dog absorbs the hit and knocks you upward with `1.2` seconds of blinking invulnerability (`invulnerableTimer`) instead of ending the game immediately.

---

## Mini-Exercises to Try Next

Try editing `game.js` and refreshing your browser after each change:

1. **Tune the Jump Feel**: Try higher `GRAVITY` (like `2200`) with a stronger `jumpForce` (like `750`) for a snappy arcade jump, or lower values for a floaty moon jump.
2. **Sprint Button**: Hold `Shift` to move faster:
   - Track `keys.shift` in `keydown`/`keyup`.
   - In `update(dt)`, compute `const currentSpeed = keys.shift ? player.speed * 1.8 : player.speed;`.
3. **Variable Jump Height**: If the player releases the jump key early while still moving upward (`player.vy < 0`), multiply `player.vy *= 0.5` in `keyup` so short taps make small hops and held keys make full jumps.
4. **Double Jump**: Add a `jumpsRemaining` counter (set to `2` when landing on the ground, decrement on each jump) and require a fresh key press (`!event.repeat`) to trigger the second jump.
