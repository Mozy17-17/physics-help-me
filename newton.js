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
const showVectorsInput = document.getElementById("show-vectors");
const keepGhostsInput = document.getElementById("keep-ghosts");
const vyBar = document.getElementById("vy-bar");
const vxBar = document.getElementById("vx-bar");
const vyBarVal = document.getElementById("vx-bar-val");
const vxBarVal = document.getElementById("vx-bar-val");
const airDragInput = document.getElementById("air-drag");
const windSpeedInput = document.getElementById("wind-speed");
const windValEl = document.getElementById("wind-val");
const pauseButton = document.getElementById("pause-button");
const timeScaleSelect = document.getElementById("time-scale");
const scoreRow = document.getElementById("score-row");
const scoreOutEl = document.getElementById("score-out");
const keBar = document.getElementById("ke-bar");
const peBar = document.getElementById("pe-bar");
const keBarVal = document.getElementById("ke-bar-val");
const peBarVal = document.getElementById("pe-bar-val");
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
let audioCtx = null;
let ghostTrails = [];
let dust = [];
let shakeTime = 0;
let impactDone = false;
let targetX = 60;
let targetHit = false;
let targetY = 0;
let targetMoving = false;
let targetBaseX = 60;
let score = 0;
let streak = 0;
let isPaused = false;
let simTime = 0;
let lastFrameNow = 0;
let simSamples = [];
let apexPoint = null;

function playBoom(){
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const now = audioCtx.currentTime;

    const osc = audioCtx.createOscillator();
    const oscGain = audioCtx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.28);
    oscGain.gain.setValueAtTime(0.45, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(oscGain).connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.3);

    const bufferSize = audioCtx.sampleRate * 0.22;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;
    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(900, now);
    const nGain = audioCtx.createGain();
    nGain.gain.setValueAtTime(0.18, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    noise.connect(filter).connect(nGain).connect(audioCtx.destination);
    noise.start(now);
}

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

function simulatePath(v0, angleDeg, h0, g, useDrag, wind) {
    const rad = (angleDeg * Math.PI) / 180;
    const vx0 = v0 * Math.cos(rad);
    const vy0 = v0 * Math.sin(rad);
    const dt = 0.015;
    const dragK = useDrag ? 0.045 : 0;

    let x = 0, y = h0, vx = vx0, vy = vy0, t = 0;
    let maxHeight = h0;
    let apex = { x: 0, y: h0, t: 0};
    const samples = [{ x, y, vx, vy, t }];

    while (t < 60) {
        const relVx = vx - wind;
        const speed = Math.hypot(relVx, vy);
        const ax = -dragK * relVx * speed;
        const ay = -g - dragK * vy * speed;

        vx += ax = dt;
        vy += ay * dt;
        x += vx * dt;
        y += vy * dt;
        t += dt;
        
        if (y > maxHeight) {
            maxHeight = y;
            apex = { x, y, t };
        }
        if (y <= 0 && t > 0.02) {
            samples.push({ x, y: 0, vx, vy, t });
            break;
        }
        samples.push({ x, y, vx, vy, t });
    }

    const last = samples[samples.length - 1];
    return {
        v0, angleDeg, vx: vx0, vy: vy0,
        airTime: last.t,
        maxHeight,
        range: last.x,
        h0, g,
        samples,
        apex
    }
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
    scoreRow.classList.toggle("hidden", mode != "target");
    if (mode === "target") {
        spawnNewTarget();
        const previewScale = getScale(Math.max(targetBaseX + 12, 80), Math.max(targetY + 15, 40));
        drawGrid(previewScale.scaleX, previewScale.scaleY, previewScale.maxX, previewScale.maxY);
        drawTargetRing(previewScale.scaleX, previewScale.scaleY);
        drawCannonAndPillar(displayHeight, displayAngle, previewScale.scaleX, previewScale.scaleY);
    } else {
        targetHit = false;
        clearCanvas();
    }
}
modeButtons.forEach(button => button.addEventListener("click", () => setMode(button.dataset.mode)));

