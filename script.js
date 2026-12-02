
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const nextCanvas = document.getElementById("nextCanvas");
const nextCtx = nextCanvas.getContext("2d");

const holdCanvas = document.getElementById("holdCanvas");
const holdCtx = holdCanvas.getContext("2d");

const COLS = 10;
const ROWS = 20;
const SIZE = 30;


const colors = [
    "#FF1744", 
    "#FF9100", 
    "#FFEA00", 
    "#00E676", 
    "#00E5FF", 
    "#2979FF", 
    "#D500F9"  
];


const shapes = [
    [[1,1,1,1]],
    [[1,0,0],[1,1,1]],
    [[0,0,1],[1,1,1]],
    [[1,1],[1,1]],
    [[0,1,1],[1,1,0]],
    [[0,1,0],[1,1,1]],
    [[1,1,0],[0,1,1]]
];

let board;
let currentPiece = null;
let nextPiece = null;
let holdPiece = null;

let score = 0;
let level = 1;
let lines = 0;

let highScore =
    Number(localStorage.getItem("tetrisHighScore")) || 0;

let running = false;
let paused = false;
let canHold = true;

let timer = null;
let pieceBag = [];

function createBoard() {
    return Array.from(
        { length: ROWS },
        () => Array(COLS).fill(null)
    );
}



function shuffleBag() {
    pieceBag = shapes.map((shape, index) => ({
        shape: shape.map(row => [...row]),
        color: colors[index]
    }));

    for (let i = pieceBag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));

        [pieceBag[i], pieceBag[j]] =
            [pieceBag[j], pieceBag[i]];
    }
}

function randomPiece() {
    if (pieceBag.length === 0) {
        shuffleBag();
    }

    const piece = pieceBag.pop();

    return {
        shape: piece.shape.map(row => [...row]),
        color: piece.color
    };
}



function startGame() {
    clearInterval(timer);

    board = createBoard();

    score = 0;
    level = 1;
    lines = 0;

    running = true;
    paused = false;
    canHold = true;

    holdPiece = null;
    pieceBag = [];

    nextPiece = randomPiece();

    document.getElementById("message").textContent =
        "GOOD LUCK!";

    document.getElementById("pauseBtn").textContent =
        "Ⅱ PAUSE";

    updateInfo();
    drawHold();

    spawnPiece();
    setSpeed();
}



function spawnPiece() {
    if (!running) return;

    currentPiece = nextPiece;
    nextPiece = randomPiece();

    currentPiece.x = Math.floor(
        (COLS - currentPiece.shape[0].length) / 2
    );

    currentPiece.y = 0;

    canHold = true;

    if (collision(
        currentPiece.x,
        currentPiece.y,
        currentPiece.shape
    )) {
        gameOver();
    }

    draw();
}



function collision(px, py, shape) {
    for (let r = 0; r < shape.length; r++) {
        for (let c = 0; c < shape[r].length; c++) {

            if (!shape[r][c]) continue;

            const nx = px + c;
            const ny = py + r;

            if (
                nx < 0 ||
                nx >= COLS ||
                ny >= ROWS
            ) {
                return true;
            }

            if (ny >= 0 && board[ny][nx]) {
                return true;
            }
        }
    }

    return false;
}



function move(direction) {
    if (!running || paused || !currentPiece) return;

    const newX = currentPiece.x + direction;

    if (!collision(
        newX,
        currentPiece.y,
        currentPiece.shape
    )) {
        currentPiece.x = newX;
    }

    draw();
}



function rotate() {
    if (!running || paused || !currentPiece) return;

    const rotated = currentPiece.shape[0].map(
        (_, i) => currentPiece.shape
            .map(row => row[i])
            .reverse()
    );

    const kicks = [0, -1, 1, -2, 2];

    for (const offset of kicks) {
        if (!collision(
            currentPiece.x + offset,
            currentPiece.y,
            rotated
        )) {
            currentPiece.x += offset;
            currentPiece.shape = rotated;
            break;
        }
    }

    draw();
}



function moveDown() {
    if (!running || paused || !currentPiece) return;

    if (!collision(
        currentPiece.x,
        currentPiece.y + 1,
        currentPiece.shape
    )) {
        currentPiece.y++;
        score++;

        updateInfo();
        draw();
    } else {
        lockPiece();
    }
}



function hardDrop() {
    if (!running || paused || !currentPiece) return;

    let distance = 0;

    while (!collision(
        currentPiece.x,
        currentPiece.y + 1,
        currentPiece.shape
    )) {
        currentPiece.y++;
        distance++;
    }

    score += distance * 2;

    lockPiece();
}



