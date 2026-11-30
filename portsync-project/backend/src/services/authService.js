import crypto from 'crypto';
import { getDatabase } from '../db/database.js';

const JWT_SECRET = process.env.JWT_SECRET || 'portsync-enterprise-secret-key-2026-v2';

export const authService = {
  hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${hash}`;
  },

  verifyPassword(password, storedHash) {
    if (!storedHash || !storedHash.includes(':')) {
      // Fallback for simple demo hash
      return storedHash === password;
    }
    const [salt, key] = storedHash.split(':');
    const keyBuffer = Buffer.from(key, 'hex');
    const derivedKey = crypto.scryptSync(password, salt, 64);
    return crypto.timingSafeEqual(keyBuffer, derivedKey);
  },

  generateToken(user) {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({
      id: user.id,
      username: user.username,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      department: user.department,
      terminal: user.terminal,
      exp: Math.floor(Date.now() / 1000) + (24 * 60 * 60) // 24 hours
    })).toString('base64url');
    const signature = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${payload}`).digest('base64url');
    return `${header}.${payload}.${signature}`;
  },

  verifyToken(token) {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, payload, signature] = parts;
    const expectedSig = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${payload}`).digest('base64url');
    if (signature !== expectedSig) return null;

    try {
      const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      if (data.exp && data.exp < Math.floor(Date.now() / 1000)) {
        return null; // Expired
      }
      return data;
    } catch {
      return null;
    }
  },

  login(usernameOrEmail, password, ipAddress = '127.0.0.1') {
    const db = getDatabase();
    const user = db.prepare(`
      SELECT * FROM users WHERE (username = ? OR email = ?) COLLATE NOCASE
    `).get(usernameOrEmail, usernameOrEmail);

    if (!user) {
      const err = new Error('Invalid username or credentials');
      err.status = 401;
      throw err;
    }

    if (user.status !== 'Active') {
      const err = new Error(`Account is currently ${user.status}. Contact administrator.`);
      err.status = 403;
      throw err;
    }

    const isValid = this.verifyPassword(password, user.password_hash);
    if (!isValid) {
      const err = new Error('Invalid username or credentials');
      err.status = 401;
      throw err;
    }

    // Update last login
    const nowIso = new Date().toISOString();
    db.prepare('UPDATE users SET last_login = ? WHERE id = ?').run(nowIso, user.id);

    // Get user permissions
    const permissions = this.getUserPermissions(user.role);

    // Record audit log
    this.logAudit({
      userId: user.id,
      username: user.username,
      role: user.role,
      action: 'LOGIN',
      resource: 'AUTH',
      details: `User successfully logged in via ${user.department}`,
      ipAddress
    });

    const token = this.generateToken(user);
    const { password_hash, ...safeUser } = user;
    return {
      token,
      user: {
        ...safeUser,
        permissions
      }
    };
  },

  getUserPermissions(roleId) {
    const db = getDatabase();
    if (roleId === 'admin' || roleId === 'super_admin') {
      return db.prepare('SELECT id FROM permissions').all().map(p => p.id);
    }
    const rows = db.prepare(`
      SELECT permission_id FROM role_permissions WHERE role_id = ?
    `).all(roleId);
    return rows.map(r => r.permission_id);
  },

  getUserById(id) {
    const db = getDatabase();
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!user) return null;
    const { password_hash, ...safeUser } = user;
    safeUser.permissions = this.getUserPermissions(user.role);
    return safeUser;
  },

  getAllUsers() {
    const db = getDatabase();
    const users = db.prepare('SELECT id, username, email, full_name, role, department, terminal, status, avatar_color, created_at, last_login FROM users ORDER BY created_at ASC').all();
    return users.map(u => ({
      ...u,
      permissions: this.getUserPermissions(u.role)
    }));
  },

  createUser(userData, creatorUsername = 'admin') {
    const db = getDatabase();
    const existing = db.prepare('SELECT id FROM users WHERE username = ? OR email = ?').get(userData.username, userData.email);
    if (existing) {
      const err = new Error('Username or email already exists');
      err.status = 409;
      throw err;
    }

    const count = db.prepare('SELECT COUNT(*) as cnt FROM users').get().cnt;
    const id = `USR-${String(count + 1).padStart(3, '0')}`;
    const hash = this.hashPassword(userData.password || 'password123');
    const nowIso = new Date().toISOString();

    db.prepare(`
      INSERT INTO users (id, username, email, password_hash, full_name, role, department, terminal, status, avatar_color, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      userData.username,
      userData.email,
      hash,
      userData.full_name || userData.username,
      userData.role || 'truck_driver',
      userData.department || 'Operations',
      userData.terminal || 'Nhava Sheva Terminal · JNPT',
      userData.status || 'Active',
      userData.avatar_color || '#2685FF',
      nowIso
    );

    this.logAudit({
      userId: id,
      username: creatorUsername,
      role: 'admin',
      action: 'USER_CREATE',
      resource: `USER:${id}`,
      details: `Created new user ${userData.username} with role ${userData.role}`
    });

    return this.getUserById(id);
  },

  updateUser(id, fields, updaterUsername = 'admin') {
    const db = getDatabase();
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!user) {
      const err = new Error(`User not found: ${id}`);
      err.status = 404;
      throw err;
    }

    const updates = {};
    if (fields.full_name) updates.full_name = fields.full_name;
    if (fields.role) updates.role = fields.role;
    if (fields.department) updates.department = fields.department;
    if (fields.status) updates.status = fields.status;
    if (fields.email) updates.email = fields.email;
    if (fields.avatar_color) updates.avatar_color = fields.avatar_color;
    if (fields.password) updates.password_hash = this.hashPassword(fields.password);

    const keys = Object.keys(updates);
    if (keys.length === 0) return this.getUserById(id);

    const setClause = keys.map(k => `${k} = @${k}`).join(', ');
    db.prepare(`UPDATE users SET ${setClause} WHERE id = @id`).run({ ...updates, id });

    this.logAudit({
      userId: id,
      username: updaterUsername,
      role: 'admin',
      action: 'USER_UPDATE',
      resource: `USER:${id}`,
      details: `Updated fields: ${keys.join(', ')}`
    });

    return this.getUserById(id);
  },

  deleteUser(id, deleterUsername = 'admin') {
    const db = getDatabase();
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!user) {
      const err = new Error(`User not found: ${id}`);
      err.status = 404;
      throw err;
    }
    if (user.role === 'admin' || user.role === 'super_admin') {
      const adminCount = db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role IN ('admin', 'super_admin')").get().cnt;
      if (adminCount <= 1) {
        const err = new Error('Cannot delete the last remaining administrator');
        err.status = 400;
        throw err;
      }
    }

    db.prepare('DELETE FROM users WHERE id = ?').run(id);

    this.logAudit({
      userId: id,
      username: deleterUsername,
      role: 'admin',
      action: 'USER_DELETE',
      resource: `USER:${id}`,
      details: `Deleted user ${user.username} (${user.role})`
    });

    return { message: `User ${user.username} deleted successfully` };
  },

  getAllRoles() {
    const db = getDatabase();
    const roles = db.prepare('SELECT * FROM roles ORDER BY id ASC').all();
    return roles.map(r => ({
      ...r,
      permissions: this.getUserPermissions(r.id)
    }));
  },

  getAllPermissions() {
    const db = getDatabase();
    return db.prepare('SELECT * FROM permissions ORDER BY category, id ASC').all();
  },

  updateRolePermissions(roleId, permissionIds, updaterUsername = 'admin') {
    const db = getDatabase();
    const execute = db.transaction(() => {
      db.prepare('DELETE FROM role_permissions WHERE role_id = ?').run(roleId);
      const insert = db.prepare('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)');
      for (const pid of permissionIds) {
        insert.run(roleId, pid);
      }
    });
    execute();

    this.logAudit({
      username: updaterUsername,
      role: 'admin',
      action: 'ROLE_PERMISSIONS_UPDATE',
      resource: `ROLE:${roleId}`,
      details: `Updated permissions for ${roleId} (Count: ${permissionIds.length})`
    });

    return { roleId, permissions: permissionIds };
  },

  logAudit({ userId = null, username, role, action, resource, details = null, ipAddress = '127.0.0.1' }) {
    try {
      const db = getDatabase();
      const nowIso = new Date().toISOString();
      db.prepare(`
        INSERT INTO audit_logs (user_id, username, role, action, resource, details, ip_address, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(userId, username, role, action, resource, details, ipAddress, nowIso);
    } catch (e) {
      console.error('Audit log error:', e.message);
    }
  },

  getAuditLogs(limit = 100) {
    const db = getDatabase();
    return db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?').all(limit);
  }
};