function getScale(range, maxHeight) {
    const plotW = canvas.width - PADDING * 2;
    const plotH = canvas.height - PADDING * 2;
    const maxX = Math.max(range * 1.1, 10);
    const maxY = Math.max(maxHeight * 1.2, 10);
    const uniformScale = Math.min(plotW / maxX, plotH / maxY);
    return {
        scaleX: uniformScale,
        scaleY: uniformScale,
        maxX: plotW / uniformScale,
        maxY: plotH / uniformScale,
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
    ctx.translate(baseX, topY);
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
    ctx.arc(baseX, topY, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
}

function spawnShootEffects(baseX, topY, angleDeg) {
    const rad = (-angleDeg * Math.PI) / 180;
    const muzzleX = baseX + Math.cos(rad) * 30;
    const muzzleY = topY + Math.sin(rad) * 30;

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

function spawnImpactDust(cx, cy) {
    for (let i = 0; i < 14; i++) {
        dust.push({
            x: cx,
            y: cy,
            vx: (Math.random() - 0.5) * 4,
            vy: -Math.random() * 3.5 - 0.5,
            radius: 3 + Math.random() * 4,
            alpha: 0.75
        });
    }
}

function drawDust() {
    for (let i = dust.length - 1; i >= 0; i--) {
        const d = dust[i];
        d.x += d.vx;
        d.y += d.vy;
        d.vy += 0.14;
        d.alpha -= 0.025;
        if (d.alpha <= 0) { dust.splice(i, 1); continue; }
        ctx.fillStyle = `rgba(148, 163, 184, ${d.alpha})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawGhostTrails(scaleX, scaleY) {
    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.5;
    ghostTrails.forEach(trail => {
        ctx.strokeStyle = `rgba(148, 163, 184, 0.35)`;
        ctx.beginPath();
        trail.forEach((pt, i) => {
            const cx = PADDING + pt.x * scaleX;
            const cy = toCanvasY(pt.y, scaleY);
            if (i === 0) ctx.moveTo(cx, cy);
            else ctx.lineTo(cx, cy);
        });
        ctx.stroke();
    });
    ctx.restore();
}

function drawTargetRing(scaleX) {
    if (currentMode !== "target") return;
    const tx = toCanvasX(targetX, scaleX);
    const ty = canvas.height - PADDING;
    ctx.save();
    ctx.fillStyle = targetHit ? "#22c55e" : "#ef4444";
    ctx.fillRect(tx - 6, ty - 5, 12, 6);
    ctx.font = "11px system-ui";
    ctx.fillStyle = targetHit ? "#4ade80" : "#fca5a5";
    ctx.fillText(targetHit ? "HIT!" : `${targetX}m`, tx - 14, ty - 12);
    ctx.restore();
}

function spawnNewTarget() {
    targetBaseX = Math.round(25 + Math.random() * 65);
    targetX = targetBaseX;
    targetY = Math.random() > 0.6 ? Math.round(4 + Math.random() * 14) : 0;
    targetMoving = Math.random() > 0.65;
    targetHit = false;
}

function drawTargetRing(scaleX, scaleY = scaleX) {
    if (currentMode !== "target") return;
    const tx = toCanvasX(targetX, scaleX);
    const ty = toCanvasY(targetY, scaleY);
    const groundY = canvas.height - PADDING;

    ctx.save();
    if (targetY > 0) {
        ctx.fillStyle = "#475569";
        ctx.fillRect(tx - 4, ty, 8, groundY - ty);
    }
    ctx.fillStyle = targetHit ? "#22c55e" : "#ef4444";
    ctx.fillRect(tx - 16, ty - 5, 32, 6);
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(tx = 6, ty - 5, 12, 6);
    ctx.font = "11px system-ui";
    ctx.fillStyle = targetHit ? "#4ade80" : "#fca5a5";
    ctx.fillText(targetHit ? "HIT!" : `${Math.round(targetX)}m${targetY > 0 ? ` (${targetY}m ↑)` : ""}`, tx - 18, ty - 12);
    ctx.restore();
}

function drawApexMarker(scaleX, scaleY) {
     if (!apexPoint || currentMode === "horizontal") return;
     const cx = toCanvasX(apexPoint.x, scaleX);
     const cy = toCanvasY(apexPoint.y, scaleY);
     ctx.save();
     ctx.fillStyle = "#c084fc";
     ctx.beginPath();
     ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
     ctx.fill();
     ctx.font = "11px system-ui";
     ctx.fillStyle = "#e9d5ff";
     ctx.fillText(`peak: ${apexPoint.y.toFixed(2)} m`, cx - 28, cy - 10);
     ctx.restore();
}

function updateLiveBars(data, vx, vy, y) {
    const maxVy = Math.max(Math.abs(data.vy), Math.abs(data.samples[data.samples.length - 1].vy), 0.01);
    const maxVx = Math.max(Math.abs(data.vx), Math.abs(vx), 0.01);

    vyBar.style.width = `${Math.min(100, (Math.abs(vy) / maxVy) * 100)}%`;
    vxBar.style.width = `${Math.min(100, (Math.abs(vx) / maxVx) * 100)}%`;
    vyBarVal.textContent = `${Math.abs(vy).toFixed(2)} m/s`;
    vxBarVal.textContent = `${Math.abs(vx).toFixed(2)} m/s`;

    const ke = 0.5 * (vx * vx + vy * vy);
    const pe = data.g * Math.max(0, y);
    const totalE = Math.max(0, y);
    
    keBar.style.width = `${Math.min(100, (ke / totalE) * 100)}%`;
    peBar.style.width = `${Math.min(100, (pe / totalE) * 100)}%`;
    keBarVal.textContent = `${Math.round((ke / totalE) * 100)}%`;
    peBarVal.textContent = `${Math.round((pe / totalE) * 100)}%`;
}


function drawVelocityArrows(cx, cy, vx, vy) {
    if (!showVectorsInput.checked) return;
    const s = 1.6;
    const drawArrow = (x2, y2, color, label) => {
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.fillText(label, x2 + 4, y2 + 4);
    };
    drawArrow(cx + vx * s, cy, "#22c55e", "vx");
    drawArrow(cx, cy - vy * s, "#f97316", "vy");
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
    if (keepGhostsInput.checked && trajectoryPoints.length > 0) {
        ghostTrails.push(trajectoryPoints.map(pt => ({ x: pt.x, y: pt.y })));
        if (ghostTrails.length > 5) ghostTrails.shift();
    }
    impactDone = false;
    shakeTime = 0;
    targetHit = false;
    isPaused = false;
    pauseButton.textContent = "pause";
    simTime = 0;
    lastFrameNow = performance.now();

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
        data = simulatePath(v0, angle, h0, g, airDragInput.checked, Number(windSpeedInput.value) || 0);
    }
    lastData = data;
    simSamples = data.samples;
    apexPoint = data.apex;
    displayHeight = data.h0;
    displayAngle = data.angleDeg;
    puffAlpha = 0.9;
    recoil = 8;

    updateStats(data);
    let viewMaxX = data.range;
    let viewMaxY = data.maxHeight;
    if (keepGhostsInput.checked) {
        ghostTrails.forEach(trail => {
            trail.forEach(pt => {
                if (pt.x > viewMaxX) viewMaxX = pt.x;
                if (pt.y > viewMaxY) viewMaxY = pt.y;
            });
        });
    }
    currentScale = getScale(viewMaxX, viewMaxY);
    const { scaleX, scaleY, maxX, maxY } = currentScale;

    const startTime = performance.now();
    let fired = false;
    const chargeDuration = 0.16;

    function frame(now) {
        const dtReal = (now - lastFrameNow) / 1000;
        lastFrameNow = now;
        const speedMult = Number(timeScaleSelect.value) || 1;
        if (!isPaused) simTime += dtReal * speedMult;

        if (curentMode === "target" && targetMoving && !targetHit && !isPaused) {
            targetX = targetBaseX + Math.sin(simTime * 1.4) * 10;
        }

        if (simTime < chargeDuration) {
            const p = simTime / chargeDuration;
            cannonScaleX = 1 - 0.25 * p;
            cannonScaleY = 1 + 0.125 * p;
            drawGrid(scaleX, scaleY, maxX, maxY);
            drawTargetRing(scaleX, scaleY);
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
            playBoom();
        }

        cannonScaleX += (1 - cannonScaleX) * 0.18;
        cannonScaleY += (1 - cannonScaleY) * 0.18;
        const t = Math.min(simTime - chargeDuration, data.airTime);

        drawGrid(scaleX, scaleY, maxX, maxY);
        ctx.save();
        if (shakeTime > 0) {
            const mag = shakeTime * 6;
            ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
            shakeTime = Math.max(0, shakeTime - 0.05);
        }
        drawGhostTrails(scaleX, scaleY);
        drawTargetRing(scaleX, scaleY);

        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        const steps = 60;
        trajectoryPoints = [];
        for (let i = 0; i <= steps; i++) {
           trajectoryPoints = [];
           let curSample = data.samples[0];
           ctx.strokeStyle = "#38bdf8";
           ctx.lineWidth = 2.5;
           ctx.beginPath();
           data.samples.forEach((s, i) =>{
            if (s.t > t) return;
            curSample = s;
            const cx = toCanvasX(s.x, scaleX);
            const cy = toCanvasY(s.y, scaleY);
            trajectoryPoints.push({ x: s.x, y: s.y, t: s.t, cx, cy });
            if (i === 0) ctx.moveTo(cx, cy);
            else ctx.lineTo(cx, cy);
           });
           ctx.stroke();

           const px = curSample.x;
           const py = Math.max(0, curSample.y);
           if (t >= apexPoint.t) drawApexMarker(scaleX, scaleY);
        }
        ctx.stroke();

        const px = data.vx * t;
        const py = Math.max(0, data.h0 + data.vy * t - 0.5 * data.g * t * t);
        puffAlpha = Math.max(0, puffAlpha - 0.05);
        recoil = Math.max(0, recoil - 0.6);
        drawCannonAndPillar(displayHeight, displayAngle, scaleX, scaleY);
        drawEffects();
        drawVelocityArrows(toCanvasX(px, scaleX), toCanvasY(py, scaleY), curSample.vx, curSample.vy);
        updateLiveBars(data, curSample.vx, curSample.vy, py);
        const currentVy = data.vy - data.g * t;
        const maxVy = Math.max(Math.abs(data.vy), Math.abs(data.vy - data.g * data.airTime), 0.01);
        const maxVx = Math.max(Math.abs(data.vx), 0.01);

        vyBar.style.width = `${(Math.abs(currentVy) / maxVy) * 100}%`;
        vxBar.style.width = `${(Math.abs(data.vx) / maxVx) * 100}%`;
        vyBarVal.textContent = `${Math.abs(currentVy) .toFixed(2)} m/s`;
        vxBarVal.textContent = `${Math.abs(data.vx).toFixed(2)} m/s`
        
        if (t >= data.airTime && !impactDone) {
            impactDone = true;
            shakeTime = 0.6;
            spawnImpactDust(toCanvasX(px, scaleX), toCanvasY(0, scaleY));
            if (currentMode === "target") {
                const hit = Math.abs(px - targetX) <= 4 && Math.abs(py - targetY) <= 5;
                if (hit) {
                    targetHit = true;
                    streak += 1;
                    score += 100 * streak;
                    scoreOutEl.textContent = `${score} / ${streak}`;
                    setTimeout(() => {
                        if (currentMode === "target") {
                            spawnNewTarget();
                            const ps = getScale(Math.max(targetBaseX + 12, 80), Math.max(targetY + 15, 40));
                            currentScale = ps;
                            drawGrid(ps.scaleX, ps.scaleY, ps.maxX, ps.maxY);
                            drawTargetRing(ps.scaleX, ps.scaleY);
                            drawCannonAndPillar(displayHeight, displayAngle, ps.scaleX, ps.scaleY);
                        }
                    }, 900);
                } else {
                    streak = 0;
                    scoreOutEl.textContent = `${score} / ${streak}`;
                }
            }
        }
        drawDust();
        ctx.restore();

        drawHoverTooltip();
        ctx.fillStyle = "#facc15";
        ctx.beginPath();
        ctx.arc(toCanvasX(px, scaleX), toCanvasY(py, scaleY), 6, 0, Math.PI * 2);
        ctx.fill();

        if (t < data.airTime || sparks.length > 0 || smoke.length > 0 || dust.length > 0 || shakeTime > 0) {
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
    ghostTrails = [];
    dust = [];
    shakeTime = 0;
    drawGrid(1, 1, 100, 50);
    maxHeightEl.textContent = "0.00";
    rangeEl.textContent = "0.00";
    airTimeEl.textContent = "0.00";
    vxEl.textContent = "0.00";
    vyEl.textContent = "0.00";
    viOutEl.textContent = "0.00";
    angleOutEl.textContent = "0.00";
    vyBar.style.width = "0%";
    vxBar.style.width = "0%";
    vyBarVal.textContent = "0.00 m/s";
    vxBarVal.textContent = "0.00 m/s ";
    keBar.style.width = "0%";
    peBar.style.width = "0%";
    keBarVal.textContent = "0%";
    peBarVal.textContent = "0%";
    apexPoint = null;
    isPaused = false;
    pauseButton.textContent = "pause";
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
        const { scaleX, scaleY, maxX, maxY } = currentScale;
        drawGrid(scaleX, scaleY, maxX, maxY);
        drawGhostTrails(scaleX, scaleY);
        drawTargetRing(scaleX);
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

windSpeedInput.addEventListener("input", () => {
    windValEl.textContent = windSpeedInput.value;
});

pauseButton.addEventListener("click", () => {
    if (!animId) return;
    isPaused = !isPaused;
    pauseButton.textContent = isPaused ? "Resume" : "Pause";
});

document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
    if (e.code === "Space") {
        e.preventDefault();
        launch();
    } else if (e.key.toLowerCase() === "c") {
        clearCanvas();
    } else if (e.key === "ArrowUp") {
        angleInput.value = Math.min(90, (Number(angleInput.value) || 0) + 1);
        angleInput.dispatchEvent(new Event("input"));
    } else if (e.key === "ArrowDown") {
        angleInput.value = Math.max(0, (Number(angleInput.value) || 0) - 1);
        angleInput.dispatchEvent(new Event("input"));
    } else if (e.key === "ArrowRight") {
        velocityInput.value = Math.min(200, (Number(velocityInput.value) || 0) + 1);
    } else if (e.key === "ArrowLeft") {
        velocityInput.value = Math.max(1, (Number(velocityInput.value) || 0) - 1);
    }
});

clearCanvas();
