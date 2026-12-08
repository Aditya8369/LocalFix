import { AppError } from '../middleware/errorHandler.js';
import { hashPassword, signJwt, verifyPassword } from '../utils/crypto.js';
function mapUserRow(row) {
    return {
        id: row.id,
        name: row.name,
        email: row.email,
        role: row.role,
        ward: row.ward ?? '',
        createdAt: row.created_at,
    };
}
export class AuthService {
    db;
    config;
    constructor(db, config) {
        this.db = db;
        this.config = config;
    }
    register(input) {
        const existing = this.db
            .prepare('SELECT id FROM users WHERE email = ?')
            .get(input.email);
        if (existing) {
            throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
        }
        const passwordHash = hashPassword(input.password);
        const result = this.db
            .prepare(`INSERT INTO users (name, email, password_hash, role, ward)
         VALUES (?, ?, ?, 'resident', ?)`)
            .run(input.name, input.email, passwordHash, input.ward ?? '');
        const userRow = this.db
            .prepare('SELECT id, name, email, password_hash, role, ward, created_at FROM users WHERE id = ?')
            .get(Number(result.lastInsertRowid));
        const user = mapUserRow(userRow);
        const token = signJwt({ sub: user.id, email: user.email, name: user.name, role: user.role }, this.config.jwtSecret, this.config.jwtExpiresInSeconds);
        return { user, token };
    }
    login(input) {
        const userRow = this.db
            .prepare('SELECT id, name, email, password_hash, role, ward, created_at FROM users WHERE email = ?')
            .get(input.email);
        if (!userRow || !verifyPassword(input.password, userRow.password_hash)) {
            throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
        }
        const user = mapUserRow(userRow);
        const token = signJwt({ sub: user.id, email: user.email, name: user.name, role: user.role }, this.config.jwtSecret, this.config.jwtExpiresInSeconds);
        return { user, token };
    }
    getById(userId) {
        const userRow = this.db
            .prepare('SELECT id, name, email, password_hash, role, ward, created_at FROM users WHERE id = ?')
            .get(userId);
        return userRow ? mapUserRow(userRow) : null;
    }
}
