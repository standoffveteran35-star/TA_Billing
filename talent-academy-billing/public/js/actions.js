// ═══ ACTION FUNCTIONS (Forms, CRUD, Print) ═══

// ─── STUDENT FORM ───
async function showStudentForm(studentId = null) {
    let student = null;
    if (studentId) {
        const { data } = await supabase.from('students').select('*').eq('id', studentId).single();
        student = data;
    }
    const s = student || {};
    const feePremium = cachedSettings.fee_premium || 150000;
    const feeGold = cachedSettings.fee_gold || 100000;
    const feeSilver = cachedSettings.fee_silver || 75000;

    showModal(student ? 'Edit Student' : 'Add New Student', `
    <form id="student-form" class="modal-form">
        <div class="form-row">
            <div class="form-group"><label>Full Name *</label><input type="text" id="sf-name" value="${s.name||''}" required></div>
            <div class="form-group"><label>Phone *</label><input type="tel" id="sf-phone" value="${s.phone||''}" required></div>
        </div>
        <div class="form-row">
            <div class="form-group"><label>Parent Phone</label><input type="tel" id="sf-parent-phone" value="${s.parent_phone||''}"></div>
            <div class="form-group"><label>Class *</label><select id="sf-class" required><option value="11th" ${s.class==='11th'?'selected':''}>11th</option><option value="12th" ${s.class==='12th'?'selected':''}>12th</option></select></div>
        </div>
        <div class="form-row">
            <div class="form-group"><label>Course *</label><select id="sf-course" required><option value="JEE" ${s.course_type==='JEE'?'selected':''}>JEE</option><option value="NEET" ${s.course_type==='NEET'?'selected':''}>NEET</option><option value="MHT-CET" ${s.course_type==='MHT-CET'?'selected':''}>MHT-CET</option></select></div>
            <div class="form-group"><label>Batch *</label><select id="sf-batch" required><option value="Premium" ${s.batch==='Premium'?'selected':''}>Premium (₹${Number(feePremium).toLocaleString('en-IN')})</option><option value="Gold" ${s.batch==='Gold'?'selected':''}>Gold (₹${Number(feeGold).toLocaleString('en-IN')})</option><option value="Silver" ${s.batch==='Silver'?'selected':''}>Silver (₹${Number(feeSilver).toLocaleString('en-IN')})</option></select></div>
        </div>
        <div class="form-row">
            <div class="form-group"><label>Annual Fee (₹)</label><input type="number" id="sf-fee" value="${s.total_annual_fee||feePremium}"></div>
            <div class="form-group"><label>Discount (₹)</label><input type="number" id="sf-discount" value="${s.discount_amount||0}"></div>
        </div>
        <div class="form-group"><label>Discount Reason</label><input type="text" id="sf-discount-reason" value="${s.discount_reason||''}"></div>
        <div class="form-group"><label>Session</label><input type="text" id="sf-session" value="${s.academic_session||cachedSettings.current_session||'2025-26'}"></div>
        ${student ? `<div class="form-group"><label>Status</label><select id="sf-active"><option value="true" ${s.active?'selected':''}>Active</option><option value="false" ${!s.active?'selected':''}>Inactive</option></select></div>` : ''}
        <button type="submit" class="btn btn-primary btn-full">${student ? 'Update Student' : 'Add Student'}</button>
    </form>`);

    // Auto-set fee based on batch
    document.getElementById('sf-batch').addEventListener('change', (e) => {
        const fees = { Premium: feePremium, Gold: feeGold, Silver: feeSilver };
        document.getElementById('sf-fee').value = fees[e.target.value] || 0;
    });

    document.getElementById('student-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
            name: document.getElementById('sf-name').value.trim(),
            phone: document.getElementById('sf-phone').value.trim(),
            parent_phone: document.getElementById('sf-parent-phone').value.trim(),
            class: document.getElementById('sf-class').value,
            course_type: document.getElementById('sf-course').value,
            batch: document.getElementById('sf-batch').value,
            total_annual_fee: Number(document.getElementById('sf-fee').value) || 0,
            discount_amount: Number(document.getElementById('sf-discount').value) || 0,
            discount_reason: document.getElementById('sf-discount-reason').value.trim(),
            academic_session: document.getElementById('sf-session').value.trim()
        };

        try {
            if (student) {
                payload.active = document.getElementById('sf-active').value === 'true';
                payload.updated_at = new Date().toISOString();
                const { error } = await supabase.from('students').update(payload).eq('id', studentId);
                if (error) throw error;
                await logAudit('UPDATE', 'student', studentId, `Updated student: ${payload.name}`);
                showToast('Student updated!');
            } else {
                const { error } = await supabase.from('students').insert(payload);
                if (error) throw error;
                await logAudit('CREATE', 'student', null, `Added student: ${payload.name}`);
                showToast('Student added!');
            }
            closeModal();
            Pages.students();
        } catch (err) { showToast(err.message, 'error'); }
    });
}

