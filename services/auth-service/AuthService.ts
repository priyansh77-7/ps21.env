import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { extractBearerToken, getActiveInvocationContext } from '../../gateway/GraftGateway';
import type {
  AuthenticateInput,
  AuthSessionResult,
  PublicUser,
  RegisterUserInput,
  SessionVerificationResult,
  UserRole,
} from './types';

interface StoredUser extends PublicUser {
  passwordHash: string | null;
}

const VALID_ROLES = new Set<UserRole>(['admin', 'operator', 'customer']);
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const actualBuf = scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(actualBuf, expectedBuf);
}

/**
 * Independent Auth & Identity Microservice.
 * Pure TypeScript class with public methods — automatically exposed via Graftcode Gateway (gg)
 * without manual Express routes, controllers, or DTO boilerplate.
 */
export class AuthServiceImpl {
  private users = new Map<string, StoredUser>();
  private signingKey: Buffer;

  constructor() {
    const envSecret = process.env.GRAFT_SESSION_SECRET;
    this.signingKey = envSecret && envSecret.length >= 16 ? Buffer.from(envSecret, 'utf8') : randomBytes(32);
    this.seedInitialUsers();
  }

  private seedInitialUsers(): void {
    const seeded: StoredUser[] = [
      {
        id: 'usr_1001',
        name: 'Elena Rostova',
        email: 'elena.rostova@nordicgrid.io',
        role: 'admin',
        organization: 'NordicGrid Systems',
        createdAt: '2026-10-12T08:15:00.000Z',
        passwordHash: null,
      },
      {
        id: 'usr_1002',
        name: 'Marcus Chen',
        email: 'm.chen@pacificfab.com',
        role: 'operator',
        organization: 'Pacific Fab Logistics',
        createdAt: '2026-10-28T14:40:00.000Z',
        passwordHash: null,
      },
      {
        id: 'usr_1003',
        name: 'Priya Nair',
        email: 'priya.nair@helioscompute.dev',
        role: 'customer',
        organization: 'Helios Compute Labs',
        createdAt: '2026-11-09T11:20:00.000Z',
        passwordHash: null,
      },
      {
        id: 'usr_1004',
        name: 'David Morales',
        email: 'dmorales@vanguardedge.net',
        role: 'customer',
        organization: 'Vanguard Edge Infra',
        createdAt: '2026-11-21T16:05:00.000Z',
        passwordHash: null,
      },
    ];

    for (const user of seeded) {
      this.users.set(user.id, user);
    }
  }

