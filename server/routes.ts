import type { Express } from "express";
import { createServer, type Server } from "node:http";
import pg from "pg";
import * as fs from "fs";
import * as path from "path";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

function generateCode(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let code = "MHA";
  for (let i = 0; i < 5; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Admin password for accessing admin panel
  const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";

  // Serve admin panel
  app.get("/admin", (req, res) => {
    const adminPath = path.resolve(process.cwd(), "server", "templates", "admin-panel.html");
    res.sendFile(adminPath);
  });

  // Verify admin password middleware
  const verifyAdmin = (req: any, res: any, next: any) => {
    const password = req.headers["x-admin-password"];
    if (password !== ADMIN_PASSWORD) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    next();
  };

  // Get all codes (admin only)
  app.get("/api/admin/codes", verifyAdmin, async (req, res) => {
    try {
      const result = await pool.query(
        "SELECT * FROM activation_codes ORDER BY created_at DESC"
      );
      res.json(result.rows);
    } catch (error) {
      console.error("Error fetching codes:", error);
      res.status(500).json({ error: "Failed to fetch codes" });
    }
  });

  // Generate new code (admin only)
  app.post("/api/admin/codes", verifyAdmin, async (req, res) => {
    try {
      const { customer_name, notes } = req.body;
      let code = generateCode();
      
      // Ensure unique code
      let exists = true;
      while (exists) {
        const check = await pool.query(
          "SELECT id FROM activation_codes WHERE code = $1",
          [code]
        );
        if (check.rows.length === 0) {
          exists = false;
        } else {
          code = generateCode();
        }
      }

      const result = await pool.query(
        "INSERT INTO activation_codes (code, customer_name, notes) VALUES ($1, $2, $3) RETURNING *",
        [code, customer_name || null, notes || null]
      );
      res.json(result.rows[0]);
    } catch (error) {
      console.error("Error creating code:", error);
      res.status(500).json({ error: "Failed to create code" });
    }
  });

  // Delete code (admin only)
  app.delete("/api/admin/codes/:id", verifyAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      await pool.query("DELETE FROM activation_codes WHERE id = $1", [id]);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting code:", error);
      res.status(500).json({ error: "Failed to delete code" });
    }
  });

  // Reset code (remove device binding - admin only)
  app.post("/api/admin/codes/:id/reset", verifyAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const result = await pool.query(
        "UPDATE activation_codes SET device_id = NULL, is_used = FALSE, activated_at = NULL WHERE id = $1 RETURNING *",
        [id]
      );
      res.json(result.rows[0]);
    } catch (error) {
      console.error("Error resetting code:", error);
      res.status(500).json({ error: "Failed to reset code" });
    }
  });

  // Activate code (from app)
  app.post("/api/activate", async (req, res) => {
    try {
      const { code, device_id } = req.body;
      
      if (!code || !device_id) {
        return res.status(400).json({ error: "Code and device ID required" });
      }

      const cleanCode = code.toUpperCase().trim();
      
      // Find the code
      const result = await pool.query(
        "SELECT * FROM activation_codes WHERE code = $1",
        [cleanCode]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Invalid code", success: false });
      }

      const codeRecord = result.rows[0];

      // Check if already used on another device
      if (codeRecord.is_used && codeRecord.device_id !== device_id) {
        return res.status(403).json({ 
          error: "Code already used on another device", 
          success: false 
        });
      }

      // If already used on this device, just return success
      if (codeRecord.is_used && codeRecord.device_id === device_id) {
        return res.json({ success: true, message: "Already activated" });
      }

      // Activate and bind to device
      await pool.query(
        "UPDATE activation_codes SET is_used = TRUE, device_id = $1, activated_at = CURRENT_TIMESTAMP WHERE code = $2",
        [device_id, cleanCode]
      );

      res.json({ success: true, message: "Activated successfully" });
    } catch (error) {
      console.error("Error activating code:", error);
      res.status(500).json({ error: "Activation failed", success: false });
    }
  });

  // Check activation status (from app)
  app.post("/api/check-activation", async (req, res) => {
    try {
      const { device_id } = req.body;
      
      if (!device_id) {
        return res.json({ activated: false });
      }

      const result = await pool.query(
        "SELECT code FROM activation_codes WHERE device_id = $1 AND is_used = TRUE",
        [device_id]
      );

      if (result.rows.length > 0) {
        return res.json({ activated: true, code: result.rows[0].code });
      }

      res.json({ activated: false });
    } catch (error) {
      console.error("Error checking activation:", error);
      res.json({ activated: false });
    }
  });

  const httpServer = createServer(app);

  return httpServer;
}
