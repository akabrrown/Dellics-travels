import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthTokenService } from '../auth-token.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { ALLOW_FORCE_PASSWORD_CHANGE_KEY } from '../decorators/allow-force-password-change.decorator';

@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(
    private readonly tokenService: AuthTokenService,
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers['authorization'];

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Authentication token required.');
    }

    const token = authHeader.replace('Bearer ', '').trim();
    const payload = this.tokenService.verifyAdminToken(token);

    if (!payload) {
      throw new UnauthorizedException('Invalid or expired operations token.');
    }

    const dbUser = await this.prisma.user.findUnique({
      where: { id: payload.id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        admin_role_id: true,
        admin_status: true,
        admin_token_version: true,
        must_change_password: true,
      },
    });

    if (!dbUser || dbUser.role !== 'ADMIN' || !dbUser.admin_role_id) {
      throw new UnauthorizedException('Operations account is not authorized.');
    }

    if (dbUser.admin_status === 'DEACTIVATED' || dbUser.admin_status === 'REMOVED') {
      throw new UnauthorizedException('This administrative account has been deactivated.');
    }

    if ((dbUser.admin_token_version ?? 0) !== (payload.tokenVersion ?? 0)) {
      throw new UnauthorizedException('Session has been revoked. Please sign in again.');
    }

    const allowForceChange = this.reflector.getAllAndOverride<boolean>(
      ALLOW_FORCE_PASSWORD_CHANGE_KEY,
      [context.getHandler(), context.getClass()],
    );

    if ((dbUser.must_change_password || payload.mustChangePassword) && !allowForceChange) {
      throw new ForbiddenException('Password change required before accessing admin resources.');
    }

    request.user = {
      id: dbUser.id,
      email: dbUser.email,
      name: dbUser.name,
      roleId: dbUser.admin_role_id,
      adminStatus: dbUser.admin_status,
      mustChangePassword: dbUser.must_change_password,
      tokenVersion: dbUser.admin_token_version,
    };

    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles) {
      return true;
    }

    if (dbUser.admin_role_id === 'master_admin') {
      return true;
    }

    if (!requiredRoles.includes(dbUser.admin_role_id)) {
      throw new ForbiddenException('Insufficient permissions to access this endpoint.');
    }

    return true;
  }
}
