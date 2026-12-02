/* ==========================================================================
   NEON RACER — independent three-lane road survival module.
   Registers { enter, stop } with the arcade hub so its animation loop only
   runs while this view is active.
   ========================================================================== */

(function () {
    "use strict";

    const ARCADE = window.ARCADE;
    if (!ARCADE) return;

    const canvas = document.getElementById("racerCanvas");
    const ctx = canvas.getContext("2d");

    const scoreEl = document.getElementById("racerScore");
    const bestEl = document.getElementById("racerBest");
    const distanceEl = document.getElementById("racerDistance");
    const overlay = document.getElementById("racerOverlay");
    const overlayTitle = document.getElementById("racerOverlayTitle");
    const overlayText = document.getElementById("racerOverlayText");
    const finalScoreEl = document.getElementById("racerFinalScore");
    const startBtn = document.getElementById("racerStartBtn");
    const leftBtn = document.getElementById("racerLeftBtn");
    const rightBtn = document.getElementById("racerRightBtn");

    const W = canvas.width;
    const H = canvas.height;

    const ROAD_LEFT = 46;
    const ROAD_RIGHT = 374;
    const ROAD_W = ROAD_RIGHT - ROAD_LEFT;
    const LANES = 3;
    const LANE_W = ROAD_W / LANES;

    const DASH_PERIOD = 80;
    const DASH_HEIGHT = 46;

    const CAR_COLORS = ["#ffb703", "#ff4d6d", "#9d4edd", "#2ec4b6", "#ff8c00"];

    const OBSTACLE_TYPES = [
        { type: "cone", w: 32, h: 34, shrink: 0.95 },
        { type: "stone", w: 42, h: 36, shrink: 0.9 },
        { type: "tree", w: 54, h: 68, shrink: 0.82 },
        { type: "puddle", w: 78, h: 30, shrink: 1 },
        { type: "car", w: 48, h: 82, shrink: 0.92 }
    ];

    let best = Number(localStorage.getItem("arcadeRacerBest")) || 0;
    let bestDirty = false;

    let state = "idle";
    let player = { lane: 1, x: laneX(1), y: H - 150, w: 48, h: 84 };
    let obstacles = [];
    let distance = 0;
    let dodges = 0;
    let speed = 300;
    let spawnTimer = 0.9;
    let roadOffset = 0;
    let rafId = null;
    let lastTime = 0;
    let lastHudDistance = -1;
    let lastHudScore = -1;

    /* ---------- Helpers ---------- */

    function laneX(index) {
        return ROAD_LEFT + LANE_W * (index + 0.5);
    }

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

    function persistBest() {
        if (bestDirty) {
            localStorage.setItem("arcadeRacerBest", String(best));
            bestDirty = false;
        }
    }

    function updateHud(force) {
        const meters = Math.floor(distance);
        const score = meters + dodges * 20;

        if (meters > best) {
            best = meters;
            bestDirty = true;
        }

        if (force || meters !== lastHudDistance || score !== lastHudScore) {
            scoreEl.textContent = String(score);
            distanceEl.textContent = meters + " m";
            bestEl.textContent = best + " m";
            lastHudDistance = meters;
            lastHudScore = score;
        }
    }

    function resetState() {
        player.lane = 1;
        player.x = laneX(1);
        player.y = H - 150;

        obstacles = [];
        distance = 0;
        dodges = 0;
        speed = 300;
        spawnTimer = 0.9;
        roadOffset = 0;
        lastTime = 0;
        lastHudDistance = -1;
        lastHudScore = -1;

        updateHud(true);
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
            "NEON RACER",
            "Switch lanes with ← → or A / D.\nSurvive the traffic for as long as you can.",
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
        updateHud(true);
        persistBest();
        draw(performance.now());

        showOverlay(
            "GAME OVER",
            "You hit an obstacle!\nSwitch lanes earlier next time.",
            "↻ RESTART",
            "DISTANCE " + Math.floor(distance) + " m  ·  SCORE " + (Math.floor(distance) + dodges * 20) + "  ·  BEST " + best + " m"
        );
    }

    function steer(direction) {
        if (ARCADE.activeView !== "racer" || state !== "playing") return;

        player.lane = Math.max(0, Math.min(LANES - 1, player.lane + direction));
    }

    /* ---------- Spawning ---------- */

    function spawnObstacle() {
        const laneOrder = [0, 1, 2];

        for (let i = laneOrder.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [laneOrder[i], laneOrder[j]] = [laneOrder[j], laneOrder[i]];
        }

        for (const lane of laneOrder) {
            const blocked = obstacles.some(
                (obstacle) => obstacle.lane === lane && obstacle.y < 120
            );
            if (blocked) continue;

            const def = OBSTACLE_TYPES[Math.floor(Math.random() * OBSTACLE_TYPES.length)];

            obstacles.push({
                lane,
                x: laneX(lane) + (Math.random() * 16 - 8),
                y: -120,
                w: def.w,
                h: def.h,
                shrink: def.shrink,
                type: def.type,
                color: CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)],
                wobble: Math.random() * Math.PI * 2,
                scored: false
            });
            return;
        }
    }

    /* ---------- Update ---------- */

    function hitsPlayer(obstacle) {
        const halfW = (40 + obstacle.w * obstacle.shrink) / 2;
        const halfH = (72 + obstacle.h * obstacle.shrink) / 2;

        return (
            Math.abs(player.x - obstacle.x) < halfW &&
            Math.abs(player.y - obstacle.y) < halfH
        );
    }

    function update(dt) {
        speed = 300 + Math.min(440, distance * 0.35);
        distance += (speed * dt) / 20;
        roadOffset = (roadOffset + speed * dt) % DASH_PERIOD;

        spawnTimer -= dt;
        if (spawnTimer <= 0) {
            spawnObstacle();
            const base = Math.max(0.42, 1.15 - distance * 0.0005);
            spawnTimer = base + Math.random() * 0.25;
        }

        const targetX = laneX(player.lane);
        player.x += (targetX - player.x) * Math.min(1, dt * 14);

        for (const obstacle of obstacles) {
            obstacle.y += speed * dt;

            if (!obstacle.scored && obstacle.y - obstacle.h / 2 > player.y + player.h / 2) {
                obstacle.scored = true;
                dodges += 1;
            }

            if (hitsPlayer(obstacle)) {
                state = "over";
                return;
            }
        }

        obstacles = obstacles.filter((obstacle) => obstacle.y < H + 160);
        updateHud(false);
    }

    /* ---------- Drawing ---------- */

    function drawBackground() {
        ctx.fillStyle = "#050a14";
        ctx.fillRect(0, 0, W, H);

        const leftGlow = ctx.createLinearGradient(0, 0, ROAD_LEFT, 0);
        leftGlow.addColorStop(0, "rgba(255, 54, 209, 0.16)");
        leftGlow.addColorStop(1, "rgba(255, 54, 209, 0)");
        ctx.fillStyle = leftGlow;
        ctx.fillRect(0, 0, ROAD_LEFT, H);

        const rightGlow = ctx.createLinearGradient(W, 0, ROAD_RIGHT, 0);
        rightGlow.addColorStop(0, "rgba(0, 234, 255, 0.14)");
        rightGlow.addColorStop(1, "rgba(0, 234, 255, 0)");
        ctx.fillStyle = rightGlow;
        ctx.fillRect(ROAD_RIGHT, 0, W - ROAD_RIGHT, H);

        const road = ctx.createLinearGradient(ROAD_LEFT, 0, ROAD_RIGHT, 0);
        road.addColorStop(0, "#0a1024");
        road.addColorStop(0.5, "#0e1734");
        road.addColorStop(1, "#0a1024");
        ctx.fillStyle = road;
        ctx.fillRect(ROAD_LEFT, 0, ROAD_W, H);

        ctx.fillStyle = "rgba(0, 234, 255, 0.05)";
        ctx.fillRect(ROAD_LEFT + LANE_W - 1, 0, 2, H);
        ctx.fillRect(ROAD_LEFT + LANE_W * 2 - 1, 0, 2, H);

        ctx.save();
        ctx.shadowColor = "#00eaff";
        ctx.shadowBlur = 14;
        ctx.fillStyle = "#00eaff";
        ctx.fillRect(ROAD_LEFT, 0, 3, H);
        ctx.fillRect(ROAD_RIGHT - 3, 0, 3, H);
        ctx.restore();

        ctx.save();
        ctx.strokeStyle = "rgba(255, 54, 209, 0.45)";
        ctx.lineWidth = 2;
        ctx.setLineDash([14, 20]);
        ctx.beginPath();
        ctx.moveTo(ROAD_LEFT - 16, 0);
        ctx.lineTo(ROAD_LEFT - 16, H);
        ctx.moveTo(ROAD_RIGHT + 16, 0);
        ctx.lineTo(ROAD_RIGHT + 16, H);
        ctx.stroke();
        ctx.restore();

        const start = roadOffset;

        for (let lane = 1; lane < LANES; lane++) {
            const x = ROAD_LEFT + LANE_W * lane - 2;

            for (let y = start - DASH_PERIOD; y < H; y += DASH_PERIOD) {
                ctx.save();
                ctx.shadowColor = "rgba(0, 234, 255, 0.8)";
                ctx.shadowBlur = 8;
                ctx.fillStyle = "rgba(180, 240, 255, 0.55)";
                roundedRect(x, y, 4, DASH_HEIGHT, 2);
                ctx.fill();
                ctx.restore();
            }
        }

        const horizon = ctx.createLinearGradient(0, 0, 0, 150);
        horizon.addColorStop(0, "rgba(124, 58, 237, 0.22)");
        horizon.addColorStop(1, "rgba(124, 58, 237, 0)");
        ctx.fillStyle = horizon;
        ctx.fillRect(ROAD_LEFT, 0, ROAD_W, 150);
    }

    function drawCone(x, y) {
        ctx.save();
        ctx.translate(x, y);
        ctx.shadowColor = "#ff8c00";
        ctx.shadowBlur = 12;

        ctx.fillStyle = "#ff8c00";
        ctx.beginPath();
        ctx.moveTo(0, -17);
        ctx.lineTo(13, 11);
        ctx.lineTo(-13, 11);
        ctx.closePath();
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = "#fff3e0";
        ctx.fillRect(-6, -4, 12, 4);

        ctx.fillStyle = "#ffb703";
        roundedRect(-16, 10, 32, 6, 2);
        ctx.fill();
        ctx.restore();
    }

    function drawStone(x, y) {
        ctx.save();
        ctx.translate(x, y);
        ctx.shadowColor = "#9aa5c8";
        ctx.shadowBlur = 10;

        const gradient = ctx.createLinearGradient(-18, -16, 18, 16);
        gradient.addColorStop(0, "#8d97b8");
        gradient.addColorStop(0.5, "#5c6685");
        gradient.addColorStop(1, "#3a4360");
        ctx.fillStyle = gradient;

        ctx.beginPath();
        ctx.moveTo(-18, 9);
        ctx.lineTo(-14, -6);
        ctx.lineTo(-4, -16);
        ctx.lineTo(10, -12);
        ctx.lineTo(18, 2);
        ctx.lineTo(12, 14);
        ctx.lineTo(-8, 14);
        ctx.closePath();
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
        ctx.beginPath();
        ctx.moveTo(-11, -4);
        ctx.lineTo(-3, -13);
        ctx.lineTo(7, -9);
        ctx.lineTo(-3, -4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    function drawTree(x, y) {
        ctx.save();
        ctx.translate(x, y);

        ctx.fillStyle = "#5b3a1e";
        ctx.shadowColor = "#00e676";
        ctx.shadowBlur = 6;
        roundedRect(-5, 2, 10, 24, 3);
        ctx.fill();

        ctx.fillStyle = "#00b35c";
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(0, -10, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(-11, -2, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(11, -2, 12, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(180, 255, 210, 0.25)";
        ctx.beginPath();
        ctx.arc(-4, -14, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    function drawPuddle(x, y) {
        ctx.save();
        ctx.translate(x, y);
        ctx.shadowColor = "#009dff";
        ctx.shadowBlur = 12;

        ctx.fillStyle = "rgba(0, 157, 255, 0.34)";
        ctx.beginPath();
        ctx.ellipse(0, 0, 39, 15, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = "rgba(120, 220, 255, 0.55)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 37, 13, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "rgba(255, 255, 255, 0.2)";
        ctx.beginPath();
        ctx.ellipse(-12, -4, 13, 4, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    function drawTrafficCar(x, y, color) {
        ctx.save();
        ctx.translate(x, y);
        ctx.shadowColor = color;
        ctx.shadowBlur = 14;

        const body = ctx.createLinearGradient(-21, 0, 21, 0);
        body.addColorStop(0, "rgba(255, 255, 255, 0.18)");
        body.addColorStop(0.45, color);
        body.addColorStop(1, "rgba(0, 0, 0, 0.35)");

        ctx.fillStyle = body;
        roundedRect(-21, -40, 42, 80, 10);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = "#0a1230";
        roundedRect(-15, -30, 30, 20, 5);
        ctx.fill();
        roundedRect(-14, 15, 28, 13, 4);
        ctx.fill();

        ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
        roundedRect(-16, 32, 8, 5, 2);
        ctx.fill();
        roundedRect(8, 32, 8, 5, 2);
        ctx.fill();

        ctx.fillStyle = "rgba(255, 60, 90, 0.85)";
        roundedRect(-16, -40, 8, 4, 2);
        ctx.fill();
        roundedRect(8, -40, 8, 4, 2);
        ctx.fill();
        ctx.restore();
    }

    function drawObstacle(obstacle) {
        switch (obstacle.type) {
            case "cone":
                drawCone(obstacle.x, obstacle.y);
                break;
            case "stone":
                drawStone(obstacle.x, obstacle.y);
                break;
            case "tree":
                drawTree(obstacle.x, obstacle.y);
                break;
            case "puddle":
                drawPuddle(obstacle.x, obstacle.y);
                break;
            default:
                drawTrafficCar(obstacle.x, obstacle.y, obstacle.color);
        }
    }

    function drawPlayer() {
        ctx.save();
        ctx.translate(player.x, player.y);

        ctx.fillStyle = "#05060f";
        roundedRect(-25, -28, 7, 18, 3);
        ctx.fill();
        roundedRect(18, -28, 7, 18, 3);
        ctx.fill();
        roundedRect(-25, 12, 7, 18, 3);
        ctx.fill();
        roundedRect(18, 12, 7, 18, 3);
        ctx.fill();

        ctx.shadowColor = "#00eaff";
        ctx.shadowBlur = 20;

        const body = ctx.createLinearGradient(-20, 0, 20, 0);
        body.addColorStop(0, "#7c3aed");
        body.addColorStop(0.45, "#00eaff");
        body.addColorStop(1, "#008dff");
        ctx.fillStyle = body;
        roundedRect(-20, -40, 40, 80, 12);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = "#0a1230";
        roundedRect(-13, -26, 26, 20, 5);
        ctx.fill();
        roundedRect(-13, 10, 26, 16, 5);
        ctx.fill();

        ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
        roundedRect(-15, -37, 8, 5, 2);
        ctx.fill();
        roundedRect(7, -37, 8, 5, 2);
        ctx.fill();

        ctx.fillStyle = "rgba(255, 54, 209, 0.85)";
        roundedRect(-15, 35, 8, 4, 2);
        ctx.fill();
        roundedRect(7, 35, 8, 4, 2);
        ctx.fill();

        ctx.restore();
    }

    function draw(timestamp) {
        drawBackground();

        for (const obstacle of obstacles) {
            drawObstacle(obstacle);
        }

        drawPlayer();

        if (state === "playing") {
            const glow = 0.12 + Math.sin((timestamp || 0) / 400) * 0.04;
            ctx.fillStyle = "rgba(0, 234, 255, " + glow + ")";
            ctx.fillRect(ROAD_LEFT, H - 6, ROAD_W, 6);
        }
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
        persistBest();
        state = "idle";
        resetState();
        idleScreen();
        draw(performance.now());
    }

    /* ---------- Input ---------- */

    window.addEventListener("keydown", (event) => {
        if (ARCADE.activeView !== "racer") return;

        if (event.code === "ArrowLeft" || event.code === "KeyA") {
            event.preventDefault();
            steer(-1);
            return;
        }

        if (event.code === "ArrowRight" || event.code === "KeyD") {
            event.preventDefault();
            steer(1);
        }
    });

    leftBtn.addEventListener("click", () => steer(-1));
    rightBtn.addEventListener("click", () => steer(1));
    startBtn.addEventListener("click", startGame);

    bestEl.textContent = best + " m";
    ARCADE.registerGame("racer", { enter, stop });
})();
