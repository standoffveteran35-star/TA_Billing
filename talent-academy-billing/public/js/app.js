// ═══ MAIN APP MODULE ═══

let currentPage = 'dashboard';
let cachedSettings = {};

// ─── App Initialization ───
async function initApp() {
    const loggedIn = await Auth.init();
    if (loggedIn) {
        showApp();
    } else {
        document.getElementById('login-screen').style.display = 'flex';
        document.getElementById('app-shell').style.display = 'none';
    }
}

function showApp() {
    document.getElementById('login-screen').style.display = 'none';
    document.getElementById('app-shell').style.display = 'flex';

    // Update sidebar user info
    document.getElementById('sidebar-user-name').textContent = Auth.getDisplayName();
    document.getElementById('sidebar-user-role').textContent = Auth.getRole();
    document.getElementById('user-avatar').textContent = Auth.getDisplayName().charAt(0).toUpperCase();

    // Hide admin-only items for staff
    document.querySelectorAll('.admin-only').forEach(el => {
        el.style.display = Auth.isAdmin() ? '' : 'none';
    });

    // Load cached settings
    loadSettings();

    // Navigate to default page
    navigateTo(Auth.isAdmin() ? 'dashboard' : 'students');
}

// ─── Navigation ───
function navigateTo(page) {
    currentPage = page;
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    const navItem = document.querySelector(`[data-page="${page}"]`);
    if (navItem) navItem.classList.add('active');

    // Close mobile sidebar
    document.getElementById('sidebar').classList.remove('open');

    const pageConfig = {
        dashboard:  { title: 'Dashboard', subtitle: 'Overview of your billing system', render: Pages.dashboard },
        students:   { title: 'Students', subtitle: 'Manage student records', render: Pages.students },
        invoices:   { title: 'Invoices', subtitle: 'Create & manage invoices', render: Pages.invoices },
        payments:   { title: 'Payments', subtitle: 'Track all payments', render: Pages.payments },
        settings:   { title: 'Settings', subtitle: 'Configure system settings', render: Pages.settings },
        users:      { title: 'Manage Users', subtitle: 'Admin & staff accounts', render: Pages.users }
    };

    const config = pageConfig[page] || pageConfig.dashboard;
    document.getElementById('page-title').textContent = config.title;
    document.getElementById('page-subtitle').textContent = config.subtitle;
    config.render();
}

// ─── Settings Cache ───
async function loadSettings() {
    try {
        const { data, error } = await supabase.from('settings').select('*');
        if (!error && data) {
            cachedSettings = {};
            data.forEach(s => { cachedSettings[s.key] = s.value; });
        }
    } catch (e) { console.error('Settings load error:', e); }
}

// ─── Toast Notifications ───
function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    const icons = { success: 'check_circle', error: 'error', info: 'info', warning: 'warning' };
    toast.innerHTML = `<span class="material-symbols-rounded">${icons[type] || 'info'}</span><span>${message}</span>`;

    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

// ─── Modal ───
function showModal(title, bodyHTML) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = bodyHTML;
    document.getElementById('modal-overlay').style.display = 'flex';
    requestAnimationFrame(() => document.getElementById('modal-overlay').classList.add('show'));
}

function closeModal() {
    const overlay = document.getElementById('modal-overlay');
    overlay.classList.remove('show');
    setTimeout(() => { overlay.style.display = 'none'; }, 300);
}

document.getElementById('modal-close').addEventListener('click', closeModal);
document.getElementById('modal-overlay').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
});

// ─── Audit Logging ───
async function logAudit(action, entityType, entityId, details) {
    try {
        await supabase.from('audit_log').insert({
            user_id: Auth.getUserId(),
            user_name: Auth.getDisplayName(),
            action, entity_type: entityType,
            entity_id: entityId || null,
            details: details || ''
        });
    } catch (e) { /* don't break operations */ }
}

// ─── Utility Helpers ───
function formatCurrency(amount) {
    return '₹' + Number(amount || 0).toLocaleString('en-IN');
}

function formatDate(dateStr) {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatDateTime(dateStr) {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function debounce(fn, ms = 300) {
    let timer;
    return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), ms); };
}

// ─── Event Listeners ───
document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
        e.preventDefault();
        navigateTo(item.dataset.page);
    });
});

document.getElementById('btn-logout').addEventListener('click', async () => {
    await logAudit('LOGOUT', 'user', null, `${Auth.getDisplayName()} logged out`);
    await Auth.logout();
    window.location.reload();
});

document.getElementById('mobile-menu-btn').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
});

// ─── Start App ───
document.addEventListener('DOMContentLoaded', initApp);