function editStudent(id) { showStudentForm(id); }

async function deleteStudent(id, name) {
    if (!confirm(`Delete student "${name}"? This will also delete their invoices and payments.`)) return;
    const { error } = await supabase.from('students').delete().eq('id', id);
    if (error) { showToast(error.message, 'error'); return; }
    await logAudit('DELETE', 'student', id, `Deleted student: ${name}`);
    showToast('Student deleted');
    Pages.students();
}

// ─── INVOICE FORM ───
async function showInvoiceForm(invoiceId = null) {
    const { data: students } = await supabase.from('students').select('id, name, phone, class, course_type, batch').eq('active', true).order('name');
    let invoice = null;
    if (invoiceId) {
        const { data } = await supabase.from('invoices').select('*').eq('id', invoiceId).single();
        invoice = data;
    }

    const items = invoice ? (typeof invoice.items === 'string' ? JSON.parse(invoice.items) : invoice.items) : [{ description: '', amount: 0 }];

    showModal(invoice ? 'Edit Invoice' : 'Create Invoice', `
    <form id="invoice-form" class="modal-form">
        <div class="form-group"><label>Student *</label>
            <select id="if-student" required ${invoice ? 'disabled' : ''}>
                <option value="">Select student...</option>
                ${(students || []).map(s => `<option value="${s.id}" ${invoice && invoice.student_id===s.id ? 'selected' : ''}>${s.name} — ${s.class} ${s.course_type} (${s.batch})</option>`).join('')}
            </select>
        </div>
        <div class="form-group"><label>Line Items</label>
            <div id="line-items">${items.map((item, i) => `
                <div class="line-item-row"><input type="text" placeholder="Description" class="li-desc" value="${item.description||''}">
                <input type="number" placeholder="Amount" class="li-amount" value="${item.amount||0}">
                <button type="button" class="btn-icon btn-remove-li" onclick="this.parentElement.remove(); updateInvoiceTotal()"><span class="material-symbols-rounded">close</span></button></div>`).join('')}
            </div>
            <button type="button" class="btn btn-sm btn-outline" id="btn-add-line"><span class="material-symbols-rounded">add</span> Add Line</button>
        </div>
        <div class="form-row">
            <div class="form-group"><label>Total</label><input type="text" id="if-total" value="${formatCurrency(invoice?.subtotal || 0)}" readonly class="total-display"></div>
            <div class="form-group"><label>Due Date</label><input type="date" id="if-due" value="${invoice?.due_date || ''}"></div>
        </div>
        <div class="form-group"><label>Notes</label><textarea id="if-notes" rows="2">${invoice?.notes||''}</textarea></div>
        <button type="submit" class="btn btn-primary btn-full">${invoice ? 'Update Invoice' : 'Create Invoice'}</button>
    </form>`);

    document.getElementById('btn-add-line').addEventListener('click', () => {
        const row = document.createElement('div');
        row.className = 'line-item-row';
        row.innerHTML = '<input type="text" placeholder="Description" class="li-desc"><input type="number" placeholder="Amount" class="li-amount" value="0"><button type="button" class="btn-icon btn-remove-li" onclick="this.parentElement.remove(); updateInvoiceTotal()"><span class="material-symbols-rounded">close</span></button>';
        document.getElementById('line-items').appendChild(row);
        row.querySelector('.li-amount').addEventListener('input', updateInvoiceTotal);
    });

    document.querySelectorAll('.li-amount').forEach(el => el.addEventListener('input', updateInvoiceTotal));

    document.getElementById('invoice-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const lineItems = [];
        document.querySelectorAll('.line-item-row').forEach(row => {
            const desc = row.querySelector('.li-desc').value.trim();
            const amt = Number(row.querySelector('.li-amount').value) || 0;
            if (desc || amt) lineItems.push({ description: desc, amount: amt });
        });
        const subtotal = lineItems.reduce((s, i) => s + i.amount, 0);

        try {
            if (invoice) {
                const { error } = await supabase.from('invoices').update({
                    items: lineItems, subtotal, balance_due: subtotal - invoice.amount_paid,
                    status: subtotal - invoice.amount_paid <= 0 ? 'Paid' : invoice.amount_paid > 0 ? 'Partially Paid' : 'Unpaid',
                    due_date: document.getElementById('if-due').value || null,
                    notes: document.getElementById('if-notes').value, updated_at: new Date().toISOString()
                }).eq('id', invoiceId);
                if (error) throw error;
                await logAudit('UPDATE', 'invoice', invoiceId, `Edited invoice ${invoice.invoice_number}`);
                showToast('Invoice updated!');
            } else {
                const studentId = Number(document.getElementById('if-student').value);
                if (!studentId) { showToast('Select a student', 'error'); return; }
                const { data: numData } = await supabase.rpc('generate_invoice_number');
                const { error } = await supabase.from('invoices').insert({
                    invoice_number: numData, student_id: studentId, items: lineItems, subtotal,
                    amount_paid: 0, balance_due: subtotal, status: 'Unpaid',
                    due_date: document.getElementById('if-due').value || null,
                    notes: document.getElementById('if-notes').value, created_by: Auth.getUserId()
                });
                if (error) throw error;
                await logAudit('CREATE', 'invoice', null, `Created invoice ${numData} — ₹${subtotal}`);
                showToast('Invoice created!');
            }
            closeModal();
            Pages.invoices();
        } catch (err) { showToast(err.message, 'error'); }
    });
}

