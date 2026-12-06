import express from 'express';
import { z } from 'zod';
import { authService } from '../services/authService.js';
import { requireRole, requireAdminAuth } from '../middleware/authMiddleware.js';

const router = express.Router();

const loginSchema = z.object({
  username: z.string().min(1, 'Username or email is required'),
  password: z.string().min(1, 'Password is required')
});

router.post('/auth/login', (req, res, next) => {
  try {
    const { username, password } = loginSchema.parse(req.body);
    const ip = req.ip || req.socket.remoteAddress || '127.0.0.1';
    const result = authService.login(username, password, ip);
    res.json({
      ...result,
      role: result.user.role
    });
  } catch (err) {
    next(err);
  }
});

router.get('/auth/me', (req, res) => {
  const isAuth = Boolean(req.user && req.user.isAuthenticated);
  res.json({
    authenticated: isAuth,
    user: isAuth ? req.user : null
  });
});

router.get('/auth/users', requireAdminAuth, (req, res, next) => {
  try {
    const users = authService.getAllUsers();
    res.json(users);
  } catch (err) {
    next(err);
  }
});

const createUserSchema = z.object({
  username: z.string().min(3),
  email: z.string().email(),
  password: z.string().min(6).optional(),
  full_name: z.string().min(1),
  role: z.string().min(1),
  department: z.string().min(1),
  terminal: z.string().optional(),
  status: z.enum(['Active', 'Inactive', 'Suspended']).default('Active'),
  avatar_color: z.string().optional()
});

router.post('/auth/users', requireAdminAuth, (req, res, next) => {
  try {
    const validated = createUserSchema.parse(req.body);
    const user = authService.createUser(validated, req.user?.username || 'admin');
    res.status(201).json({ message: 'User created successfully', user });
  } catch (err) {
    next(err);
  }
});

router.put('/auth/users/:id', requireAdminAuth, (req, res, next) => {
  try {
    const updated = authService.updateUser(req.params.id, req.body, req.user?.username || 'admin');
    res.json({ message: 'User updated successfully', user: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/auth/users/:id', requireAdminAuth, (req, res, next) => {
  try {
    const result = authService.deleteUser(req.params.id, req.user?.username || 'admin');
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/auth/roles', (req, res, next) => {
  try {
    const roles = authService.getAllRoles();
    res.json(roles);
  } catch (err) {
    next(err);
  }
});

router.get('/auth/permissions', (req, res, next) => {
  try {
    const perms = authService.getAllPermissions();
    res.json(perms);
  } catch (err) {
    next(err);
  }
});

router.put('/auth/roles/:id/permissions', requireAdminAuth, (req, res, next) => {
  try {
    const { permissions } = req.body;
    if (!Array.isArray(permissions)) {
      return res.status(400).json({ error: 'permissions must be an array of permission IDs' });
    }
    const result = authService.updateRolePermissions(req.params.id, permissions, req.user?.username || 'admin');
    res.json({ message: `Permissions updated for role ${req.params.id}`, result });
  } catch (err) {
    next(err);
  }
});

router.get('/auth/audit-logs', requireRole('admin', 'super_admin', 'port_manager'), (req, res, next) => {
  try {
    const limit = Number(req.query.limit) || 100;
    const logs = authService.getAuditLogs(limit);
    res.json(logs);
  } catch (err) {
    next(err);
  }
});

// Admin-only impersonation / workspace role switch (strictly requires existing Admin JWT)
router.post('/auth/switch-role', requireAdminAuth, (req, res, next) => {
  try {
    const roleId = req.body.role;
    const db = authService.getAllUsers();
    const user = db.find(u => u.role === roleId && u.status === 'Active') || db.find(u => u.role === roleId);
    if (!user) {
      return res.status(404).json({ error: `No active user found with role: ${roleId}` });
    }
    const token = authService.generateToken(user);
    res.json({ token, role: user.role, user });
  } catch (err) {
    next(err);
  }
});

export default router;
