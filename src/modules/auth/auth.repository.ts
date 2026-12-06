import { query } from '../../config/db';
import { Role } from '../../types/roles';

export interface UserRow {
  id: number;
  name: string;
  email: string;
  password: string;
  role: Role;
  created_at: Date;
  updated_at: Date;
}

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  created_at: Date;
  updated_at: Date;
}

export interface CreateUserData {
  name: string;
  email: string;
  password: string;
  role: Role;
}

export const authRepository = {
  async findByEmail(email: string): Promise<UserRow | null> {
    const result = await query<UserRow>('SELECT * FROM users WHERE email = $1', [
      email,
    ]);
    return result.rows[0] ?? null;
  },

  async findById(id: number): Promise<PublicUser | null> {
    const result = await query<PublicUser>(
      `SELECT id, name, email, role, created_at, updated_at
       FROM users
       WHERE id = $1`,
      [id],
    );
    return result.rows[0] ?? null;
  },

  async create(data: CreateUserData): Promise<PublicUser> {
    const result = await query<PublicUser>(
      `INSERT INTO users (name, email, password, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, role, created_at, updated_at`,
      [data.name, data.email, data.password, data.role],
    );
    return result.rows[0];
  },
};
