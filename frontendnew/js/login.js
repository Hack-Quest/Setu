// ============================================================
// frontend/js/login.js  — SETU Login (DEV quick-login)
// ============================================================
// OTP login is disabled while core features are being tested.
// This page lists the real volunteers/NGOs in the database (GET /dev/identities,
// only available when the backend runs with DEV_AUTH_BYPASS=true) and
// exchanges the chosen one for a real JWT (POST /dev/login).
// The original OTP flow is preserved, commented out, at the bottom of this file.
// ============================================================

let _identities = { volunteers: [], ngos: [] };

document.addEventListener('DOMContentLoaded', async () => {
    document.getElementById('role')?.addEventListener('change', fillIdentities);
    document.getElementById('devLoginBtn')?.addEventListener('click', devLogin);

    const res = await ApiService.request('/dev/identities');
    if (!res.ok) {
        showToast(res.status === 404
            ? 'Dev login is off. Set DEV_AUTH_BYPASS=true in config/.env and restart the backend.'
            : (res.error || 'Could not load accounts'), 'error', 8000);
        const sel = document.getElementById('identity');
        if (sel) sel.innerHTML = '<option value="">Unavailable</option>';
        return;
    }
    _identities = res.data;
    fillIdentities();
});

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

    const d = res.data;
    ['auth_token', 'role', 'volunteer_id', 'ngo_id', 'name', 'user_email'].forEach(k => localStorage.removeItem(k));
    localStorage.setItem('auth_token', d.token);
    localStorage.setItem('role', d.role);
    localStorage.setItem(d.role === 'ngo' ? 'ngo_id' : 'volunteer_id', d.id);
    localStorage.setItem('name', d.name);
    if (d.email) localStorage.setItem('user_email', d.email);
    window.location.href = d.role === 'ngo' ? 'ngo.html' : 'volunteer.html';
}

// ============================================================
// ORIGINAL OTP FLOW (disabled)
// ============================================================
/*

document.addEventListener('DOMContentLoaded', () => {
    const sendBtn    = document.getElementById('sendBtn');
    const verifyBtn  = document.getElementById('verifyBtn');
    const otpSection = document.getElementById('otp-section');
    const emailInput = document.getElementById('email');
    const roleSelect = document.getElementById('role');
    const otpInput   = document.getElementById('otp');

    if (sendBtn)   sendBtn.addEventListener('click',   sendOTP);
    if (verifyBtn) verifyBtn.addEventListener('click', verifyOTP);

    // Allow pressing Enter in OTP field to verify
    if (otpInput) {
        otpInput.addEventListener('keydown', e => {
            if (e.key === 'Enter') verifyOTP();
        });
    }
    if (emailInput) {
        emailInput.addEventListener('keydown', e => {
            if (e.key === 'Enter') sendOTP();
        });
    }
});

// ── Step 1: Send OTP ──────────────────────────────────────
async function sendOTP() {
    const email = document.getElementById('email')?.value?.trim();
    const role  = document.getElementById('role')?.value;

    if (!email) { showToast('Please enter your email address', 'warning'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showToast('Please enter a valid email address', 'warning');
        return;
    }

    const btn = document.getElementById('sendBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }

    try {
        const response = await ApiService.sendOtp({ email, role });

        if (!response.ok) {
            showToast(response.error || 'Failed to send OTP', 'error');
            return;
        }

        showToast('OTP sent to your email ✉️', 'success');
        const otpSection = document.getElementById('otp-section');
        if (otpSection) otpSection.style.display = 'block';

        // Lock email + role fields after OTP sent
        const emailInput = document.getElementById('email');
        const roleSelect = document.getElementById('role');
        if (emailInput) emailInput.disabled = true;
        if (roleSelect) roleSelect.disabled = true;

        if (btn) btn.textContent = 'Resend OTP';

        // Focus OTP input
        setTimeout(() => document.getElementById('otp')?.focus(), 200);

    } catch (err) {
        console.error('sendOTP error:', err);
        showToast('Server error. Please try again.', 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}

// ── Step 2: Verify OTP ────────────────────────────────────
async function verifyOTP() {
    const email = document.getElementById('email')?.value?.trim();
    const otp   = document.getElementById('otp')?.value?.trim();
    const role  = document.getElementById('role')?.value;

    if (!email || !otp) { showToast('Enter both email and OTP', 'warning'); return; }

    const btn = document.getElementById('verifyBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'Verifying…'; }

    try {
        const response = await ApiService.verifyOtp({ email, otp });

        if (!response.ok) {
            showToast(response.error || 'Invalid or expired OTP', 'error');
            return;
        }

        const data = response.data;
        console.log('Verify OTP response:', data);

        if (data && (data.ok === false || data.role === 'new_user')) {
            showToast(data.message || 'Email not registered as a volunteer. Please register first.', 'error');
            return;
        }

        // Clean up previous session data
        localStorage.removeItem('auth_token');
        localStorage.removeItem('role');
        localStorage.removeItem('volunteer_id');
        localStorage.removeItem('ngo_id');
        localStorage.removeItem('name');
        localStorage.removeItem('user_email');

        // Store auth info
        if (data.token) localStorage.setItem('auth_token', data.token);
        const resolvedRole = data.role || role;
        localStorage.setItem('role', resolvedRole);

        if (resolvedRole === 'ngo') {
            if (data.id) localStorage.setItem('ngo_id', data.id);
        } else if (resolvedRole === 'volunteer') {
            const volId = data.volunteer_id || data.id;
            if (volId && volId !== 'null') {
                localStorage.setItem('volunteer_id', volId);
            }
        }

        if (data.ngo_name)  localStorage.setItem('name', data.ngo_name);
        else if (data.name) localStorage.setItem('name', data.name);
        if (data.email)     localStorage.setItem('user_email', data.email);

        showToast('Login successful! Redirecting…', 'success');

        // Redirect based on role
        setTimeout(() => {
            if (resolvedRole === 'ngo') {
                window.location.href = 'ngo.html';
            } else {
                window.location.href = 'volunteer.html';
            }
        }, 800);

    } catch (err) {
        console.error('verifyOTP error:', err);
        showToast('Server error. Please try again.', 'error');
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = 'Verify & Login'; }
    }
}

// Expose for any inline onclick="" usage
window.sendOTP   = sendOTP;
window.verifyOTP = verifyOTP;

*/
