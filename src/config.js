// App settings. Change the name here (also "name" in app.json).
export const APP_NAME = 'Rent A Car Manager';
export const DEVELOPER = 'Xeon Net';
export const DEVELOPER_SITE = 'https://xeonnet.site';
export const SUPPORT = 'Contact Xeon Net for help.';
// Xeon Net contact shown in "About app" (leave '' to hide). WhatsApp: 0300-1234567 style.
export const SUPPORT_WHATSAPP = '';
export const SUPPORT_EMAIL = '';
export const PRIVACY_URL = 'https://adnan267.github.io/rentacar/privacy-policy.html'; // needed for the Play Store

// Supabase project (Xeon Net). The anon key is public by design; security comes from the database rules.
export const SUPABASE_URL = 'https://bwnjpppaoayfklidkxep.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_v3omNbP2nm12rHDojaIMfw_9_tCu92L';

export const OFFLINE_DAYS = 7;      // the app must reach the internet at least once in this many days
export const LOCK_AFTER_MIN = 5;    // ask for the PIN again after this many minutes in the background
export const PIN_TRIES = 5;         // wrong PINs allowed before a full online login is required
