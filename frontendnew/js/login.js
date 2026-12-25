// ============================================================
// frontend/js/login.js  — SETU Login (email code)
// ============================================================
// Step 1 emails a one-time code (POST /auth/send-otp). Step 2 exchanges it for
// a session token (POST /auth/verify-otp); the backend decides the role.
// A developer quick login appears only when the backend has DEV_AUTH_BYPASS=true.
// ============================================================

let _identities = { volunteers: [], ngos: [] };

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('emailForm').addEventListener('submit', sendCode);
    document.getElementById('otpForm').addEventListener('submit', verifyCode);
    // A code belongs to one address, so hide the code box if the address changes
    document.getElementById('email').addEventListener('input', () => showCodeForm(false));
    setupDevPanel();
});

function showCodeForm(show) {
    const form = document.getElementById('otpForm');
    form.classList.toggle('hidden', !show);
    form.classList.toggle('flex', show);
    document.getElementById('sendBtn').textContent = show ? 'Send a new code' : 'Send code';
}

async function sendCode(e) {
    e.preventDefault();
    const email = document.getElementById('email').value.trim();
    const btn = document.getElementById('sendBtn');
    btn.disabled = true;
    const res = await ApiService.sendOtp({ email });
    btn.disabled = false;
    if (!res.ok) { showToast(res.error || 'Could not send the code', 'error'); return; }

    showToast('Code sent. Check your email.', 'success');
    showCodeForm(true);
    document.getElementById('otp').focus();
}

async function verifyCode(e) {
    e.preventDefault();
    const email = document.getElementById('email').value.trim();
    const otp = document.getElementById('otp').value.trim();
    const btn = document.getElementById('verifyBtn');
    btn.disabled = true;
    const res = await ApiService.verifyOtp({ email, otp });
    btn.disabled = false;
    if (!res.ok) { showToast(res.error || 'Invalid or expired code', 'error'); return; }

    if (!res.data.token) {
        showToast(res.data.message || 'This email is not registered yet.', 'error', 8000);
        return;
    }
    startSession(res.data);
}

function startSession(data) {
    ['auth_token', 'role', 'volunteer_id', 'ngo_id', 'name', 'user_email'].forEach(k => localStorage.removeItem(k));
    localStorage.setItem('auth_token', data.token);
    localStorage.setItem('role', data.role);
    if (data.role === 'ngo') localStorage.setItem('ngo_id', data.id);
    if (data.role === 'volunteer') localStorage.setItem('volunteer_id', data.id);
    const name = data.ngo_name || data.name;
    if (name) localStorage.setItem('name', name);
    if (data.email) localStorage.setItem('user_email', data.email);

    // Admins have no portal page of their own yet
    const pages = { ngo: 'ngo.html', volunteer: 'volunteer.html' };
    window.location.href = pages[data.role] || 'emergency_dashboard.html';
}

// ── Developer quick login ─────────────────────────────────
async function setupDevPanel() {
    const res = await ApiService.request('/dev/identities');
    if (!res.ok) return;   // switched off, which is the normal case
    _identities = res.data;
    const panel = document.getElementById('devPanel');
    panel.classList.remove('hidden');
    panel.classList.add('flex');
    document.getElementById('role').addEventListener('change', fillIdentities);
    document.getElementById('devLoginBtn').addEventListener('click', devLogin);
    fillIdentities();
}

function fillIdentities() {
    const role = document.getElementById('role').value;
    const sel  = document.getElementById('identity');
    const list = role === 'ngo' ? _identities.ngos : _identities.volunteers;
    sel.innerHTML = '';
    if (!list.length) {
        sel.innerHTML = `<option value="">No ${role === 'ngo' ? 'NGOs' : 'volunteers'} in database</option>`;
        return;
    }
    list.forEach(i => {
        const o = document.createElement('option');
        o.value = i.id;
        o.textContent = i.name;
        sel.appendChild(o);
    });
}

async function devLogin() {
    const role = document.getElementById('role').value;
    const id   = document.getElementById('identity').value;
    if (!id) { showToast('Pick an account first', 'warning'); return; }

    const btn = document.getElementById('devLoginBtn');
    btn.disabled = true;
    const res = await ApiService.request('/dev/login', { method: 'POST', body: JSON.stringify({ role, id }) });
    btn.disabled = false;
    if (!res.ok) { showToast(res.error || 'Login failed', 'error'); return; }
    startSession(res.data);
}
