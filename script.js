const STORAGE_KEY = "focusForest";

const timerDisplay = document.getElementById("timer-display");
const statusMessage = document.getElementById("status-message");
const startBtn = document.getElementById("start-btn");
const giveupBtn = document.getElementById("giveup-btn");
const customMinutesInput = document.getElementById("custom-minutes");
const presetButtons = Array.from(document.querySelectorAll(".preset"));
const trunkEl = document.getElementById("trunk");
const canopyEl = document.getElementById("canopy");
const leafLeft = document.getElementById("leaf-left");
const leafRight = document.getElementById("leaf-right");
const leafMain = document.getElementById("leaf-main");
const currentStreakEl = document.getElementById("current-streak");
const bestStreakEl = document.getElementById("best-streak");
const totalTreesEl = document.getElementById("total-trees");
const forestGrid = document.getElementById("forest-grid");
const forestEmpty = document.getElementById("forest-empty");

const GROUND_Y = 205;
const MAX_TRUNK_HEIGHT = 55;
const MAX_LEAF_MAIN = 22;
const MAX_LEAF_SIDE = 16;

let durationSeconds = 25 * 60;
let remainingSeconds = durationSeconds;
let timerInterval = null;
let resetTimeout = null;
let running = false;

function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (raw && Array.isArray(raw.trees)) return raw;
  } catch (e) {
    /* ignore corrupt data */
  }
  return { trees: [], currentStreak: 0, bestStreak: 0 };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(forestState));
}

let forestState = loadState();

function formatTime(totalSeconds) {
  const m = Math.max(0, Math.floor(totalSeconds / 60));
  const s = Math.max(0, Math.floor(totalSeconds % 60));
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function updateTree(progress) {
  const p = Math.min(1, Math.max(0, progress));
  const trunkHeight = p === 0 ? 2 : 2 + (MAX_TRUNK_HEIGHT - 2) * p;
  trunkEl.setAttribute("height", trunkHeight);
  trunkEl.setAttribute("y", GROUND_Y - trunkHeight - 2);

  leafMain.setAttribute("r", MAX_LEAF_MAIN * p);
  leafLeft.setAttribute("r", MAX_LEAF_SIDE * p);
  leafRight.setAttribute("r", MAX_LEAF_SIDE * p);
}

function getSelectedMinutes() {
  let minutes = parseInt(customMinutesInput.value, 10);
  if (!Number.isFinite(minutes) || minutes < 1) minutes = 25;
  if (minutes > 180) minutes = 180;
  return minutes;
}

function setControlsRunning(isRunning) {
  startBtn.disabled = isRunning;
  giveupBtn.disabled = !isRunning;
  customMinutesInput.disabled = isRunning;
  presetButtons.forEach((b) => (b.disabled = isRunning));
}

function resetTreeVisual() {
  canopyEl.classList.remove("withered", "grown");
  trunkEl.classList.remove("withered");
  updateTree(0);
  timerDisplay.textContent = formatTime(getSelectedMinutes() * 60);
}

function renderStats() {
  currentStreakEl.textContent = forestState.currentStreak;
  bestStreakEl.textContent = forestState.bestStreak;
  totalTreesEl.textContent = forestState.trees.length;
}

function renderForest() {
  forestEmpty.style.display = forestState.trees.length === 0 ? "block" : "none";
  forestGrid.innerHTML = "";
  forestState.trees
    .slice()
    .reverse()
    .forEach((t) => {
      const el = document.createElement("div");
      el.className = "forest-tree";
      el.textContent = "🌳";
      const d = new Date(t.date);
      el.title = `${d.toLocaleDateString()} ${d.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })} — ${t.minutes} min`;
      forestGrid.appendChild(el);
    });
}

function playChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const now = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = f;
      const start = now + i * 0.12;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.15, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.5);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.55);
    });
  } catch (e) {
    /* audio unavailable, ignore */
  }
}

function tick() {
  remainingSeconds -= 1;
  if (remainingSeconds <= 0) {
    completeSession();
    return;
  }
  updateTree(1 - remainingSeconds / durationSeconds);
  timerDisplay.textContent = formatTime(remainingSeconds);
}

function startSession() {
  clearTimeout(resetTimeout);
  durationSeconds = getSelectedMinutes() * 60;
  remainingSeconds = durationSeconds;
  running = true;
  canopyEl.classList.remove("withered", "grown");
  trunkEl.classList.remove("withered");
  updateTree(0);
  timerDisplay.textContent = formatTime(remainingSeconds);
  statusMessage.textContent = "Stay on this tab and keep going…";
  setControlsRunning(true);
  timerInterval = setInterval(tick, 1000);
}

function completeSession() {
  running = false;
  clearInterval(timerInterval);
  updateTree(1);
  canopyEl.classList.add("grown");
  timerDisplay.textContent = "00:00";

  const minutes = durationSeconds / 60;
  forestState.trees.push({ date: new Date().toISOString(), minutes });
  forestState.currentStreak += 1;
  forestState.bestStreak = Math.max(forestState.bestStreak, forestState.currentStreak);
  saveState();
  renderStats();
  renderForest();

  statusMessage.textContent = `Grown! 🌳 ${minutes} focused minutes. Streak: ${forestState.currentStreak}`;
  playChime();
  setControlsRunning(false);

  resetTimeout = setTimeout(() => {
    canopyEl.classList.remove("grown");
    resetTreeVisual();
    statusMessage.textContent = "Set a duration and start focusing.";
  }, 2400);
}

function failSession(reason) {
  if (!running) return;
  running = false;
  clearInterval(timerInterval);
  canopyEl.classList.add("withered");
  trunkEl.classList.add("withered");
  statusMessage.textContent =
    reason === "left"
      ? "You left the tab — the sapling withered. 🥀"
      : "Gave up early — the sapling withered. 🥀";

  forestState.currentStreak = 0;
  saveState();
  renderStats();
  setControlsRunning(false);

  resetTimeout = setTimeout(() => {
    resetTreeVisual();
    statusMessage.textContent = "Set a duration and start focusing.";
  }, 1700);
}

startBtn.addEventListener("click", startSession);
giveupBtn.addEventListener("click", () => failSession("gaveup"));

presetButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (running) return;
    customMinutesInput.value = btn.dataset.minutes;
    presetButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    timerDisplay.textContent = formatTime(getSelectedMinutes() * 60);
  });
});

customMinutesInput.addEventListener("input", () => {
  if (running) return;
  presetButtons.forEach((b) => b.classList.remove("active"));
  const match = presetButtons.find((b) => b.dataset.minutes === String(getSelectedMinutes()));
  if (match) match.classList.add("active");
  timerDisplay.textContent = formatTime(getSelectedMinutes() * 60);
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && running) {
    failSession("left");
  }
});

renderStats();
renderForest();
resetTreeVisual();
