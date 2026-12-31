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
const modeButtons = document.querySelectorAll(".mode-button");
const forwardInputs = document.getElementById("forward-inputs");
const solverInputs = document.getElementById("solver-inputs");
const targetRangeInput = document.getElementById("target-range");
const targetTimeInput = document.getElementById("target-time");
const viOutEl = document.getElementById("vi-out");
const angleOutEl = document.getElementById("angle-out");
const PADDING = 45;
let animId = null;
let currentMode = "projectile";
let currentScale = {scaleX: 1, scaleY: 1, maxX: 100, maxY: 50};
let displayHeight = Number(heightInput.value) || 0;
let displayAngle = Number(angleInput.value) || 45;
let lastData = null;
let trajectoryPoints = [];
let hoverPoint = null;
let airTimeNow = 0;
let puffAlpha = 0;
let recoil = 0;
let cannonScaleX = 1;
let cannonScaleY = 1;
let sparks = [];
let smoke = [];

function calculateTrajectory(v0, angleDeg, h0, g) {


    const rad = (angleDeg * Math.PI) / 180;
    const vx = v0 * Math.cos(rad);
    const vy = v0 * Math.sin(rad);
    const airTime = (vy + Math.sqrt(vy * vy + 2 * g * h0)) / g;
    const maxHeight = h0 + (vy * vy) / (2 * g);
    const range = vx * airTime;

    return { v0, angleDeg, vx, vy, airTime, maxHeight, range, h0, g };
}

function solveFromTargets(range, airTime, h0, g) {
        const vx = range / airTime;
        const vy = (0.5 * g * airTime * airTime - h0) / airTime;
        const v0 = Math.sqrt(vx * vx + vy * vy);
        const angleDeg = (Math.atan2(vy, vx) * 180) / Math.PI;
        const maxHeight = vy > 0 ? h0 + (vy * vy) / (2 * g) : h0;
        return {v0, angleDeg, vx, vy, airTime, maxHeight, range, h0, g};
}

function setMode(mode) {
    currentMode = mode;
    modeButtons.forEach(button => button.classList.toggle("active", button.dataset.mode === mode));
    forwardInputs.classList.toggle("hidden", mode === "solver");
    solverInputs.classList.toggle("hidden", mode !== "solver");

    if (mode === "vertical") {
        angleInput.value = 90;
        angleInput.disabled = true;
    } else if (mode === "horizontal") {
        angleInput.value = 0;
        angleInput.disabled = true;
    } else {
        angleInput.disabled = false;
    }
    hoverPoint = null;
}

modeButtons.forEach(button => button.addEventListener("click", () => setMode(button.dataset.mode)));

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
    if (currentMode === "vertical") return canvas.width / 2;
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
        const cx = PADDING + x * scaleX;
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

