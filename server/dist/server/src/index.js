import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { openDatabase } from './db/database.js';
import { seedDatabaseIfEmpty } from './db/seed.js';
const config = loadConfig();
const db = openDatabase(config.dbPath);
if (config.nodeEnv !== 'production') {
    seedDatabaseIfEmpty(db);
}
const { app } = createApp(db, config);
const server = app.listen(config.port, () => {
    console.log(`LocalFix API listening on http://localhost:${config.port}`);
});
function shutdown() {
    server.close(() => {
        db.close();
        process.exit(0);
    });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
