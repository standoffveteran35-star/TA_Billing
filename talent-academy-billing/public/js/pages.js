// ═══ PAGE RENDERERS ═══
const Pages = {

// ─── DASHBOARD ───
async dashboard() {
    const content = document.getElementById('page-content');
    content.innerHTML = '<div class="loading-spinner"><span class="material-symbols-rounded spin">progress_activity</span> Loading...</div>';

    try {
        const [studentsRes, invoicesRes, paymentsRes] = await Promise.all([
            supabase.from('students').select('*').eq('active', true),
            supabase.from('invoices').select('*, students(name)').order('created_at', { ascending: false }).limit(5),
            supabase.from('payments').select('*, invoices(invoice_number), students(name)').eq('status', 'confirmed').order('payment_date', { ascending: false }).limit(5)
        ]);

        const students = studentsRes.data || [];
        const recentInvoices = invoicesRes.data || [];
        const recentPayments = paymentsRes.data || [];

        // Compute stats
        const { data: confirmedPayments } = await supabase.from('payments').select('amount').eq('status', 'confirmed');
        const totalRevenue = (confirmedPayments || []).reduce((s, p) => s + Number(p.amount), 0);

        const now = new Date();
        const monthStart = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-01`;
        const { data: monthPayments } = await supabase.from('payments').select('amount').eq('status', 'confirmed').gte('payment_date', monthStart);
        const monthRevenue = (monthPayments || []).reduce((s, p) => s + Number(p.amount), 0);

        const totalFees = students.reduce((s, st) => s + Number(st.total_annual_fee || 0) - Number(st.discount_amount || 0), 0);
        const outstanding = totalFees - totalRevenue;

        const byCourse = {}, byBatch = {};
        students.forEach(s => {
            byCourse[s.course_type] = (byCourse[s.course_type] || 0) + 1;
            byBatch[s.batch] = (byBatch[s.batch] || 0) + 1;
        });

        content.innerHTML = `
        <div class="stats-grid">
            <div class="stat-card stat-revenue"><div class="stat-icon"><span class="material-symbols-rounded">account_balance_wallet</span></div>
                <div class="stat-info"><span class="stat-label">Total Revenue</span><span class="stat-value">${formatCurrency(totalRevenue)}</span></div></div>
            <div class="stat-card stat-month"><div class="stat-icon"><span class="material-symbols-rounded">trending_up</span></div>
                <div class="stat-info"><span class="stat-label">This Month</span><span class="stat-value">${formatCurrency(monthRevenue)}</span></div></div>
            <div class="stat-card stat-outstanding"><div class="stat-icon"><span class="material-symbols-rounded">pending_actions</span></div>
                <div class="stat-info"><span class="stat-label">Outstanding</span><span class="stat-value">${formatCurrency(Math.max(0, outstanding))}</span></div></div>
            <div class="stat-card stat-students"><div class="stat-icon"><span class="material-symbols-rounded">school</span></div>
                <div class="stat-info"><span class="stat-label">Active Students</span><span class="stat-value">${students.length}</span></div></div>
        </div>
        <div class="dashboard-grid">
            <div class="dash-card"><h3><span class="material-symbols-rounded">receipt_long</span> Recent Invoices</h3>
                <div class="dash-list">${recentInvoices.length ? recentInvoices.map(inv => `
                    <div class="dash-list-item"><div><strong>${inv.invoice_number}</strong><span class="text-muted"> — ${inv.students?.name || ''}</span></div>
                    <div><span class="badge badge-${inv.status === 'Paid' ? 'success' : inv.status === 'Partially Paid' ? 'warning' : 'danger'}">${inv.status}</span>
                    <span class="text-muted">${formatCurrency(inv.subtotal)}</span></div></div>`).join('') : '<p class="text-muted">No invoices yet</p>'}</div></div>
            <div class="dash-card"><h3><span class="material-symbols-rounded">payments</span> Recent Payments</h3>
                <div class="dash-list">${recentPayments.length ? recentPayments.map(p => `
                    <div class="dash-list-item"><div><strong>${formatCurrency(p.amount)}</strong><span class="text-muted"> — ${p.students?.name || ''}</span></div>
                    <div><span class="badge badge-info">${p.payment_method || 'Cash'}</span><span class="text-muted">${formatDate(p.payment_date)}</span></div></div>`).join('') : '<p class="text-muted">No payments yet</p>'}</div></div>
            <div class="dash-card"><h3><span class="material-symbols-rounded">bar_chart</span> By Course</h3>
                <div class="dash-list">${Object.entries(byCourse).map(([k,v]) => `<div class="dash-list-item"><span>${k}</span><span class="badge badge-info">${v}</span></div>`).join('') || '<p class="text-muted">No students</p>'}</div></div>
            <div class="dash-card"><h3><span class="material-symbols-rounded">layers</span> By Batch</h3>
                <div class="dash-list">${Object.entries(byBatch).map(([k,v]) => `<div class="dash-list-item"><span>${k}</span><span class="badge badge-${k==='Premium'?'gold':k==='Gold'?'warning':'info'}">${v}</span></div>`).join('') || '<p class="text-muted">No students</p>'}</div></div>
        </div>`;
    } catch (err) { content.innerHTML = `<div class="error-msg">Error loading dashboard: ${err.message}</div>`; }
},

// ─── STUDENTS ───
async students() {
    const content = document.getElementById('page-content');
    content.innerHTML = '<div class="loading-spinner"><span class="material-symbols-rounded spin">progress_activity</span></div>';

    const { data: students, error } = await supabase.from('students').select('*').order('created_at', { ascending: false });
    if (error) { content.innerHTML = `<div class="error-msg">${error.message}</div>`; return; }

    // Fetch payment totals per student
    const { data: payments } = await supabase.from('payments').select('student_id, amount').eq('status', 'confirmed');
    const paidMap = {};
    (payments || []).forEach(p => { paidMap[p.student_id] = (paidMap[p.student_id] || 0) + Number(p.amount); });

    content.innerHTML = `
    <div class="page-toolbar">
        <div class="search-box"><span class="material-symbols-rounded">search</span>
            <input type="text" id="student-search" placeholder="Search by name or phone..."></div>
        <button class="btn btn-primary" id="btn-add-student"><span class="material-symbols-rounded">person_add</span> Add Student</button>
    </div>
    <div class="table-container"><table class="data-table" id="students-table">
        <thead><tr><th>Name</th><th>Phone</th><th>Class</th><th>Course</th><th>Batch</th><th>Fee</th><th>Paid</th><th>Balance</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>${(students || []).map(s => {
            const effectiveFee = Number(s.total_annual_fee||0) - Number(s.discount_amount||0);
            const paid = paidMap[s.id] || 0;
            const balance = effectiveFee - paid;
            return `<tr class="student-row" data-name="${s.name}" data-phone="${s.phone}">
                <td><strong>${s.name}</strong></td><td>${s.phone}</td><td>${s.class}</td>
                <td><span class="badge badge-info">${s.course_type}</span></td>
                <td><span class="badge badge-${s.batch==='Premium'?'gold':s.batch==='Gold'?'warning':'info'}">${s.batch}</span></td>
                <td>${formatCurrency(effectiveFee)}</td><td class="text-success">${formatCurrency(paid)}</td>
                <td class="${balance > 0 ? 'text-danger' : 'text-success'}">${formatCurrency(Math.max(0, balance))}</td>
                <td><span class="badge badge-${s.active ? 'success' : 'danger'}">${s.active ? 'Active' : 'Inactive'}</span></td>
                <td class="action-cell">
                    <button class="btn-sm btn-edit" onclick="editStudent(${s.id})"><span class="material-symbols-rounded">edit</span></button>
                    ${Auth.isAdmin() ? `<button class="btn-sm btn-danger-sm" onclick="deleteStudent(${s.id},'${s.name.replace(/'/g,"\\'")}')"><span class="material-symbols-rounded">delete</span></button>` : ''}
                </td></tr>`;
        }).join('')}</tbody></table></div>`;

    document.getElementById('btn-add-student').addEventListener('click', () => showStudentForm());
    document.getElementById('student-search').addEventListener('input', debounce((e) => {
        const q = e.target.value.toLowerCase();
        document.querySelectorAll('.student-row').forEach(row => {
            row.style.display = (row.dataset.name.toLowerCase().includes(q) || row.dataset.phone.includes(q)) ? '' : 'none';
        });
    }));
},

// ─── INVOICES ───
async invoices() {
    const content = document.getElementById('page-content');
    content.innerHTML = '<div class="loading-spinner"><span class="material-symbols-rounded spin">progress_activity</span></div>';

    let query = supabase.from('invoices').select('*, students(name, phone, class, course_type, batch), profiles(display_name)').order('created_at', { ascending: false });
    if (!Auth.isAdmin()) query = query.eq('created_by', Auth.getUserId());

    const { data: invoices, error } = await query;
    if (error) { content.innerHTML = `<div class="error-msg">${error.message}</div>`; return; }

    content.innerHTML = `
    <div class="page-toolbar">
        <div class="search-box"><span class="material-symbols-rounded">search</span>
            <input type="text" id="invoice-search" placeholder="Search invoices..."></div>
        <button class="btn btn-primary" id="btn-add-invoice"><span class="material-symbols-rounded">add</span> New Invoice</button>
    </div>
    <div class="table-container"><table class="data-table">
        <thead><tr><th>Invoice #</th><th>Student</th><th>Amount</th><th>Paid</th><th>Balance</th><th>Status</th><th>Date</th><th>Actions</th></tr></thead>
        <tbody>${(invoices || []).map(inv => `
            <tr class="inv-row" data-search="${inv.invoice_number} ${inv.students?.name || ''}">
                <td><strong>${inv.invoice_number}</strong></td><td>${inv.students?.name || '—'}</td>
                <td>${formatCurrency(inv.subtotal)}</td><td class="text-success">${formatCurrency(inv.amount_paid)}</td>
                <td class="${inv.balance_due > 0 ? 'text-danger' : ''}">${formatCurrency(inv.balance_due)}</td>
                <td><span class="badge badge-${inv.status==='Paid'?'success':inv.status==='Partially Paid'?'warning':'danger'}">${inv.status}</span></td>
                <td>${formatDate(inv.created_at)}</td>
                <td class="action-cell">
                    <button class="btn-sm btn-view" onclick="viewInvoice(${inv.id})"><span class="material-symbols-rounded">visibility</span></button>
                    <button class="btn-sm btn-edit" onclick="editInvoice(${inv.id})"><span class="material-symbols-rounded">edit</span></button>
                    ${Auth.isAdmin() ? `<button class="btn-sm btn-danger-sm" onclick="deleteInvoice(${inv.id},'${inv.invoice_number}')"><span class="material-symbols-rounded">delete</span></button>` : ''}
                </td></tr>`).join('')}</tbody></table></div>`;

    document.getElementById('btn-add-invoice').addEventListener('click', () => showInvoiceForm());
    document.getElementById('invoice-search').addEventListener('input', debounce((e) => {
        const q = e.target.value.toLowerCase();
        document.querySelectorAll('.inv-row').forEach(row => {
            row.style.display = row.dataset.search.toLowerCase().includes(q) ? '' : 'none';
        });
    }));
},

// ─── PAYMENTS ───
async payments() {
    const content = document.getElementById('page-content');
    content.innerHTML = '<div class="loading-spinner"><span class="material-symbols-rounded spin">progress_activity</span></div>';

    const { data: payments, error } = await supabase.from('payments')
        .select('*, invoices(invoice_number), students(name, phone)')
        .order('payment_date', { ascending: false });
    if (error) { content.innerHTML = `<div class="error-msg">${error.message}</div>`; return; }

    // Pending payments for admin
    const pendingPayments = Auth.isAdmin() ? (payments || []).filter(p => p.status === 'pending') : [];

    content.innerHTML = `
    ${pendingPayments.length ? `<div class="pending-section"><h3 class="section-title"><span class="material-symbols-rounded">hourglass_top</span> Pending Approval (${pendingPayments.length})</h3>
        <div class="cards-grid">${pendingPayments.map(p => `
            <div class="payment-card pending-card" id="pending-${p.id}">
                <div class="payment-card-header"><strong>${formatCurrency(p.amount)}</strong><span class="badge badge-warning">Pending</span></div>
                <p>${p.students?.name || '—'} • ${p.invoices?.invoice_number || ''}</p>
                <p class="text-muted">${p.payment_method} • ${formatDate(p.payment_date)}</p>
                <div class="payment-card-actions">
                    <button class="btn btn-sm btn-success" onclick="confirmPayment(${p.id})"><span class="material-symbols-rounded">check</span> Approve</button>
                    <button class="btn btn-sm btn-danger" onclick="rejectPayment(${p.id})"><span class="material-symbols-rounded">close</span> Reject</button>
                </div></div>`).join('')}</div></div>` : ''}
    <h3 class="section-title"><span class="material-symbols-rounded">history</span> Payment History</h3>
    <div class="table-container"><table class="data-table">
        <thead><tr><th>Student</th><th>Invoice</th><th>Amount</th><th>Method</th><th>Status</th><th>Date</th></tr></thead>
        <tbody>${(payments || []).map(p => `
            <tr><td>${p.students?.name || '—'}</td><td>${p.invoices?.invoice_number || ''}</td>
                <td><strong>${formatCurrency(p.amount)}</strong></td>
                <td><span class="badge badge-info">${p.payment_method}</span></td>
                <td><span class="badge badge-${p.status==='confirmed'?'success':p.status==='pending'?'warning':'danger'}">${p.status}</span></td>
                <td>${formatDate(p.payment_date)}</td></tr>`).join('')}</tbody></table></div>`;
},

// ─── SETTINGS ───
async settings() {
    const content = document.getElementById('page-content');
    content.innerHTML = '<div class="loading-spinner"><span class="material-symbols-rounded spin">progress_activity</span></div>';

    const { data, error } = await supabase.from('settings').select('*');
    if (error) { content.innerHTML = `<div class="error-msg">${error.message}</div>`; return; }
    const s = {}; (data || []).forEach(r => { s[r.key] = r.value; });

    content.innerHTML = `
    <div class="settings-grid">
        <div class="settings-card"><h3><span class="material-symbols-rounded">monetization_on</span> Batch Fees</h3>
            <div class="form-group"><label>Premium Batch (₹/year)</label><input type="number" id="set-fee-premium" value="${s.fee_premium || 150000}"></div>
            <div class="form-group"><label>Gold Batch (₹/year)</label><input type="number" id="set-fee-gold" value="${s.fee_gold || 100000}"></div>
            <div class="form-group"><label>Silver Batch (₹/year)</label><input type="number" id="set-fee-silver" value="${s.fee_silver || 75000}"></div>
        </div>
        <div class="settings-card"><h3><span class="material-symbols-rounded">business</span> Business Info</h3>
            <div class="form-group"><label>Business Name</label><input type="text" id="set-business-name" value="${s.business_name || ''}"></div>
            <div class="form-group"><label>Address</label><input type="text" id="set-business-address" value="${s.business_address || ''}"></div>
            <div class="form-group"><label>Phone</label><input type="text" id="set-business-phone" value="${s.business_phone || ''}"></div>
            <div class="form-group"><label>Email</label><input type="email" id="set-business-email" value="${s.business_email || ''}"></div>
            <div class="form-group"><label>UPI ID</label><input type="text" id="set-business-upi" value="${s.business_upi || ''}"></div>
        </div>
        <div class="settings-card"><h3><span class="material-symbols-rounded">receipt</span> Invoice Config</h3>
            <div class="form-group"><label>Invoice Prefix</label><input type="text" id="set-invoice-prefix" value="${s.invoice_prefix || 'TA'}"></div>
            <div class="form-group"><label>Academic Session</label><input type="text" id="set-current-session" value="${s.current_session || '2025-26'}"></div>
        </div>
    </div>
    <button class="btn btn-primary btn-save-settings" id="btn-save-settings"><span class="material-symbols-rounded">save</span> Save Settings</button>`;

    document.getElementById('btn-save-settings').addEventListener('click', async () => {
        const updates = [
            { key: 'fee_premium', value: document.getElementById('set-fee-premium').value },
            { key: 'fee_gold', value: document.getElementById('set-fee-gold').value },
            { key: 'fee_silver', value: document.getElementById('set-fee-silver').value },
            { key: 'business_name', value: document.getElementById('set-business-name').value },
            { key: 'business_address', value: document.getElementById('set-business-address').value },
            { key: 'business_phone', value: document.getElementById('set-business-phone').value },
            { key: 'business_email', value: document.getElementById('set-business-email').value },
            { key: 'business_upi', value: document.getElementById('set-business-upi').value },
            { key: 'invoice_prefix', value: document.getElementById('set-invoice-prefix').value },
            { key: 'current_session', value: document.getElementById('set-current-session').value }
        ];
        for (const u of updates) {
            await supabase.from('settings').upsert(u, { onConflict: 'key' });
        }
        await loadSettings();
        await logAudit('UPDATE', 'settings', null, 'Updated system settings');
        showToast('Settings saved!');
    });
},

// ─── USERS ───
async users() {
    const content = document.getElementById('page-content');
    content.innerHTML = '<div class="loading-spinner"><span class="material-symbols-rounded spin">progress_activity</span></div>';

    const { data: users, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
    if (error) { content.innerHTML = `<div class="error-msg">${error.message}</div>`; return; }

    content.innerHTML = `
    <div class="page-toolbar">
        <div></div>
        <button class="btn btn-primary" id="btn-add-user"><span class="material-symbols-rounded">person_add</span> Add Staff</button>
    </div>
    <div class="cards-grid">${(users || []).map(u => `
        <div class="user-card">
            <div class="user-card-avatar">${u.display_name.charAt(0).toUpperCase()}</div>
            <div class="user-card-info"><strong>${u.display_name}</strong><span class="text-muted">${u.username}</span>
                <span class="badge badge-${u.role==='admin'?'gold':'info'}">${u.role}</span>
                <span class="badge badge-${u.active?'success':'danger'}">${u.active?'Active':'Disabled'}</span></div>
            <div class="user-card-actions">
                ${u.role !== 'admin' ? `
                <button class="btn-sm btn-edit" onclick="toggleUserActive('${u.id}',${!u.active})"><span class="material-symbols-rounded">${u.active?'block':'check_circle'}</span></button>
                ` : ''}</div>
        </div>`).join('')}</div>`;

    document.getElementById('btn-add-user').addEventListener('click', () => showAddUserForm());
}
};