function updateInvoiceTotal() {
    let total = 0;
    document.querySelectorAll('.li-amount').forEach(el => { total += Number(el.value) || 0; });
    document.getElementById('if-total').value = formatCurrency(total);
}

function editInvoice(id) { showInvoiceForm(id); }

async function deleteInvoice(id, number) {
    if (!confirm(`Delete invoice "${number}"?`)) return;
    const { error } = await supabase.from('invoices').delete().eq('id', id);
    if (error) { showToast(error.message, 'error'); return; }
    await logAudit('DELETE', 'invoice', id, `Deleted invoice ${number}`);
    showToast('Invoice deleted');
    Pages.invoices();
}

// ─── VIEW & PRINT INVOICE ───
async function viewInvoice(id) {
    const { data: inv } = await supabase.from('invoices').select('*, students(name, phone, parent_phone, class, course_type, batch, academic_session)').eq('id', id).single();
    if (!inv) { showToast('Invoice not found', 'error'); return; }
    const items = typeof inv.items === 'string' ? JSON.parse(inv.items) : inv.items;
    const { data: payments } = await supabase.from('payments').select('*').eq('invoice_id', id).eq('status', 'confirmed').order('payment_date');

    const s = cachedSettings;
    showModal(`Invoice ${inv.invoice_number}`, `
    <div class="invoice-preview" id="invoice-printable">
        <div class="inv-header"><img src="assets/logo.png" class="inv-logo"><div><h2>${s.business_name || 'Talent Academy'}</h2>
        <p>${s.business_address || ''}</p><p>${s.business_phone || ''} ${s.business_email ? '• ' + s.business_email : ''}</p></div></div>
        <div class="inv-meta"><div><strong>Invoice:</strong> ${inv.invoice_number}<br><strong>Date:</strong> ${formatDate(inv.created_at)}<br><strong>Due:</strong> ${formatDate(inv.due_date)}</div>
        <div><strong>Student:</strong> ${inv.students?.name || ''}<br><strong>Phone:</strong> ${inv.students?.phone || ''}<br><strong>Class:</strong> ${inv.students?.class || ''} ${inv.students?.course_type || ''} — ${inv.students?.batch || ''}</div></div>
        <table class="inv-table"><thead><tr><th>#</th><th>Description</th><th>Amount</th></tr></thead>
        <tbody>${items.map((item, i) => `<tr><td>${i+1}</td><td>${item.description}</td><td>${formatCurrency(item.amount)}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="2"><strong>Subtotal</strong></td><td><strong>${formatCurrency(inv.subtotal)}</strong></td></tr>
        <tr><td colspan="2">Paid</td><td class="text-success">${formatCurrency(inv.amount_paid)}</td></tr>
        <tr class="inv-balance"><td colspan="2"><strong>Balance Due</strong></td><td><strong>${formatCurrency(inv.balance_due)}</strong></td></tr></tfoot></table>
        ${(payments && payments.length) ? `<h4>Payment History</h4><table class="inv-table small-table"><thead><tr><th>Date</th><th>Method</th><th>Amount</th></tr></thead>
        <tbody>${payments.map(p => `<tr><td>${formatDate(p.payment_date)}</td><td>${p.payment_method}</td><td>${formatCurrency(p.amount)}</td></tr>`).join('')}</tbody></table>` : ''}
        ${inv.notes ? `<p class="inv-notes"><strong>Notes:</strong> ${inv.notes}</p>` : ''}
    </div>
    <div class="invoice-actions">
        <button class="btn btn-primary" onclick="printInvoice()"><span class="material-symbols-rounded">print</span> Print</button>
        ${inv.status !== 'Paid' ? `<button class="btn btn-success" onclick="showPaymentForm(${inv.id}, ${inv.student_id}, ${inv.balance_due})"><span class="material-symbols-rounded">payments</span> Record Payment</button>` : ''}
        <button class="btn btn-outline" onclick="shareWhatsApp(${inv.id})"><span class="material-symbols-rounded">share</span> WhatsApp</button>
    </div>`);
}

function printInvoice() {
    const content = document.getElementById('invoice-printable');
    const win = window.open('', '_blank');
    win.document.write(`<!DOCTYPE html><html><head><title>Invoice</title><link rel="stylesheet" href="css/style.css"><link rel="stylesheet" href="css/print.css">
    <style>body{padding:20px;background:#fff}@media print{body{padding:0}}</style></head><body>${content.innerHTML}</body></html>`);
    win.document.close();
    setTimeout(() => win.print(), 500);
}

async function shareWhatsApp(invoiceId) {
    const { data: inv } = await supabase.from('invoices').select('*, students(name, phone)').eq('id', invoiceId).single();
    if (!inv) return;
    const msg = `*${cachedSettings.business_name || 'Talent Academy'}*\n\nInvoice: ${inv.invoice_number}\nStudent: ${inv.students?.name}\nAmount: ${formatCurrency(inv.subtotal)}\nPaid: ${formatCurrency(inv.amount_paid)}\nBalance: ${formatCurrency(inv.balance_due)}\nStatus: ${inv.status}`;
    const phone = (inv.students?.phone || '').replace(/\D/g, '');
    window.open(`https://wa.me/${phone.startsWith('91') ? phone : '91' + phone}?text=${encodeURIComponent(msg)}`, '_blank');
}

// ─── PAYMENT FORM ───
function showPaymentForm(invoiceId, studentId, balanceDue) {
    closeModal();
    setTimeout(() => {
        showModal('Record Payment', `
        <form id="payment-form" class="modal-form">
            <div class="form-group"><label>Amount (₹) — Balance: ${formatCurrency(balanceDue)}</label>
                <input type="number" id="pf-amount" value="${balanceDue}" max="${balanceDue}" required></div>
            <div class="form-group"><label>Method</label>
                <select id="pf-method"><option>Cash</option><option>UPI</option><option>Bank Transfer</option><option>Cheque</option><option>Other</option></select></div>
            <div class="form-group"><label>Notes</label><textarea id="pf-notes" rows="2"></textarea></div>
            <button type="submit" class="btn btn-success btn-full"><span class="material-symbols-rounded">payments</span> ${Auth.isAdmin() ? 'Record Payment' : 'Submit for Approval'}</button>
        </form>`);

        document.getElementById('payment-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
                const amount = Number(document.getElementById('pf-amount').value);
                const { error } = await supabase.from('payments').insert({
                    invoice_id: invoiceId, student_id: studentId, amount,
                    payment_method: document.getElementById('pf-method').value,
                    notes: document.getElementById('pf-notes').value,
                    status: Auth.isAdmin() ? 'confirmed' : 'pending',
                    collected_by: Auth.getUserId()
                });
                if (error) throw error;
                if (Auth.isAdmin()) {
                    await supabase.rpc('recalculate_invoice_balance', { p_invoice_id: invoiceId });
                }
                await logAudit(Auth.isAdmin() ? 'CREATE' : 'COLLECT', 'payment', invoiceId, `${Auth.isAdmin() ? 'Recorded' : 'Collected'} ₹${amount}`);
                showToast(Auth.isAdmin() ? 'Payment recorded!' : 'Payment submitted for approval');
                closeModal();
                if (currentPage === 'payments') Pages.payments();
                else if (currentPage === 'invoices') Pages.invoices();
            } catch (err) { showToast(err.message, 'error'); }
        });
    }, 350);
}

