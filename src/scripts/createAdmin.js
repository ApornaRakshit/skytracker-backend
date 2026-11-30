
import 'dotenv/config';

import bcrypt from 'bcryptjs';
import db from '../config/database.js';

async function createAdmin() {
  try {
    const name = process.env.ADMIN_NAME?.trim();
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD;

    if (!name || !email || !password) {
      throw new Error(
        'ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD are required in .env'
      );
    }

    if (password.length < 12) {
      throw new Error('Password must contain at least 12 characters');
    }

    if (Buffer.byteLength(password, 'utf8') > 72) {
      throw new Error('Password must not exceed 72 UTF-8 bytes');
    }

    const [existing] = await db.execute(
      'SELECT id FROM admin_users WHERE email = ? LIMIT 1',
      [email]
    );

    if (existing.length > 0) {
      throw new Error('An administrator with this email already exists');
    }

    const passwordHash = await bcrypt.hash(password, 12);

    await db.execute(
      `INSERT INTO admin_users
        (name, email, password_hash, role, is_active)
       VALUES (?, ?, ?, 'super_admin', TRUE)`,
      [name, email, passwordHash]
    );

    console.log('--------------------------------');
    console.log('ADMIN ACCOUNT CREATED');
    console.log('--------------------------------');
    console.log(`Name: ${name}`);
    console.log(`Email: ${email}`);
    console.log('Role: super_admin');
    console.log('Password: securely hashed');
    console.log('--------------------------------');

  } catch (error) {
    console.error('Admin creation failed:', error.message);
    process.exitCode = 1;

  } finally {
    await db.end();
  }
}

createAdmin();
