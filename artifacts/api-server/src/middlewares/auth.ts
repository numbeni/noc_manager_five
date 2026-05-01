import type { Request, Response, NextFunction } from "express";
import { validateToken, type AuthUser, type UserRole } from "../services/auth";

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

function extractToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (auth?.startsWith("Bearer ")) return auth.slice(7);
  const cookie = req.cookies?.["noc_token"];
  if (typeof cookie === "string" && cookie.length > 0) return cookie;
  return null;
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: "unauthorized", message: "Authentication required" });
    return;
  }
  const user = await validateToken(token);
  if (!user) {
    res.status(401).json({ error: "unauthorized", message: "Invalid or expired session" });
    return;
  }
  req.user = user;
  next();
}

export function requireRole(...roles: UserRole[]) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    await requireAuth(req, res, () => {
      if (!req.user) {
        res.status(401).json({ error: "unauthorized" });
        return;
      }
      if (!roles.includes(req.user.role)) {
        res.status(403).json({ error: "forbidden", message: "Insufficient permissions" });
        return;
      }
      next();
    });
  };
}
