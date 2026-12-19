const path = require('node:path');

const apiDirectory = path.join(__dirname, 'apps', 'api');
const webDirectory = path.join(__dirname, 'apps', 'web');

module.exports = {
  apps: [
    {
      name: 'ruwansiri-api',
      cwd: apiDirectory,
      script: 'dist/main.js',
      node_args: '--env-file=.env',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        HOST: '127.0.0.1',
        PORT: '4600',
      },
      time: true,
    },
    {
      name: 'ruwansiri-web',
      cwd: webDirectory,
      script: require.resolve('next/dist/bin/next', { paths: [webDirectory] }),
      args: 'start --hostname 127.0.0.1 --port 3600',
      instances: 1,
      exec_mode: 'fork',
      env: { NODE_ENV: 'production' },
      time: true,
    },
  ],
};
