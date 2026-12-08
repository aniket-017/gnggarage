/** PM2 process file for the API + website on the VPS. */
module.exports = {
  apps: [
    {
      name: 'gnggarage-api',
      cwd: __dirname,
      script: 'npm',
      args: 'run start -w api',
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
