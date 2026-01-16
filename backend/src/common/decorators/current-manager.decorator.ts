import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { ManagerProfile } from 'src/modules/auth/types';

interface RequestWithManager extends Request {
  user?: ManagerProfile;
}

/**
 * Custom decorator to extract the current authenticated manager from the request
 * Usage: @CurrentManager() manager: Manager
 */

export const CurrentManager = createParamDecorator(
  (data: keyof ManagerProfile | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<RequestWithManager>();
    const manager = request.user;

    if (!manager) return undefined;

    // if a specific property is requested, return just that property
    if (data) {
      return manager?.[data];
    }

    return manager;
  },
);