  private toPublicUser(user: StoredUser): PublicUser {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      organization: user.organization,
      createdAt: user.createdAt,
    };
  }

  private signToken(user: StoredUser): { token: string; expiresAt: string } {
    const exp = Date.now() + SESSION_TTL_MS;
    const payload = Buffer.from(
      JSON.stringify({ sub: user.id, email: user.email, role: user.role, exp }),
      'utf8',
    ).toString('base64url');
    const sig = createHmac('sha256', this.signingKey).update(payload).digest('base64url');
    return {
      token: `${payload}.${sig}`,
      expiresAt: new Date(exp).toISOString(),
    };
  }

  private verifyTokenInternal(token: string): SessionVerificationResult {
    if (!token || typeof token !== 'string') {
      return { valid: false, reason: 'Missing session token.' };
    }
    const parts = token.split('.');
    if (parts.length !== 2) {
      return { valid: false, reason: 'Malformed session token.' };
    }
    const [payload, providedSig] = parts;
    const expectedSig = createHmac('sha256', this.signingKey).update(payload).digest('base64url');
    const providedBuf = Buffer.from(providedSig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
      return { valid: false, reason: 'Invalid session signature.' };
    }

    try {
      const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
        sub: string;
        exp: number;
      };
      if (typeof decoded.exp !== 'number' || Date.now() > decoded.exp) {
        return { valid: false, reason: 'Session token has expired.' };
      }
      const user = this.users.get(decoded.sub);
      if (!user) {
        return { valid: false, reason: 'Account no longer exists.' };
      }
      return { valid: true, user: this.toPublicUser(user) };
    } catch {
      return { valid: false, reason: 'Corrupted session payload.' };
    }
  }

  public async getWorkspaceSession(): Promise<AuthSessionResult> {
    const defaultAdmin = this.users.get('usr_1001');
    if (!defaultAdmin) {
      throw new Error('Default workspace account unavailable.');
    }
    const { token, expiresAt } = this.signToken(defaultAdmin);
    return {
      token,
      user: this.toPublicUser(defaultAdmin),
      expiresAt,
    };
  }

  public async registerUser(input: RegisterUserInput): Promise<AuthSessionResult> {
    if (!input || typeof input !== 'object') {
      throw new Error('Registration details are required.');
    }

    const name = typeof input.name === 'string' ? input.name.trim() : '';
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    const organization = typeof input.organization === 'string' ? input.organization.trim() : '';
    const password = typeof input.password === 'string' ? input.password : '';

    if (name.length < 2) {
      throw new Error('Full name must be at least 2 characters.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Enter a valid email address.');
    }
    if (organization.length < 2) {
      throw new Error('Organization name must be at least 2 characters.');
    }
    if (password.length < 8) {
      throw new Error('Password must be at least 8 characters.');
    }

    for (const existing of this.users.values()) {
      if (existing.email === email) {
        throw new Error(`An account for ${email} already exists.`);
      }
    }

    // Self-registered accounts default to customer or operator; admin elevation requires an admin caller
    const requestedRole: UserRole =
      input.role && VALID_ROLES.has(input.role) && input.role !== 'admin' ? input.role : 'customer';

    const newUser: StoredUser = {
      id: `usr_${1000 + this.users.size + 1}`,
      name,
      email,
      role: requestedRole,
      organization,
      createdAt: new Date().toISOString(),
      passwordHash: hashPassword(password),
    };

    this.users.set(newUser.id, newUser);
    const { token, expiresAt } = this.signToken(newUser);
    return {
      token,
      user: this.toPublicUser(newUser),
      expiresAt,
    };
  }

  public async authenticate(input: AuthenticateInput): Promise<AuthSessionResult> {
    if (!input || typeof input !== 'object') {
      throw new Error('Email and password are required.');
    }

    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    const password = typeof input.password === 'string' ? input.password : '';

    if (!email || !password) {
      throw new Error('Enter both email and password to sign in.');
    }

    const found = Array.from(this.users.values()).find((u) => u.email === email);
    if (!found || !found.passwordHash || !verifyPassword(password, found.passwordHash)) {
      throw new Error('Invalid email or password.');
    }

    const { token, expiresAt } = this.signToken(found);
    return {
      token,
      user: this.toPublicUser(found),
      expiresAt,
    };
  }

  public async verifySession(token: string): Promise<SessionVerificationResult> {
    return this.verifyTokenInternal(token);
  }

  public async getUserProfile(userId: string): Promise<PublicUser | null> {
    const user = this.users.get(userId);
    return user ? this.toPublicUser(user) : null;
  }

  public async listUsers(): Promise<PublicUser[]> {
    return Array.from(this.users.values())
      .map((u) => this.toPublicUser(u))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }

  public async updateUserRole(userId: string, role: UserRole): Promise<PublicUser> {
    if (!VALID_ROLES.has(role)) {
      throw new Error(`Unsupported role "${role}".`);
    }

    const ctx = getActiveInvocationContext();
    const token = extractBearerToken(ctx?.headers);
    const verification = token ? this.verifyTokenInternal(token) : { valid: false, reason: 'Missing Authorization header.' };
    if (!verification.valid || !verification.user) {
      throw new Error(verification.reason || 'Authentication required to change user roles.');
    }
    if (verification.user.role !== 'admin') {
      throw new Error('Only administrators can update user roles.');
    }

    const target = this.users.get(userId);
    if (!target) {
      throw new Error(`User "${userId}" not found.`);
    }

    target.role = role;
    return this.toPublicUser(target);
  }
}
