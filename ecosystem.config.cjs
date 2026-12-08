/** PM2 process file for the API + website on the VPS. */
module.exports = {
  apps: [
    {
      name: 'gnggarage-api',
      cwd: __dirname,
      // Prefer tsx binary over `npm run` — more reliable under non-interactive PM2/SSH.
      script: 'node_modules/tsx/dist/cli.mjs',
      args: 'apps/api/src/server.ts',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        PORT: 7413,
      },
    },
  ],
};
