const { startServer } = require('./src/app');

startServer().catch((err) => {
  console.error('Ошибка запуска:', err);
  process.exit(1);
});