function holdBlock() {
    if (
        !running ||
        paused ||
        !currentPiece ||
        !canHold
    ) {
        return;
    }

    const tempPiece = {
        shape: currentPiece.shape.map(row => [...row]),
        color: currentPiece.color
    };

    if (holdPiece === null) {

        holdPiece = tempPiece;

        spawnPiece();

    } else {

        const oldHold = holdPiece;

        holdPiece = tempPiece;

        currentPiece = {
            shape: oldHold.shape.map(row => [...row]),
            color: oldHold.color,
            x: Math.floor(
                (COLS - oldHold.shape[0].length) / 2
            ),
            y: 0
        };

        if (collision(
            currentPiece.x,
            currentPiece.y,
            currentPiece.shape
        )) {
            gameOver();
            return;
        }
    }

    canHold = false;

    drawHold();
    draw();
}



function lockPiece() {
    if (!currentPiece) return;

    let toppedOut = false;

    currentPiece.shape.forEach((row, r) => {
        row.forEach((value, c) => {
            if (value) {
                const x = currentPiece.x + c;
                const y = currentPiece.y + r;

                if (y < 0) {
                    toppedOut = true;
                } else {
                    board[y][x] = currentPiece.color;
                }
            }
        });
    });

    if (toppedOut) {
        gameOver();
        return;
    }

    clearLines();

    if (running) {
        spawnPiece();
    }

    updateInfo();
    draw();
}



function clearLines() {
    let cleared = 0;

    for (let r = ROWS - 1; r >= 0; r--) {
        if (board[r].every(cell => cell !== null)) {
            board.splice(r, 1);
            board.unshift(Array(COLS).fill(null));

            cleared++;
            r++;
        }
    }

    if (cleared > 0) {
        const points = [0, 100, 300, 500, 800];

        score += points[cleared] * level;
        lines += cleared;

        const previousLevel = level;

        level = Math.floor(lines / 10) + 1;

        if (level > previousLevel) {
            document.getElementById("message").textContent =
                "LEVEL UP! LEVEL " + level;

            setSpeed();
        } else {
            const messages = [
                "",
                "SINGLE! NICE!",
                "DOUBLE! AWESOME!",
                "TRIPLE! AMAZING!",
                "TETRIS! INCREDIBLE!"
            ];

            document.getElementById("message").textContent =
                messages[cleared];
        }
    }
}



function setSpeed() {
    clearInterval(timer);

    if (running && !paused) {
        const speed = Math.max(
            80,
            700 - (level - 1) * 55
        );

        timer = setInterval(moveDown, speed);
    }
}


function pauseGame() {
    if (!running) return;

    paused = !paused;

    if (paused) {
        clearInterval(timer);

        document.getElementById("message").textContent =
            "GAME PAUSED";

        document.getElementById("pauseBtn").textContent =
            "RESUME";
    } else {
        document.getElementById("message").textContent =
            "GAME RESUMED";

        document.getElementById("pauseBtn").textContent =
            "Ⅱ PAUSE";

        setSpeed();
    }

    draw();
}



function gameOver() {
    running = false;
    paused = false;

    clearInterval(timer);

    if (score > highScore) {
        highScore = score;

        localStorage.setItem(
            "tetrisHighScore",
            highScore
        );
    }

    document.getElementById("message").textContent =
        "GAME OVER! FINAL SCORE: " + score;

    document.getElementById("pauseBtn").textContent =
        "Ⅱ PAUSE";

    updateInfo();
    draw();
}



function updateInfo() {
    document.getElementById("score").textContent = score;
    document.getElementById("level").textContent = level;
    document.getElementById("lines").textContent = lines;

    document.getElementById("highScore").textContent =
        Math.max(highScore, score);
}




function drawCell(context, x, y, color, size, ghost = false) {

    context.save();

    if (ghost) {
        context.globalAlpha = 0.25;
        context.fillStyle = color;
        context.fillRect(x, y, size - 1, size - 1);

        context.globalAlpha = 1;
        context.strokeStyle = color;
        context.lineWidth = 2;

        context.shadowColor = color;
        context.shadowBlur = 12;

        context.strokeRect(
            x + 1,
            y + 1,
            size - 3,
            size - 3
        );

        context.restore();
        return;
    }

  
    context.shadowColor = color;
    context.shadowBlur = 12;

    context.fillStyle = color;

    context.fillRect(
        x + 1,
        y + 1,
        size - 2,
        size - 2
    );

    
    context.shadowBlur = 0;

    context.fillStyle = "rgba(255,255,255,0.55)";

    context.fillRect(
        x + 4,
        y + 3,
        size - 9,
        4
    );

    
    context.fillStyle = "rgba(0,0,0,0.2)";

    context.fillRect(
        x + 3,
        y + size - 6,
        size - 6,
        3
    );

   
    context.strokeStyle = "rgba(255,255,255,0.65)";
    context.lineWidth = 1;

    context.strokeRect(
        x + 1,
        y + 1,
        size - 2,
        size - 2
    );

    context.restore();
}



