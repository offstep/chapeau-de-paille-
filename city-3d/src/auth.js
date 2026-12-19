import { createClient } from '@neon/neon-js';

const AUTH_URL = import.meta.env.VITE_NEON_AUTH_URL || 'https://ep-lucky-cloud-bjhk6ir0.neonauth.c-3.eu-west-2.aws.neon.tech/chapeau_de_paille/auth';
export const neonAuth = createClient({ auth: { url: AUTH_URL } }).auth;
export const API_BASE = import.meta.env.VITE_API_BASE_URL || 'https://chapeau-de-paille.vercel.app';
