const canvas = document.getElementById("sim-canvas");
const ctx = canvas.getContext("2d");
const velocityInput = document.getElementById("velocity");
const angleInput = document.getElementById("angle");
const heightInput = document.getElementById("height");
const gravityInput = document.getElementById("gravity");
const launchButton = document.getElementById("launch-button");
const clearButton = document.getElementById("clear-button");
const maxHeightEl = document.getElementById("max-height");
const rangeEl = document.getElementById("range");
const airTimeEl = document.getElementById("air-time");
const vxEl = document.getElementById("vx");
const vyEl = document.getElementById("vy");
const PADDING = 45;
let animId = null;

function calculateTrajectory(v0, angleDeg, h0, g) {
    const rad = (angleDeg * Math.PI) / 180;
    const vx = v0 * Math.cos(rad);
    const vy = v0 * Math.sin(rad);
    const airTime = (vy + Math.sqrt(vy * vy + 2 * g * h0)) / g;
    const maxHeight = h0 + (vy * vy) / (2 * g);
    const range = vx * airTime;

    return { vx, vy, airTime, maxHeight, range, h0, g };
}

function getScale(range, maxHeight) {
    const plotW = canvas.width - PADDING * 2;
    const plotH = canvas.height - PADDING * 2;
    const maxX = Math.max(range * 1.1, 10);
    const maxY = Math.max(maxHeight * 1.2, 10);
    return {
        scaleX: plotW / maxX,
        scaleY: plotH / maxY,
        maxX,
        maxY,
    };
}

function toCanvasX(x, scaleX) {
    return PADDING + x * scaleX;
}

function toCanvasY(y, scaleY) {
    return canvas.height - PADDING - y * scaleY;
}

function drawGrid(scaleX, scaleY, maxX, maxY) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1;
    ctx.fillStyle = "#94a3b8";
    ctx.font = "11px system-ui";

    const xStep = Math.pow(10, Math.floor(Math.log10(maxX))) / 2;
    for (let x = 0; x <= maxX; x += xStep) {
        const cx = toCanvasX(x, scaleX);
        ctx.beginPath();
        ctx.moveTo(cx, PADDING);
        ctx.lineTo(cx, canvas.height - PADDING);
        ctx.stroke();
        ctx.fillText(Math.round(x), cx - 6, canvas.height - PADDING + 16);
    }

    const yStep = Math.pow(10, Math.floor(Math.log10(maxY))) / 2;
    for (let y = 0; y <= maxY; y += yStep) {
        const cy = toCanvasY(y, scaleY);
        ctx.beginPath();
        ctx.moveTo(PADDING, cy);
        ctx.lineTo(canvas.width - PADDING, cy);
        ctx.stroke();
        ctx.fillText(Math.round(y), PADDING - 30, cy + 4);
    }

    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(PADDING, PADDING);
    ctx.lineTo(PADDING, canvas.height - PADDING);
    ctx.lineTo(canvas.width - PADDING, canvas.height - PADDING);
    ctx.stroke();
}

function updateStats(data) {
    maxHeightEl.textContent = data.maxHeight.toFixed(2);
    rangeEl.textContent = data.range.toFixed(2);
    airTimeEl.textContent = data.airTime.toFixed(2);
    vxEl.textContent = data.vx.toFixed(2);
    vyEl.textContent = data.vy.toFixed(2);
}

function launch() {
    if (animId) cancelAnimationFrame(animId);
    const v0 = Math.max(0.1, Number(velocityInput.value) || 0);
    const angle = Math.min(90, Math.max(0, Number(angleInput.value) || 0));
    const h0 = Math.max(0, Number(heightInput.value) || 0);
    const g = Math.max(0.1, Number(gravityInput.value) || 9.81);
    const data = calculateTrajectory(v0, angle, h0, g);
    updateStats(data);
    const { scaleX, scaleY, maxX, maxY } = getScale(data.range, data.maxHeight);
    const startTime = performance.now();

    function frame(now) {
        const t = Math.min((now -startTime) / 1000, data.airTime);
        drawGrid(scaleX, scaleY, maxX, maxY);

        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        const steps = 60;
        for (let i = 0; i<= steps; i++) {
            const st = (t * i) / steps;
            const sx = data.vx * st;
            const sy = data.h0 + data.vy * st - 0.5 * data.g * st * st;
            const cx = toCanvasX(sx, scaleX);
            const cy = toCanvasY(sy, scaleY);
            if (i === 0) ctx.moveTo(cx, cy);
            else ctx.lineTo(cx, cy);
        }
        ctx.stroke();

        const px = data.vx * t;
        const py = Math.max(0, data.h0 + data.vy * t - 0.5 * data.g * t * t);
        ctx.fillStyle = "#facc15";
        ctx.beginPath();
        ctx.arc(toCanvasX(px, scaleX), toCanvasY(py, scaleY), 6, 0, Math.PI * 2);
        ctx.fill();

        if (t < data.airTime) {
            animId = requestAnimationFrame(frame);
        } else {
            animId = null;
        }
    }

    animId = requestAnimationFrame(frame);
}

function clearCanvas() {
    if (animId) cancelAnimationFrame(animId);
    animId = null;
    drawGrid(1, 1, 100, 50);
    maxHeightEl.textContent = "0.00";
    rangeEl.textContent = "0.00";
    airTimeEl.textContent = "0.00";
    vxEl.textContent = "0.00";
    vyEl.textContent = "0.00";
}
launchButton.addEventListener("click", launch);
clearButton.addEventListener("click", clearCanvas);

clearCanvas();