import { Router, type IRouter, type Request, type Response } from "express";
import {
  getAllUsers,
  getUserById,
  createUser,
  updateUser,
  deleteUser,
} from "../services/auth";
import { requireAuth, requireRole } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/users", requireRole("admin"), async (_req, res) => {
  try {
    const users = await getAllUsers();
    return res.json(users);
  } catch {
    return res.status(500).json({ error: "internal_error" });
  }
});

router.post("/users", requireRole("admin"), async (req: Request, res: Response) => {
  try {
    const { firstName, lastName, displayName, email, username, password, role, status } = req.body as {
      firstName?: string;
      lastName?: string;
      displayName?: string;
      email?: string;
      username?: string;
      password?: string;
      role?: string;
      status?: string;
    };
    if (!firstName || !lastName || !email || !username || !password) {
      return res.status(400).json({ error: "missing_fields", message: "firstName, lastName, email, username, password are required" });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: "weak_password", message: "Password must be at least 8 characters" });
    }
    const validRoles = ["admin", "operator", "viewer"];
    const finalRole = validRoles.includes(role ?? "") ? (role as "admin" | "operator" | "viewer") : "operator";

    const user = await createUser({
      firstName,
      lastName,
      displayName,
      email,
      username,
      password,
      role: finalRole,
      status: status === "inactive" ? "inactive" : "active",
    });
    return res.status(201).json(user);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("unique") || msg.includes("duplicate")) {
      return res.status(409).json({ error: "conflict", message: "Email or username already exists" });
    }
    return res.status(500).json({ error: "internal_error" });
  }
});

router.get("/users/:id", requireAuth, async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params["id"] ?? "", 10);
    if (!Number.isFinite(id)) return res.status(400).json({ error: "invalid_id" });
    if (req.user?.role !== "admin" && req.user?.id !== id) {
      return res.status(403).json({ error: "forbidden" });
    }
    const user = await getUserById(id);
    if (!user) return res.status(404).json({ error: "not_found" });
    return res.json(user);
  } catch {
    return res.status(500).json({ error: "internal_error" });
  }
});

router.put("/users/:id", requireAuth, async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params["id"] ?? "", 10);
    if (!Number.isFinite(id)) return res.status(400).json({ error: "invalid_id" });

    const isAdmin = req.user?.role === "admin";
    const isSelf = req.user?.id === id;

    if (!isAdmin && !isSelf) {
      return res.status(403).json({ error: "forbidden" });
    }

    const { firstName, lastName, displayName, email, username, password, role, status } = req.body as {
      firstName?: string;
      lastName?: string;
      displayName?: string | null;
      email?: string;
      username?: string;
      password?: string;
      role?: string;
      status?: string;
    };

    const updateData: Parameters<typeof updateUser>[1] = {};
    if (firstName !== undefined) updateData.firstName = firstName;
    if (lastName !== undefined) updateData.lastName = lastName;
    if ("displayName" in req.body) updateData.displayName = displayName ?? null;
    if (email !== undefined) updateData.email = email;
    if (username !== undefined) updateData.username = username;
    if (password !== undefined) {
      if (password.length < 8) {
        return res.status(400).json({ error: "weak_password", message: "Password must be at least 8 characters" });
      }
      updateData.password = password;
    }
    if (isAdmin) {
      const validRoles = ["admin", "operator", "viewer"];
      if (role !== undefined && validRoles.includes(role)) {
        updateData.role = role as "admin" | "operator" | "viewer";
      }
      if (status !== undefined) {
        updateData.status = status === "inactive" ? "inactive" : "active";
      }
    }

    const user = await updateUser(id, updateData);
    if (!user) return res.status(404).json({ error: "not_found" });
    return res.json(user);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("unique") || msg.includes("duplicate")) {
      return res.status(409).json({ error: "conflict", message: "Email or username already exists" });
    }
    return res.status(500).json({ error: "internal_error" });
  }
});

router.delete("/users/:id", requireRole("admin"), async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params["id"] ?? "", 10);
    if (!Number.isFinite(id)) return res.status(400).json({ error: "invalid_id" });
    if (req.user?.id === id) {
      return res.status(400).json({ error: "cannot_delete_self", message: "You cannot delete your own account" });
    }
    const deleted = await deleteUser(id);
    if (!deleted) return res.status(404).json({ error: "not_found" });
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ error: "internal_error" });
  }
});

export default router;