function drawGhost() {
    if (!currentPiece) return;

    let ghostY = currentPiece.y;

    while (!collision(
        currentPiece.x,
        ghostY + 1,
        currentPiece.shape
    )) {
        ghostY++;
    }

    currentPiece.shape.forEach((row, r) => {
        row.forEach((value, c) => {
            if (value) {
                drawCell(
                    ctx,
                    (currentPiece.x + c) * SIZE,
                    (ghostY + r) * SIZE,
                    currentPiece.color,
                    SIZE,
                    true
                );
            }
        });
    });
}



function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#050916";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "#17213a";
    ctx.lineWidth = 1;

    if (board) {
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {

                ctx.strokeRect(
                    c * SIZE,
                    r * SIZE,
                    SIZE,
                    SIZE
                );

                if (board[r][c]) {
                    drawCell(
                        ctx,
                        c * SIZE,
                        r * SIZE,
                        board[r][c],
                        SIZE
                    );
                }
            }
        }
    }

    if (currentPiece && running) {
        drawGhost();
    }

    if (currentPiece) {
        currentPiece.shape.forEach((row, r) => {
            row.forEach((value, c) => {
                if (value) {
                    drawCell(
                        ctx,
                        (currentPiece.x + c) * SIZE,
                        (currentPiece.y + r) * SIZE,
                        currentPiece.color,
                        SIZE
                    );
                }
            });
        });
    }

    drawNext();

    if (paused) {
        ctx.fillStyle = "rgba(0,0,0,0.65)";
        ctx.fillRect(0, 0, 300, 600);

        ctx.fillStyle = "#00eaff";
        ctx.font = "bold 25px Arial";
        ctx.textAlign = "center";
        ctx.fillText("PAUSED", 150, 300);
    }

    if (!running && currentPiece && !paused) {
        ctx.fillStyle = "rgba(0,0,0,0.65)";
        ctx.fillRect(0, 0, 300, 600);

        ctx.fillStyle = "#ff5252";
        ctx.font = "bold 25px Arial";
        ctx.textAlign = "center";
        ctx.fillText("GAME OVER", 150, 285);

        ctx.fillStyle = "#ffffff";
        ctx.font = "12px Arial";
        ctx.fillText(
            "PRESS START TO PLAY AGAIN",
            150,
            315
        );
    }
}



function drawNext() {
    nextCtx.clearRect(0, 0, 120, 100);

    if (!nextPiece) return;

    drawPreview(nextCtx, nextPiece);
}



function drawHold() {
    holdCtx.clearRect(0, 0, 120, 100);

    if (!holdPiece) return;

    drawPreview(holdCtx, holdPiece);
}



function drawPreview(context, piece) {
    const shape = piece.shape;
    const size = 20;

    const offsetX =
        (120 - shape[0].length * size) / 2;

    const offsetY =
        (100 - shape.length * size) / 2;

    shape.forEach((row, r) => {
        row.forEach((value, c) => {
            if (value) {
                drawCell(
                    context,
                    offsetX + c * size,
                    offsetY + r * size,
                    piece.color,
                    size
                );
            }
        });
    });
}



document.addEventListener("keydown", function(event) {

    // Tetris input must only work while the Tetris view is the active one.
    if (window.ARCADE && window.ARCADE.activeView !== "tetris") {
        return;
    }

    const controls = [
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "Space"
    ];

    if (controls.includes(event.code)) {
        event.preventDefault();
    }

    if (event.code === "ArrowLeft") {
        move(-1);
    }

    if (event.code === "ArrowRight") {
        move(1);
    }

    if (event.code === "ArrowUp") {
        if (!event.repeat) rotate();
    }

    if (event.code === "ArrowDown") {
        moveDown();
    }

    if (event.code === "Space") {
        if (!event.repeat) hardDrop();
    }

    if (
        event.code === "ShiftLeft" ||
        event.code === "ShiftRight" ||
        event.key.toLowerCase() === "c"
    ) {
        if (!event.repeat) holdBlock();
    }

    if (event.key.toLowerCase() === "p") {
        if (!event.repeat) pauseGame();
    }
});




function bindButton(id, handler) {
    const element = document.getElementById(id);
    if (element) {
        element.onclick = handler;
    }
}

bindButton("startBtn", startGame);

bindButton("pauseBtn", pauseGame);

bindButton("leftBtn", () => move(-1));

bindButton("rightBtn", () => move(1));

bindButton("rotateBtn", rotate);

bindButton("downBtn", moveDown);

bindButton("dropBtn", hardDrop);

bindButton("holdBtn", holdBlock);



// When the player leaves the Tetris view, freeze the falling-piece loop.
window.addEventListener("arcade:view-change", function(event) {
    if (event.detail.view !== "tetris" && running && !paused) {
        pauseGame();
    }
});



board = createBoard();

nextPiece = randomPiece();

currentPiece = null;

updateInfo();
draw();
drawNext();
drawHold();
