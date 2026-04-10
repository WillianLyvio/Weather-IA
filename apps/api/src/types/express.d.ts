import type { UserRole } from "@nro-weather/shared";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        role: UserRole;
        email: string;
        name: string;
      };
    }
  }
}

export {};
