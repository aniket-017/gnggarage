import './loadEnv.js';
// dsf

function required(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (!v) throw new Error(`Missing env var ${name}. Copy apps/api/.env.example to apps/api/.env and fill it in.`);
  return v;
}

export const env = {
  /** Pooled Neon URL for app traffic (hostname includes -pooler). */
  databaseUrl: required('DATABASE_URL'),
  /** Direct Neon URL for migrations / session features. */
  databaseUrlUnpooled: process.env.DATABASE_URL_UNPOOLED || '',
  jwtSecret: required('JWT_SECRET', 'dev-only-secret-change-me'),
  geminiApiKey: process.env.GEMINI_API_KEY ?? '',
  geminiModel: process.env.GEMINI_MODEL ?? 'gemini-3.5-flash',
  port: Number(process.env.PORT ?? 7413),
  webDir: process.env.WEB_DIR || '',
  site: {
    name: process.env.SITE_NAME || 'GNG Garage',
    legalName: process.env.SITE_LEGAL_NAME || '',
    email: process.env.SITE_EMAIL || '',
    phone: process.env.SITE_PHONE || '',
    address: process.env.SITE_ADDRESS || '',
    grievanceOfficer: process.env.SITE_GRIEVANCE_OFFICER || '',
    jurisdiction: process.env.SITE_JURISDICTION || '',
  },
};
