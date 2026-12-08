import { loadConfig } from '../config.js';
import { openDatabase } from './database.js';
import { seedDatabaseIfEmpty } from './seed.js';

const config = loadConfig();
const db = openDatabase(config.dbPath);
const seeded = seedDatabaseIfEmpty(db);
console.log(seeded ? 'LocalFix database seeded with sample civic data.' : 'Database already contains data; skipping seed.');
db.close();
