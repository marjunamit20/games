/* ==========================================================================
   FLAPPY BIRD — independent module.
   Registers { enter, stop } with the arcade hub so its animation loop can
   never run while another view is active.
   ========================================================================== */

(function () {
    "use strict";

    const ARCADE = window.ARCADE;
    if (!ARCADE) return;

    const canvas = document.getElementById("flappyCanvas");
    const ctx = canvas.getContext("2d");

    const scoreEl = document.getElementById("flappyScore");
    const bestEl = document.getElementById("flappyBest");
    const overlay = document.getElementById("flappyOverlay");
    const overlayTitle = document.getElementById("flappyOverlayTitle");
    const overlayText = document.getElementById("flappyOverlayText");
    const finalScoreEl = document.getElementById("flappyFinalScore");
    const startBtn = document.getElementById("flappyStartBtn");
    const flapBtn = document.getElementById("flappyFlapBtn");

    const W = canvas.width;
    const H = canvas.height;
    const GROUND_H = 70;
    const PIPE_W = 66;
    const GAP = 165;
    const GRAVITY = 1550;
    const FLAP_VY = -440;
    const PIPE_SPEED = 165;
    const SPAWN_EVERY = 1.55;

    let best = Number(localStorage.getItem("arcadeFlappyBest")) || 0;

    let state = "idle";
    let score = 0;
    let pipes = [];
    let spawnTimer = 0;
    let rafId = null;
    let lastTime = 0;

    const bird = { x: 115, y: 290, r: 16, vy: 0, rot: 0 };

    const stars = Array.from({ length: 70 }, () => ({
        x: Math.random() * W,
        y: Math.random() * (H - GROUND_H),
        r: Math.random() * 1.6 + 0.4,
        a: Math.random() * 0.5 + 0.2
    }));

    const buildings = [];
    (function buildSkyline() {
        let x = -10;
        while (x < W + 20) {
            const width = 24 + Math.random() * 30;
            const height = 42 + Math.random() * 85;
            buildings.push({ x, w: width, h: height });
            x += width + 7;
        }
    })();

    /* ---------- Helpers ---------- */

    function resetWorld() {
        bird.x = 115;
        bird.y = 290;
        bird.vy = 0;
        bird.rot = 0;
        pipes = [];
        spawnTimer = 0.8;
        score = 0;
        updateScore();
    }

    function updateScore() {
        scoreEl.textContent = String(score);
        if (score > best) {
            best = score;
            localStorage.setItem("arcadeFlappyBest", String(best));
        }
        bestEl.textContent = String(best);
    }

    function stopLoop() {
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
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
            "FLAPPY BIRD",
            "Tap, click or press SPACE to flap.\nDodge the glowing pipes and survive.",
            "▶ START GAME",
            null
        );
    }

    /* ---------- Game flow ---------- */

    function startGame() {
        stopLoop();
        resetWorld();
        state = "playing";
        hideOverlay();
        startBtn.blur();
        lastTime = 0;
        rafId = requestAnimationFrame(frame);
    }

    function endGame() {
        state = "over";
        stopLoop();
        updateScore();

        showOverlay(
            "GAME OVER",
            "The pipes got you.\nTry again!",
            "↻ RESTART",
            "SCORE " + score + "  ·  BEST " + best
        );

        render(performance.now());
    }

    function flap() {
        if (ARCADE.activeView !== "flappy") return;

        if (state === "idle") {
            startGame();
            bird.vy = FLAP_VY;
            return;
        }

        if (state === "playing") {
            bird.vy = FLAP_VY;
        }
    }

    /* ---------- Update ---------- */

    function spawnPipe() {
        const minTop = 70;
        const maxTop = H - GROUND_H - GAP - 70;
        const top = minTop + Math.random() * (maxTop - minTop);

        pipes.push({ x: W + 30, top, scored: false });
    }

    function circleHitsRect(cx, cy, r, rx, ry, rw, rh) {
        const nearestX = Math.max(rx, Math.min(cx, rx + rw));
        const nearestY = Math.max(ry, Math.min(cy, ry + rh));
        const dx = cx - nearestX;
        const dy = cy - nearestY;
        return dx * dx + dy * dy < r * r;
    }

    function update(dt) {
        bird.vy += GRAVITY * dt;
        bird.y += bird.vy * dt;
        bird.rot = Math.max(-0.5, Math.min(1.1, bird.vy / 700));

        if (bird.y - bird.r < 0) {
            bird.y = bird.r;
            if (bird.vy < 0) bird.vy = 0;
        }

        spawnTimer -= dt;
        if (spawnTimer <= 0) {
            spawnPipe();
            spawnTimer = SPAWN_EVERY;
        }

        for (const pipe of pipes) {
            pipe.x -= PIPE_SPEED * dt;

            if (!pipe.scored && pipe.x + PIPE_W < bird.x - bird.r) {
                pipe.scored = true;
                score += 1;
                updateScore();
            }
        }

        pipes = pipes.filter((pipe) => pipe.x + PIPE_W > -30);

        if (bird.y + bird.r >= H - GROUND_H) {
            bird.y = H - GROUND_H - bird.r;
            state = "over";
            return;
        }

        const hitR = bird.r * 0.82;

        for (const pipe of pipes) {
            const hitsTop = circleHitsRect(
                bird.x, bird.y, hitR,
                pipe.x, 0, PIPE_W, pipe.top
            );
            const bottomY = pipe.top + GAP;
            const hitsBottom = circleHitsRect(
                bird.x, bird.y, hitR,
                pipe.x, bottomY, PIPE_W, H - GROUND_H - bottomY
            );

            if (hitsTop || hitsBottom) {
                state = "over";
                return;
            }
        }
    }

    /* ---------- Rendering ---------- */

    function drawSky() {
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, "#061229");
        sky.addColorStop(0.55, "#0a1030");
        sky.addColorStop(1, "#140a30");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        for (const star of stars) {
            ctx.globalAlpha = star.a;
            ctx.fillStyle = "#bfe9ff";
            ctx.beginPath();
            ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        ctx.save();
        ctx.shadowColor = "#a855f7";
        ctx.shadowBlur = 34;
        ctx.fillStyle = "rgba(168, 85, 247, 0.35)";
        ctx.beginPath();
        ctx.arc(328, 92, 27, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(220, 200, 255, 0.25)";
        ctx.beginPath();
        ctx.arc(336, 84, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        const baseY = H - GROUND_H;

        for (const building of buildings) {
            ctx.fillStyle = "#0b0f2b";
            ctx.fillRect(building.x, baseY - building.h, building.w, building.h);

            ctx.fillStyle = "rgba(0, 234, 255, 0.22)";
            ctx.fillRect(building.x, baseY - building.h, building.w, 2);
        }
    }

    function drawPipes() {
        for (const pipe of pipes) {
            const x = pipe.x;
            const bottomY = pipe.top + GAP;
            const body = ctx.createLinearGradient(x, 0, x + PIPE_W, 0);
            body.addColorStop(0, "#00e5ff");
            body.addColorStop(0.5, "#008dff");
            body.addColorStop(1, "#7c3aed");

            ctx.save();
            ctx.shadowColor = "#00eaff";
            ctx.shadowBlur = 16;
            ctx.fillStyle = body;

            ctx.fillRect(x, 0, PIPE_W, pipe.top);
            ctx.fillRect(x, bottomY, PIPE_W, H - GROUND_H - bottomY);

            ctx.fillRect(x - 5, pipe.top - 18, PIPE_W + 10, 18);
            ctx.fillRect(x - 5, bottomY, PIPE_W + 10, 18);

            ctx.shadowBlur = 0;
            ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
            ctx.fillRect(x + 9, 0, 5, Math.max(0, pipe.top - 20));
            ctx.fillRect(x + 9, bottomY + 20, 5, Math.max(0, H - GROUND_H - bottomY - 20));

            ctx.strokeStyle = "rgba(160, 240, 255, 0.55)";
            ctx.lineWidth = 1;
            ctx.strokeRect(x + 0.5, 0.5, PIPE_W - 1, pipe.top - 1);
            ctx.strokeRect(x + 0.5, bottomY + 0.5, PIPE_W - 1, H - GROUND_H - bottomY - 1);
            ctx.restore();
        }
    }

    function drawGround(timestamp) {
        const baseY = H - GROUND_H;

        ctx.fillStyle = "#070b1c";
        ctx.fillRect(0, baseY, W, GROUND_H);

        ctx.save();
        ctx.shadowColor = "#00eaff";
        ctx.shadowBlur = 12;
        ctx.fillStyle = "#00eaff";
        ctx.fillRect(0, baseY, W, 3);
        ctx.restore();

        const offset = (timestamp / 22) % 44;
        ctx.fillStyle = "rgba(0, 234, 255, 0.16)";
        for (let x = -44 + offset; x < W + 44; x += 44) {
            ctx.beginPath();
            ctx.moveTo(x, baseY + 18);
            ctx.lineTo(x + 20, baseY + 18);
            ctx.lineTo(x + 34, baseY + GROUND_H - 8);
            ctx.lineTo(x + 14, baseY + GROUND_H - 8);
            ctx.closePath();
            ctx.fill();
        }
    }

    function drawBird(timestamp) {
        ctx.save();
        ctx.translate(bird.x, bird.y);
        ctx.rotate(bird.rot);

        ctx.shadowColor = "#ffc857";
        ctx.shadowBlur = 20;
        ctx.fillStyle = "#ffd166";
        ctx.beginPath();
        ctx.ellipse(0, 0, 18, 14, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
        const wingLift = Math.sin(timestamp / 110) * 0.35 - 0.2;
        ctx.fillStyle = "#ff9f1c";
        ctx.beginPath();
        ctx.ellipse(-6, 3, 9, 5.5, wingLift, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#0a1024";
        ctx.beginPath();
        ctx.arc(7, -5, 3.6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(8.2, -6.2, 1.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#ff6b35";
        ctx.beginPath();
        ctx.moveTo(14, -2);
        ctx.lineTo(25, 3);
        ctx.lineTo(14, 8);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
    }

    function drawScore() {
        if (state === "idle") return;

        ctx.save();
        ctx.textAlign = "center";
        ctx.font = "900 46px Orbitron, Arial, sans-serif";
        ctx.lineWidth = 6;
        ctx.strokeStyle = "rgba(3, 10, 26, 0.85)";
        ctx.strokeText(String(score), W / 2, 86);

        ctx.shadowColor = "#00eaff";
        ctx.shadowBlur = 18;
        ctx.fillStyle = "#ffffff";
        ctx.fillText(String(score), W / 2, 86);
        ctx.restore();
    }

    function render(timestamp) {
        ctx.clearRect(0, 0, W, H);

        drawSky();
        drawPipes();
        drawGround(timestamp || 0);
        drawBird(timestamp || 0);
        drawScore();
    }

    function frame(timestamp) {
        rafId = null;
        if (state !== "playing") return;

        if (!lastTime) lastTime = timestamp;
        let dt = (timestamp - lastTime) / 1000;
        lastTime = timestamp;

        if (dt > 0.05) dt = 0.05;
        if (dt < 0) dt = 0;

        update(dt);
        render(timestamp);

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
        resetWorld();
        idleScreen();
        render(performance.now());
    }

    function stop() {
        stopLoop();
        state = "idle";
        resetWorld();
        idleScreen();
        render(performance.now());
    }

    /* ---------- Input ---------- */

    window.addEventListener("keydown", (event) => {
        if (ARCADE.activeView !== "flappy") return;

        if (event.code === "Space" || event.code === "ArrowUp" || event.code === "KeyW") {
            event.preventDefault();
            if (!event.repeat) flap();
        }
    });

    canvas.addEventListener("pointerdown", (event) => {
        if (ARCADE.activeView !== "flappy") return;
        event.preventDefault();
        if (state === "over") return;
        flap();
    });

    flapBtn.addEventListener("click", () => {
        if (ARCADE.activeView !== "flappy") return;
        flap();
    });

    startBtn.addEventListener("click", startGame);

    bestEl.textContent = String(best);
    ARCADE.registerGame("flappy", { enter, stop });
})();