function drawCannonAndPillar(heightMeters, angleDeg, scaleX, scaleY) {
    const groundY = canvas.height - PADDING;
    const baseX = currentMode === "vertical" ? canvas.width / 2 : toCanvasX(0, scaleX);
    const topY = toCanvasY(heightMeters, scaleY);

    if (heightMeters > 0.2) {
        ctx.fillStyle = "#475569";
        ctx.fillRect(baseX - 14, topY, 28, groundY - topY);
        ctx.fillStyle = "#64748b";
        ctx.fillRect(baseX - 18, topY - 4, 36, 6);
    }

    ctx.save();
    ctx.translate(baseX, topY - 8);
    ctx.rotate((-angleDeg * Math.PI) / 180);
    ctx.scale(cannonScaleX, cannonScaleY);
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(-8 - recoil, -7, 34, 14);
    if (puffAlpha > 0) {
        ctx.fillStyle = `rgba(255, 248, 196, ${puffAlpha})`;
        ctx.beginPath();
        ctx.arc(36, 0, 12 * (1.2 - puffAlpha * 0.5), 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = "#334155";
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(baseX, topY - 6, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
}

function spawnShootEffects(baseX, topY, angleDeg) {
    const rad = (-angleDeg * Math.PI) / 180;
    const muzzleX = baseX + Math.cos(rad) * 30;
    const muzzleY = topY - 8 + Math.sin(rad) * 30;

    for (let i = 0; i < 16; i++) {
        const spread = rad + (Math.random() - 0.5) * 0.7;
        const speed = 2 + Math.random() * 4.5;
        sparks.push({
            x: muzzleX,
            y: muzzleY,
            vx: Math.cos(spread) * speed, 
            vy: Math.sin(spread) * speed,
            life: 1,
            color: Math.random() > 0.4 ? "#facc15" : "#fb923c"
        }); 
    }
    for (let i = 0; i < 10; i++) {
        const spread = rad + (Math.random() - 0.5) * 0.9;
        const speed = 0.6 + Math.random() * 1.6;
        smoke.push({
            x: muzzleX,
            y: muzzleY,
            vx: Math.cos(spread) * speed,
            vy: Math.sin(spread) * speed - 0.5,
            radius: 5 + Math.random() * 5,
            alpha: 0.75
        });
    }
}

function drawEffects() {
    for (let i = smoke.length - 1; i >= 0; i--) {
        const s = smoke[i];
        s.x += s.vx;
        s.y += s.vy;
        s.radius += 0.35;
        s.alpha -= 0.018;
        if (s.alpha <= 0) { smoke.splice(i, 1); continue; }
        ctx.fillStyle = `rgba(203, 213, 225, ${s.alpha})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fill();
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.12;
        sp.life -= 0.04;
        if (sp.life <= 0) { sparks.splice(i, 1); continue; }
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = sp.life;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
    }
}

function drawHoverTooltip() {
        if (!hoverPoint) return;
        const { cx, cy, x, y, t } = hoverPoint;
        ctx.fillStyle = "#f8fafc";
        ctx.beginPath();
        ctx.arc(cx, cy, 5, 0, Math.PI * 2);
        ctx.fill();

        const text1 = `t: ${t.toFixed(2)} s`;
        const text2 = `x: ${x.toFixed(2)} m | y: ${y.toFixed(2)} m`;
        ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
        ctx.fillRect(cx + 12, cy - 42, 145, 38);
        ctx.fillStyle = "#f8fafc";
        ctx.fillText(text1, cx + 18, cy - 26);
        ctx.fillStyle = "#7dd3fc";
        ctx.fillText(text2, cx + 18, cy - 11);
}


function updateStats(data) {
    maxHeightEl.textContent = data.maxHeight.toFixed(2);
    rangeEl.textContent = data.range.toFixed(2);
    airTimeEl.textContent = data.airTime.toFixed(2);
    vxEl.textContent = data.vx.toFixed(2);
    vyEl.textContent = data.vy.toFixed(2);
    viOutEl.textContent = data.v0.toFixed(2);
    angleOutEl.textContent = data.angleDeg.toFixed(2);
}

function launch() {
    if (animId) cancelAnimationFrame(animId);
    const v0 = Math.max(0.1, Number(velocityInput.value) || 0);
    const angle = Math.min(90, Math.max(0, Number(angleInput.value) || 0));
    const h0 = Math.max(0, Number(heightInput.value) || 0);
    const g = Math.max(0.1, Number(gravityInput.value) || 9.81);
    let data;
    if (currentMode === "solver") {
        const r = Math.max(0, Number(targetRangeInput.value) || 0);
        const t = Math.max(0.1, Number(targetTimeInput.value) || 0.1);
        data = solveFromTargets(r, t, h0, g);
        velocityInput.value = data.v0.toFixed(2);
        angleInput.value = data.angleDeg.toFixed(2);
    } else {
        data = calculateTrajectory(v0, angle, h0, g);
    }
    lastData = data;
    displayHeight = data.h0;
    displayAngle = data.angleDeg;
    puffAlpha = 0.9;
    recoil = 8;

    updateStats(data);
    const { scaleX, scaleY, maxX, maxY } = getScale(data.range, data.maxHeight);
    const startTime = performance.now();
    let fired = false;
    const chargeDuration = 0.16;

    function frame(now) {
        const elapsed = (now - startTime) / 1000;

        if (elapsed < chargeDuration) {
            const p = elapsed / chargeDuration;
            cannonScaleX = 1 - 0.25 * p;
            cannonScaleY = 1 + 0.125 * p;
            drawGrid(scaleX, scaleY, maxX, maxY);
            drawCannonAndPillar(displayHeight, displayAngle, scaleX, scaleY);
            animId = requestAnimationFrame(frame);
            return;
        }

        if (!fired) {
            fired = true;
            cannonScaleX = 1.28;
            cannonScaleY = 0.85;
            const baseX = currentMode === "vertical" ? canvas.width / 2 : toCanvasX(0, scaleX);
            spawnShootEffects(baseX, toCanvasY(displayHeight, scaleY), displayAngle);
        }

        cannonScaleX += (1 - cannonScaleX) * 0.18;
        cannonScaleY += (1 - cannonScaleY) * 0.18;
        const t = Math.min(elapsed - chargeDuration, data.airTime);

        drawGrid(scaleX, scaleY, maxX, maxY);

        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        const steps = 60;
        trajectoryPoints = [];
        for (let i = 0; i <= steps; i++) {
            const st = (t * i) / steps;
            const sx = data.vx * st;
            const sy = data.h0 + data.vy * st - 0.5 * data.g * st * st;
            const cx = toCanvasX(sx, scaleX);
            const cy = toCanvasY(sy, scaleY);
            trajectoryPoints.push({ x: sx, y: sy, t: st, cx, cy });
            if (i === 0) ctx.moveTo(cx, cy);
            else ctx.lineTo(cx, cy);
        }
        ctx.stroke();

       const px = data.vx * t;
        const py = Math.max(0, data.h0 + data.vy * t - 0.5 * data.g * t * t);
        puffAlpha = Math.max(0, puffAlpha - 0.05);
        recoil = Math.max(0, recoil - 0.6);
        drawCannonAndPillar(displayHeight, displayAngle, scaleX, scaleY);
        drawEffects();
        drawHoverTooltip();
        ctx.fillStyle = "#facc15";
        ctx.beginPath();
        ctx.arc(toCanvasX(px, scaleX), toCanvasY(py, scaleY), 6, 0, Math.PI * 2);
        ctx.fill();

        if (t < data.airTime || sparks.length > 0 || smoke.length > 0) {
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
    lastData = null;
    trajectoryPoints = [];
    hoverPoint = null;
    drawGrid(1, 1, 100, 50);
    maxHeightEl.textContent = "0.00";
    rangeEl.textContent = "0.00";
    airTimeEl.textContent = "0.00";
    vxEl.textContent = "0.00";
    vyEl.textContent = "0.00";
    viOutEl.textContent = "0.00";
    angleOutEl.textContent = "0.00";
    displayHeight = Number(heightInput.value) || 0;
    displayAngle = Number(angleInput.value) || 45;
    drawCannonAndPillar(displayHeight, displayAngle, 1, 1);
}

launchButton.addEventListener("click", launch);
clearButton.addEventListener("click", clearCanvas);
document.querySelectorAll(".gravity-presets button").forEach(button => {
    button.addEventListener("click", () => {
        gravityInput.value = button.dataset.g;
    });
});
angleInput.addEventListener("input", () => {
    if (animId) return;
    displayAngle = Math.min(90, Math.max(0, Number(angleInput.value) || 0));
    displayHeight = Math.max(0, Number(heightInput.value) || 0);
    drawGrid(1, 1, 100, 50);
    drawCannonAndPillar(displayHeight, displayAngle, 1, 1);
});

canvas.addEventListener("mousemove", (e) => {
    if (trajectoryPoints.length === 0) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    hoverPoint = trajectoryPoints.find(pt => Math.hypot(pt.cx - mx, pt.cy - my) < 12) || null;
    if (!animId && lastData) {
        const { scaleX, scaleY, maxX, maxY } = getScale(lastData.range, lastData.maxHeight);
        drawGrid(scaleX, scaleY, maxX, maxY);
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        trajectoryPoints.forEach((pt, i) => i === 0 ? ctx.moveTo(pt.cx, pt.cy) : ctx.lineTo(pt.cx, pt.cy));
        ctx.stroke();
        drawCannonAndPillar(displayHeight, displayAngle, scaleX, scaleY);
        drawHoverTooltip();
        const lastPt = trajectoryPoints[trajectoryPoints.length - 1];
        ctx.fillStyle = "#facc15";
        ctx.beginPath();
        ctx.arc(lastPt.cx, lastPt.cy, 6, 0, Math.PI * 2);
        ctx.fill();
    }
});

clearCanvas();
