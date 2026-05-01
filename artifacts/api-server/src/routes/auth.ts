import { Router, type IRouter, type Request, type Response } from "express";
import {
  loginUser,
  logoutToken,
  createUser,
  countUsers,
} from "../services/auth";
import { requireAuth } from "../middlewares/auth";

const router: IRouter = Router();

const SESSION_COOKIE = "noc_token";
const COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    maxAge: COOKIE_MAX_AGE,
    path: "/",
  });
}

function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, { path: "/" });
}

router.get("/auth/setup-status", async (_req, res) => {
  try {
    const total = await countUsers();
    res.json({ setupRequired: total === 0 });
  } catch {
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/auth/setup", async (req, res) => {
  try {
    const total = await countUsers();
    if (total > 0) {
      return res.status(409).json({ error: "already_setup", message: "System is already configured" });
    }
    const { firstName, lastName, email, username, password } = req.body as {
      firstName?: string;
      lastName?: string;
      email?: string;
      username?: string;
      password?: string;
    };
    if (!firstName || !lastName || !email || !username || !password) {
      return res.status(400).json({ error: "missing_fields", message: "All fields are required" });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: "weak_password", message: "Password must be at least 8 characters" });
    }
    const user = await createUser({
      firstName,
      lastName,
      email,
      username,
      password,
      role: "admin",
    });
    const loginResult = await loginUser(username, password);
    if (!loginResult) {
      return res.status(500).json({ error: "login_failed" });
    }
    setSessionCookie(res, loginResult.token);
    return res.status(201).json({ user, token: loginResult.token });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("unique") || msg.includes("duplicate")) {
      return res.status(409).json({ error: "conflict", message: "Email or username already exists" });
    }
    return res.status(500).json({ error: "internal_error" });
  }
});

router.post("/auth/login", async (req, res) => {
  try {
    const { username, password } = req.body as { username?: string; password?: string };
    if (!username || !password) {
      return res.status(400).json({ error: "missing_fields" });
    }
    const result = await loginUser(username, password);
    if (!result) {
      return res.status(401).json({ error: "invalid_credentials", message: "Invalid username or password" });
    }
    setSessionCookie(res, result.token);
    return res.json({ user: result.user, token: result.token });
  } catch {
    return res.status(500).json({ error: "internal_error" });
  }
});

router.post("/auth/logout", requireAuth, async (req: Request, res: Response) => {
  const token = req.cookies?.["noc_token"] ?? req.headers.authorization?.replace("Bearer ", "") ?? "";
  if (token) await logoutToken(token).catch(() => {});
  clearSessionCookie(res);
  return res.json({ success: true });
});

router.get("/auth/me", requireAuth, (req: Request, res: Response) => {
  return res.json({ user: req.user });
});

router.post("/auth/change-password", requireAuth, async (req: Request, res: Response) => {
  try {
    const { currentPassword, newPassword } = req.body as {
      currentPassword?: string;
      newPassword?: string;
    };
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: "missing_fields" });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: "weak_password", message: "Password must be at least 8 characters" });
    }
    const { db } = await import("@workspace/db");
    const { usersTable } = await import("@workspace/db");
    const { eq } = await import("drizzle-orm");
    const { verifyPassword, hashPassword } = await import("../services/auth");

    const [userRow] = await db.select().from(usersTable).where(eq(usersTable.id, req.user!.id)).limit(1);
    if (!userRow) return res.status(404).json({ error: "user_not_found" });

    const ok = await verifyPassword(currentPassword, userRow.passwordHash);
    if (!ok) return res.status(401).json({ error: "wrong_password", message: "Current password is incorrect" });

    const newHash = await hashPassword(newPassword);
    await db.update(usersTable).set({ passwordHash: newHash, updatedAt: new Date() }).where(eq(usersTable.id, req.user!.id));
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ error: "internal_error" });
  }
});

export default router;
