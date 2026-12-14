export type UserRole = 'admin' | 'operator' | 'customer';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  organization: string;
  createdAt: string;
}

export interface AuthSessionResult {
  token: string;
  user: PublicUser;
  expiresAt: string;
}

export interface SessionVerificationResult {
  valid: boolean;
  user?: PublicUser;
  reason?: string;
}

export interface RegisterUserInput {
  name: string;
  email: string;
  password: string;
  organization: string;
  role?: UserRole;
}

export interface AuthenticateInput {
  email: string;
  password: string;
}
