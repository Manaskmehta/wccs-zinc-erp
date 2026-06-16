/** @type {import('pm2').StartOptions} */
module.exports = {
  apps: [
    {
      name: 'wccs-zinc-erp',
      cwd: __dirname,
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 3005',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
        PORT: 3005,
      },
      error_file: './logs/pm2-error.log',
      out_file: './logs/pm2-out.log',
      merge_logs: true,
      time: true,
    },
    {
      name: 'wccs-zinc-erp-dev',
      cwd: __dirname,
      script: 'node_modules/next/dist/bin/next',
      args: 'dev -p 3005',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'development',
        PORT: 3005,
      },
      error_file: './logs/pm2-dev-error.log',
      out_file: './logs/pm2-dev-out.log',
      merge_logs: true,
      time: true,
    },
  ],
};
