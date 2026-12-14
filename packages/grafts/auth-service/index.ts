import { GraftConfig, invokeGraftMethod } from '../config';
import type {
  AuthenticateInput,
  AuthSessionResult,
  PublicUser,
  RegisterUserInput,
  SessionVerificationResult,
  UserRole,
} from '../../../services/auth-service/types';

export { GraftConfig };
export type {
  AuthenticateInput,
  AuthSessionResult,
  PublicUser,
  RegisterUserInput,
  SessionVerificationResult,
  UserRole,
};

/**
 * Strongly-typed Graft proxy for AuthService.
 * Generated from services/auth-service/AuthService.ts — zero manual REST clients or DTO mappers.
 */
export class AuthService {
  static registerUser(input: RegisterUserInput): Promise<AuthSessionResult> {
    return invokeGraftMethod<AuthSessionResult>('AuthService', 'registerUser', [input]);
  }

  static authenticate(input: AuthenticateInput): Promise<AuthSessionResult> {
    return invokeGraftMethod<AuthSessionResult>('AuthService', 'authenticate', [input]);
  }

  static getWorkspaceSession(): Promise<AuthSessionResult> {
    return invokeGraftMethod<AuthSessionResult>('AuthService', 'getWorkspaceSession', []);
  }

  static verifySession(token: string): Promise<SessionVerificationResult> {
    return invokeGraftMethod<SessionVerificationResult>('AuthService', 'verifySession', [token]);
  }

  static getUserProfile(userId: string): Promise<PublicUser | null> {
    return invokeGraftMethod<PublicUser | null>('AuthService', 'getUserProfile', [userId]);
  }

  static listUsers(): Promise<PublicUser[]> {
    return invokeGraftMethod<PublicUser[]>('AuthService', 'listUsers', []);
  }

  static updateUserRole(userId: string, role: UserRole): Promise<PublicUser> {
    return invokeGraftMethod<PublicUser>('AuthService', 'updateUserRole', [userId, role]);
  }
}
