/* ==========================================================================
   SNAKE — independent module.
   Fixed-grid movement rendered on its own canvas. Registers { enter, stop }
   with the arcade hub so the tick loop only runs while this view is active.
   ========================================================================== */

(function () {
    "use strict";

    const ARCADE = window.ARCADE;
    if (!ARCADE) return;

    const canvas = document.getElementById("snakeCanvas");
    const ctx = canvas.getContext("2d");

    const scoreEl = document.getElementById("snakeScore");
    const bestEl = document.getElementById("snakeBest");
    const overlay = document.getElementById("snakeOverlay");
    const overlayTitle = document.getElementById("snakeOverlayTitle");
    const overlayText = document.getElementById("snakeOverlayText");
    const finalScoreEl = document.getElementById("snakeFinalScore");
    const startBtn = document.getElementById("snakeStartBtn");

    const COLS = 20;
    const ROWS = 20;
    const CELL = canvas.width / COLS;

    let best = Number(localStorage.getItem("arcadeSnakeBest")) || 0;

    let state = "idle";
    let snake = [];
    let direction = { x: 1, y: 0 };
    let queue = [];
    let food = { x: 0, y: 0 };
    let foods = 0;
    let score = 0;
    let stepMs = 150;
    let acc = 0;
    let lastTime = 0;
    let rafId = null;

    /* ---------- Helpers ---------- */

    function roundedRect(x, y, w, h, r) {
        const radius = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.arcTo(x + w, y, x + w, y + h, radius);
        ctx.arcTo(x + w, y + h, x, y + h, radius);
        ctx.arcTo(x, y + h, x, y, radius);
        ctx.arcTo(x, y, x + w, y, radius);
        ctx.closePath();
    }

    function stopLoop() {
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
    }

    function updateHud() {
        scoreEl.textContent = String(score);

        if (score > best) {
            best = score;
            localStorage.setItem("arcadeSnakeBest", String(best));
        }

        bestEl.textContent = String(best);
    }

    function spawnFood() {
        let candidate;
        let attempts = 0;

        do {
            candidate = {
                x: Math.floor(Math.random() * COLS),
                y: Math.floor(Math.random() * ROWS)
            };
            attempts++;
        } while (
            attempts < 500 &&
            snake.some((part) => part.x === candidate.x && part.y === candidate.y)
        );

        food = candidate;
    }

    function resetState() {
        snake = [
            { x: 9, y: 10 },
            { x: 8, y: 10 },
            { x: 7, y: 10 },
            { x: 6, y: 10 }
        ];
        direction = { x: 1, y: 0 };
        queue = [];
        foods = 0;
        score = 0;
        stepMs = 150;
        acc = 0;
        lastTime = 0;
        spawnFood();
        updateHud();
    }

    function showOverlay(title, text, buttonLabel, finalText) {
        overlayTitle.textContent = title;
        overlayText.textContent = text;
        startBtn.textContent = buttonLabel;

        if (finalText) {
            finalScoreEl.textContent = finalText;
            finalScoreEl.hidden = false;
        } else {
            finalScoreEl.hidden = true;
        }

        overlay.classList.add("is-visible");
    }

    function hideOverlay() {
        overlay.classList.remove("is-visible");
    }

    function idleScreen() {
        showOverlay(
            "SNAKE",
            "Steer with the arrow keys or WASD.\nEat the neon fruit and grow — do not crash.",
            "▶ START GAME",
            null
        );
    }

    /* ---------- Game flow ---------- */

    function startGame() {
        stopLoop();
        resetState();
        state = "playing";
        hideOverlay();
        startBtn.blur();
        rafId = requestAnimationFrame(frame);
    }

    function endGame() {
        state = "over";
        stopLoop();
        updateHud();
        draw(performance.now());

        showOverlay(
            "GAME OVER",
            "You crashed!\nWatch the walls and your own tail.",
            "↻ RESTART",
            "SCORE " + score + "  ·  BEST " + best
        );
    }

    function setDirection(dx, dy) {
        if (ARCADE.activeView !== "snake" || state !== "playing") return;

        const last = queue.length ? queue[queue.length - 1] : direction;

        if (last.x === -dx && last.y === -dy) return;
        if (last.x === dx && last.y === dy) return;

        if (queue.length < 3) {
            queue.push({ x: dx, y: dy });
        }
    }

    function step() {
        if (queue.length) {
            direction = queue.shift();
        }

        const head = snake[0];
        const next = {
            x: head.x + direction.x,
            y: head.y + direction.y
        };

        if (next.x < 0 || next.x >= COLS || next.y < 0 || next.y >= ROWS) {
            state = "over";
            return;
        }

        const eats = next.x === food.x && next.y === food.y;
        const body = eats ? snake : snake.slice(0, snake.length - 1);

        if (body.some((part) => part.x === next.x && part.y === next.y)) {
            state = "over";
            return;
        }

        snake.unshift(next);

        if (eats) {
            score += 10;
            foods += 1;
            stepMs = Math.max(75, 150 - foods * 3);
            spawnFood();
            updateHud();
        } else {
            snake.pop();
        }
    }

    /* ---------- Rendering ---------- */

    function drawBackground() {
        const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
        bg.addColorStop(0, "#061124");
        bg.addColorStop(1, "#0c0a28");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        for (let x = 0; x <= COLS; x++) {
            ctx.strokeStyle = "rgba(0, 234, 255, 0.05)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x * CELL + 0.5, 0);
            ctx.lineTo(x * CELL + 0.5, canvas.height);
            ctx.stroke();
        }

        for (let y = 0; y <= ROWS; y++) {
            ctx.beginPath();
            ctx.moveTo(0, y * CELL + 0.5);
            ctx.lineTo(canvas.width, y * CELL + 0.5);
            ctx.stroke();
        }

        ctx.save();
        ctx.strokeStyle = "rgba(0, 230, 118, 0.25)";
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);
        ctx.restore();
    }

    function drawFood(timestamp) {
        const cx = food.x * CELL + CELL / 2;
        const cy = food.y * CELL + CELL / 2;
        const pulse = 1 + Math.sin(timestamp / 180) * 0.12;

        ctx.save();
        ctx.shadowColor = "#ff36d1";
        ctx.shadowBlur = 18;
        ctx.fillStyle = "#ff4fd8";
        ctx.beginPath();
        ctx.arc(cx, cy, CELL * 0.32 * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
        ctx.beginPath();
        ctx.arc(cx - 3, cy - 3, CELL * 0.09, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "#00e676";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy - CELL * 0.32);
        ctx.quadraticCurveTo(cx + 5, cy - CELL * 0.48, cx + 8, cy - CELL * 0.34);
        ctx.stroke();
        ctx.restore();
    }

    function drawSnake() {
        const total = Math.max(1, snake.length - 1);

        for (let i = snake.length - 1; i >= 0; i--) {
            const part = snake[i];
            const t = i / total;
            const hue = 168 + t * 80;
            const x = part.x * CELL;
            const y = part.y * CELL;
            const inset = 2;
            const size = CELL - inset * 2;

            ctx.save();
            ctx.shadowColor = "hsl(" + hue + ", 95%, 60%)";
            ctx.shadowBlur = i === 0 ? 16 : 8;
            ctx.fillStyle = "hsl(" + hue + ", 92%, " + (i === 0 ? 66 : 56) + "%)";
            roundedRect(x + inset, y + inset, size, size, 6);
            ctx.fill();

            ctx.shadowBlur = 0;
            ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
            roundedRect(x + inset + 2, y + inset + 2, size - 4, size * 0.32, 4);
            ctx.fill();
            ctx.restore();
        }

        const head = snake[0];
        const cx = head.x * CELL + CELL / 2;
        const cy = head.y * CELL + CELL / 2;

        let eyes;
        if (direction.x !== 0) {
            eyes = [
                [direction.x * 5, -4],
                [direction.x * 5, 4]
            ];
        } else {
            eyes = [
                [-4, direction.y * 5],
                [4, direction.y * 5]
            ];
        }

        for (const [ox, oy] of eyes) {
            ctx.fillStyle = "#031018";
            ctx.beginPath();
            ctx.arc(cx + ox, cy + oy, 2.6, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = "#eaffff";
            ctx.beginPath();
            ctx.arc(cx + ox + 0.8, cy + oy - 0.8, 0.9, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function draw(timestamp) {
        drawBackground();
        drawFood(timestamp || 0);
        drawSnake();
    }

    function frame(timestamp) {
        rafId = null;
        if (state !== "playing") return;

        if (!lastTime) lastTime = timestamp;
        let dt = (timestamp - lastTime) / 1000;
        lastTime = timestamp;

        if (dt > 0.12) dt = 0.12;
        if (dt < 0) dt = 0;

        acc += dt * 1000;

        let guard = 0;
        while (acc >= stepMs && guard < 5 && state === "playing") {
            acc -= stepMs;
            step();
            guard++;
        }

        draw(timestamp);

        if (state === "playing") {
            rafId = requestAnimationFrame(frame);
        } else {
            endGame();
        }
    }

    /* ---------- Module API ---------- */

    function enter() {
        stopLoop();
        state = "idle";
        resetState();
        idleScreen();
        draw(performance.now());
    }

    function stop() {
        stopLoop();
        state = "idle";
        resetState();
        idleScreen();
        draw(performance.now());
    }

    /* ---------- Input ---------- */

    const KEY_DIRECTIONS = {
        ArrowUp: [0, -1],
        KeyW: [0, -1],
        ArrowDown: [0, 1],
        KeyS: [0, 1],
        ArrowLeft: [-1, 0],
        KeyA: [-1, 0],
        ArrowRight: [1, 0],
        KeyD: [1, 0]
    };

    window.addEventListener("keydown", (event) => {
        if (ARCADE.activeView !== "snake") return;

        const dir = KEY_DIRECTIONS[event.code];
        if (!dir) return;

        event.preventDefault();
        setDirection(dir[0], dir[1]);
    });

    document.querySelectorAll("[data-snake-dir]").forEach((button) => {
        button.addEventListener("pointerdown", (event) => {
            event.preventDefault();
            if (ARCADE.activeView !== "snake") return;

            const dir = {
                up: [0, -1],
                down: [0, 1],
                left: [-1, 0],
                right: [1, 0]
            }[button.dataset.snakeDir];

            if (dir) setDirection(dir[0], dir[1]);
        });
    });

    startBtn.addEventListener("click", startGame);

    bestEl.textContent = String(best);
    resetState();
    ARCADE.registerGame("snake", { enter, stop });
})();
