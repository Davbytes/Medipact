require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/database');
const { startAllCrons } = require('./services/cron.service');
const logger = require('./config/logger');

const PORT = process.env.PORT || 5000;

// ── Graceful shutdown ─────────────────────────────────────────────────────────
const shutdown = (signal) => {
  logger.info(`${signal} received — shutting down gracefully`);
  server.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000);
};

// ── Boot sequence ─────────────────────────────────────────────────────────────
const boot = async () => {
  await connectDB();

  const server = app.listen(PORT, () => {
    logger.info(`
╔════════════════════════════════════════════╗
║       MediVault Kenya API — v1.0.0         ║
║────────────────────────────────────────────║
║  Port      : ${PORT}                           ║
║  Env       : ${(process.env.NODE_ENV || 'development').padEnd(12)}              ║
║  Health    : http://localhost:${PORT}/api/health ║
╚════════════════════════════════════════════╝
    `.trim());
  });

  // Start background cron jobs after server is up
  if (process.env.NODE_ENV !== 'test') {
    startAllCrons();
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  return server;
};

boot().catch(err => {
  logger.error(`Boot failed: ${err.message}`);
  process.exit(1);
});
