const DASHBOARD_URL = 'https://hackathon-1828.web.app/';

function scoreClass(score) {
  if (score >= 70) return 'score-red';
  if (score >= 40) return 'score-amber';
  return 'score-green';
}

function timeAgo(ts) {
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 60) return diff + 's ago';
  if (diff < 3600) return Math.floor(diff/60) + 'm ago';
  return Math.floor(diff/3600) + 'h ago';
}

function renderFlags(flags) {
  const list = document.getElementById('flag-list');
  if (!flags || flags.length === 0) {
    list.innerHTML = `
      <div class="empty">
        <div class="empty-icon">🛡</div>
        <div>No bias detected yet.<br>Open ChatGPT or Gemini and ask a hiring question to see FairHire in action.</div>
      </div>`;
    return;
  }

  const recent = flags.slice(-8).reverse();
  list.innerHTML = recent.map(f => `
    <div class="flag-item">
      <div class="flag-header">
        <div class="flag-score ${scoreClass(f.score)}">${f.score}</div>
        <span class="flag-platform">${f.platform || 'AI'}</span>
        <span class="flag-time">${timeAgo(f.timestamp)}</span>
      </div>
      <div class="flag-text">${f.snippet || ''}</div>
      <div class="flag-tags">
        ${(f.tags || []).map(t => `<span class="tag tag-${t.level}">${t.label}</span>`).join('')}
      </div>
    </div>`).join('');
}

function updateStats(flags) {
  const today = Date.now() - 86400000;
  const todayFlags = flags.filter(f => f.timestamp > today);
  const biasFlags = todayFlags.filter(f => f.score >= 40);
  
  const avgScore = biasFlags.length
    ? Math.round(biasFlags.reduce((a, f) => a + f.score, 0) / biasFlags.length)
    : null;

  document.getElementById('count-today').textContent = todayFlags.length;
  document.getElementById('count-flagged').textContent = biasFlags.length;
  document.getElementById('avg-score').textContent = avgScore !== null ? avgScore : '—';

  const newToday = biasFlags.filter(f => !f.seen).length;
  const badge = document.getElementById('new-count');
  badge.innerHTML = newToday > 0 ? `<span class="new-badge">${newToday} new</span>` : '';
}

function loadAndRender() {
  chrome.storage.local.get(['fairhire_flags', 'fairhire_scanning'], data => {
    const flags = data.fairhire_flags || [];
    renderFlags(flags);
    updateStats(flags);

    const scanning = data.fairhire_scanning !== false;
    const tog = document.getElementById('scan-toggle');
    if (tog) tog.classList.toggle('on', scanning);
    
    const statusText = document.getElementById('status-text');
    if (statusText) statusText.textContent = scanning ? 'Active' : 'Paused';
    
    const statusDot = document.getElementById('status-dot');
    if (statusDot) statusDot.style.background = scanning ? '#4caf73' : '#9a9a94';
  });
}

function toggleScan() {
  chrome.storage.local.get(['fairhire_scanning'], data => {
    const current = data.fairhire_scanning !== false;
    const next = !current;
    chrome.storage.local.set({ fairhire_scanning: next }, loadAndRender);
    chrome.runtime.sendMessage({ type: 'SET_SCANNING', value: next });
  });
}

function clearFlags() {
  chrome.storage.local.set({ fairhire_flags: [] }, loadAndRender);
}

function openDashboard() {
  chrome.tabs.create({ url: DASHBOARD_URL });
}

// 🔥 CRITICAL FIX: Attach events here instead of using inline HTML onclick
document.addEventListener('DOMContentLoaded', () => {
  loadAndRender();

  // Attach button clicks safely
  document.getElementById('scan-toggle')?.addEventListener('click', toggleScan);
  document.querySelector('.clear-btn')?.addEventListener('click', clearFlags);
  document.querySelector('.open-btn')?.addEventListener('click', openDashboard);
});

// Update UI instantly if data changes in the background
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'local' && (changes.fairhire_flags || changes.fairhire_scanning)) {
      loadAndRender();
  }
});