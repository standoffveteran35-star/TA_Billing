// public/js/supabase-client.js
// =============================================
// Supabase Configuration for Talent Academy
// =============================================

// These are your PUBLIC keys — safe for browser
// The anon key is DESIGNED to be public (RLS protects your data)
const SUPABASE_URL = 'https://dywoyxpcwlreozmuwnrm.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImR5d295eHBjd2xyZW96bXV3bnJtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM0NTg0MzcsImV4cCI6MjA4OTAzNDQzN30.usOaNlb2Yuk3JEZ5NpdnktxAo0MR2QAqWq-Nm6NS2o8';

// Initialize Supabase client
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// =============================================
// Auth Helper Functions
// =============================================

// Check if user is logged in
async function getCurrentUser() {
    const { data: { user }, error } = await supabase.auth.getUser();
    return user;
}

// Redirect to login if not authenticated
async function requireAuth() {
    const user = await getCurrentUser();
    if (!user) {
        window.location.href = '/index.html';
        return null;
    }
    return user;
}

// Login function
async function loginUser(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({
        email: email,
        password: password
    });
    
    if (error) {
        throw new Error(error.message);
    }
    
    return data;
}

// Logout function
async function logoutUser() {
    const { error } = await supabase.auth.signOut();
    if (error) {
        console.error('Logout error:', error);
    }
    window.location.href = '/index.html';
}

// Listen for auth state changes
supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') {
        window.location.href = '/index.html';
    }
});

console.log('✅ Supabase client initialized');
