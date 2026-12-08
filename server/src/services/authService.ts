import type { UserDTO } from '../../../shared/types.js';
import type { AppConfig } from '../config.js';
import type { DB } from '../db/database.js';
import { AppError } from '../middleware/errorHandler.js';
import { hashPassword, signJwt, verifyPassword } from '../utils/crypto.js';

interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: 'resident' | 'official';
  ward: string | null;
  created_at: string;
}

function mapUserRow(row: UserRow): UserDTO {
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
  constructor(
    private readonly db: DB,
    private readonly config: AppConfig
  ) {}

  register(input: { name: string; email: string; password: string; ward?: string }): {
    user: UserDTO;
    token: string;
  } {
    const existing = this.db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(input.email) as { id: number } | undefined;

    if (existing) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
    }

    const passwordHash = hashPassword(input.password);
    const result = this.db
      .prepare(
        `INSERT INTO users (name, email, password_hash, role, ward)
         VALUES (?, ?, ?, 'resident', ?)`
      )
      .run(input.name, input.email, passwordHash, input.ward ?? '');

    const userRow = this.db
      .prepare('SELECT id, name, email, password_hash, role, ward, created_at FROM users WHERE id = ?')
      .get(Number(result.lastInsertRowid)) as unknown as UserRow;

    const user = mapUserRow(userRow);
    const token = signJwt(
      { sub: user.id, email: user.email, name: user.name, role: user.role },
      this.config.jwtSecret,
      this.config.jwtExpiresInSeconds
    );

    return { user, token };
  }

  login(input: { email: string; password: string }): { user: UserDTO; token: string } {
    const userRow = this.db
      .prepare('SELECT id, name, email, password_hash, role, ward, created_at FROM users WHERE email = ?')
      .get(input.email) as unknown as UserRow | undefined;

    if (!userRow || !verifyPassword(input.password, userRow.password_hash)) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const user = mapUserRow(userRow);
    const token = signJwt(
      { sub: user.id, email: user.email, name: user.name, role: user.role },
      this.config.jwtSecret,
      this.config.jwtExpiresInSeconds
    );

    return { user, token };
  }

  getById(userId: number): UserDTO | null {
    const userRow = this.db
      .prepare('SELECT id, name, email, password_hash, role, ward, created_at FROM users WHERE id = ?')
      .get(userId) as unknown as UserRow | undefined;

    return userRow ? mapUserRow(userRow) : null;
  }
}