// ─── PAYMENT APPROVAL ───
async function confirmPayment(id) {
    if (!confirm('Approve this payment?')) return;
    const { data: payment } = await supabase.from('payments').select('*').eq('id', id).single();
    if (!payment) return;
    const { error } = await supabase.from('payments').update({ status: 'confirmed', confirmed_by: Auth.getUserId(), confirmed_at: new Date().toISOString() }).eq('id', id);
    if (error) { showToast(error.message, 'error'); return; }
    await supabase.rpc('recalculate_invoice_balance', { p_invoice_id: payment.invoice_id });
    await logAudit('CONFIRM', 'payment', id, `Confirmed payment ₹${payment.amount}`);
    showToast('Payment approved!');
    Pages.payments();
}

async function rejectPayment(id) {
    const reason = prompt('Rejection reason:');
    if (reason === null) return;
    const { error } = await supabase.from('payments').update({ status: 'rejected', confirmed_by: Auth.getUserId(), confirmed_at: new Date().toISOString(), notes: reason || 'Rejected by admin' }).eq('id', id);
    if (error) { showToast(error.message, 'error'); return; }
    await logAudit('REJECT', 'payment', id, `Rejected payment — ${reason}`);
    showToast('Payment rejected');
    Pages.payments();
}

// ─── ADD USER ───
async function showAddUserForm() {
    showModal('Add Staff Account', `
    <form id="add-user-form" class="modal-form">
        <div class="form-group"><label>Email *</label><input type="email" id="uf-email" required placeholder="staff@talentacademy.com"></div>
        <div class="form-group"><label>Display Name *</label><input type="text" id="uf-name" required placeholder="Full Name"></div>
        <div class="form-group"><label>Password *</label><input type="password" id="uf-password" required placeholder="Min 6 characters" minlength="6"></div>
        <p class="text-muted">Staff will login with this email and password.</p>
        <button type="submit" class="btn btn-primary btn-full">Create Staff Account</button>
    </form>`);

    document.getElementById('add-user-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('uf-email').value.trim();
        const displayName = document.getElementById('uf-name').value.trim();
        const password = document.getElementById('uf-password').value;

        try {
            // Sign up via Supabase Auth — the trigger will create the profile
            const { data, error } = await supabase.auth.signUp({
                email, password,
                options: { data: { username: email, display_name: displayName, role: 'staff' } }
            });
            if (error) throw error;
            await logAudit('CREATE', 'user', null, `Created staff: ${displayName}`);
            showToast(`Staff account created for ${displayName}!`);
            closeModal();
            Pages.users();
        } catch (err) { showToast(err.message, 'error'); }
    });
}

async function toggleUserActive(userId, newActive) {
    const { error } = await supabase.from('profiles').update({ active: newActive }).eq('id', userId);
    if (error) { showToast(error.message, 'error'); return; }
    showToast(`User ${newActive ? 'enabled' : 'disabled'}`);
    Pages.users();
}
