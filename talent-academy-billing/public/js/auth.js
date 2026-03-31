// ═══ AUTH MODULE ═══
const Auth = {
    currentUser: null,
    currentProfile: null,

    async init() {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
            await this.loadProfile(session.user);
            return true;
        }
        return false;
    },

    async login(email, password) {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await this.loadProfile(data.user);
        return data;
    },

    async loadProfile(user) {
        this.currentUser = user;
        const { data: profile, error } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', user.id)
            .single();
        if (error) throw error;
        this.currentProfile = profile;
    },

    async logout() {
        await supabase.auth.signOut();
        this.currentUser = null;
        this.currentProfile = null;
    },

    isAdmin() {
        return this.currentProfile?.role === 'admin';
    },

    getDisplayName() {
        return this.currentProfile?.display_name || 'User';
    },

    getUserId() {
        return this.currentUser?.id;
    },

    getRole() {
        return this.currentProfile?.role || 'staff';
    }
};

// ═══ LOGIN UI ═══
document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const btn = document.getElementById('login-btn');
    const errorDiv = document.getElementById('login-error');

    btn.disabled = true;
    btn.innerHTML = '<span class="material-symbols-rounded spin">progress_activity</span> Signing in...';
    errorDiv.style.display = 'none';

    try {
        await Auth.login(email, password);
        if (!Auth.currentProfile?.active) {
            await Auth.logout();
            throw new Error('Account is disabled. Contact admin.');
        }
        showApp();
    } catch (err) {
        errorDiv.textContent = err.message || 'Login failed';
        errorDiv.style.display = 'block';
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<span class="material-symbols-rounded">login</span> Sign In';
    }
});
