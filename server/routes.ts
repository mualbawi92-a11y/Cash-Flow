import type { Express } from "express";
import { createServer, type Server } from "node:http";
import pg from "pg";
import * as XLSX from "xlsx";
import * as path from "path";
import * as fs from "fs";
import multer from "multer";
import nodemailer from "nodemailer";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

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
  // Initialize DB tables
  try {
    await pool.query(`CREATE TABLE IF NOT EXISTS announcements (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      is_active BOOLEAN DEFAULT TRUE
    )`);
    await pool.query(`ALTER TABLE device_activations ADD COLUMN IF NOT EXISTS transaction_limit INTEGER DEFAULT 100`);

    await pool.query(`CREATE TABLE IF NOT EXISTS agent_pair_requests (
      id TEXT PRIMARY KEY,
      from_peer_id TEXT NOT NULL,
      from_office_name TEXT NOT NULL,
      to_peer_id TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);
    await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS agent_pair_requests_pending_unique
      ON agent_pair_requests (from_peer_id, to_peer_id)
      WHERE status = 'pending'`);

    await pool.query(`CREATE TABLE IF NOT EXISTS peer_registry (
      peer_id TEXT PRIMARY KEY,
      office_name TEXT,
      last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`);

    await pool.query(`CREATE TABLE IF NOT EXISTS peer_transfers (
      id TEXT PRIMARY KEY,
      from_peer_id TEXT NOT NULL,
      to_peer_id TEXT NOT NULL,
      from_office_name TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      beneficiary_name TEXT NOT NULL,
      beneficiary_phone TEXT,
      amount NUMERIC NOT NULL,
      currency TEXT NOT NULL,
      receiving_city TEXT,
      notes TEXT,
      commission NUMERIC DEFAULT 0,
      commission_currency TEXT DEFAULT 'USD',
      transfer_number TEXT,
      otp TEXT,
      otp_expiry TIMESTAMP,
      status TEXT DEFAULT 'pending',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      delivered_at TIMESTAMP
    )`);
    // ── ترقية الجداول الموجودة ──────────────────────────────────────────────
    await pool.query(`ALTER TABLE peer_transfers ADD COLUMN IF NOT EXISTS transfer_number TEXT`).catch(() => {});
  } catch (e) { console.error("DB init error:", e); }

  // Admin password for accessing admin panel
  const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";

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
      const { customer_name, notes, subscription_type } = req.body;
      const subType = subscription_type === 'lifetime' ? 'lifetime' : 'annual';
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
        "INSERT INTO activation_codes (code, customer_name, notes, subscription_type) VALUES ($1, $2, $3, $4) RETURNING *",
        [code, customer_name || null, notes || null, subType]
      );
      res.json(result.rows[0]);
    } catch (error) {
      console.error("Error creating code:", error);
      res.status(500).json({ error: "Failed to create code" });
    }
  });

  // Update code (admin only)
  app.put("/api/admin/codes/:id", verifyAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const { customer_name, notes } = req.body;
      const result = await pool.query(
        "UPDATE activation_codes SET customer_name = $1, notes = $2 WHERE id = $3 RETURNING *",
        [customer_name || null, notes || null, id]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Code not found" });
      }
      res.json(result.rows[0]);
    } catch (error) {
      console.error("Error updating code:", error);
      res.status(500).json({ error: "Failed to update code" });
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

  // Get admin settings (admin only)
  app.get("/api/admin/settings", verifyAdmin, async (req, res) => {
    try {
      const result = await pool.query("SELECT key, value FROM admin_settings");
      const settings: Record<string, string> = {};
      result.rows.forEach((row: any) => { settings[row.key] = row.value; });
      res.json(settings);
    } catch (error) {
      console.error("Error fetching settings:", error);
      res.status(500).json({ error: "Failed to fetch settings" });
    }
  });

  // Update admin settings (admin only)
  app.put("/api/admin/settings", verifyAdmin, async (req, res) => {
    try {
      const { whatsapp, phone, facebook, website, annual_price, lifetime_price } = req.body;
      const pairs = [
        ['whatsapp', whatsapp || ''],
        ['phone', phone || ''],
        ['facebook', facebook || ''],
        ['website', website || ''],
        ['annual_price', annual_price || ''],
        ['lifetime_price', lifetime_price || ''],
      ];
      for (const [key, value] of pairs) {
        await pool.query(
          "INSERT INTO admin_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2",
          [key, value]
        );
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Error updating settings:", error);
      res.status(500).json({ error: "Failed to update settings" });
    }
  });

  // Get app config - public endpoint (used by app to check review mode)
  app.get("/api/app-config", async (req, res) => {
    try {
      const result = await pool.query("SELECT value FROM admin_settings WHERE key = 'review_mode'");
      const reviewMode = result.rows.length > 0 && result.rows[0].value === 'true';
      res.json({ reviewMode });
    } catch {
      res.json({ reviewMode: false });
    }
  });

  // Toggle review mode (admin only)
  app.post("/api/admin/review-mode", verifyAdmin, async (req, res) => {
    try {
      const { enabled } = req.body;
      const value = enabled ? 'true' : 'false';
      await pool.query(
        "INSERT INTO admin_settings (key, value) VALUES ('review_mode', $1) ON CONFLICT (key) DO UPDATE SET value = $1",
        [value]
      );
      res.json({ success: true, reviewMode: enabled });
    } catch (error) {
      console.error("Error toggling review mode:", error);
      res.status(500).json({ error: "Failed to toggle review mode" });
    }
  });

  // Get contact info (public - for app to show)
  app.get("/api/contact-info", async (req, res) => {
    try {
      const result = await pool.query("SELECT key, value FROM admin_settings WHERE key IN ('whatsapp', 'phone', 'facebook', 'website')");
      const info: Record<string, string> = {};
      result.rows.forEach((row: any) => { info[row.key] = row.value; });
      res.json(info);
    } catch (error) {
      res.json({ whatsapp: '', phone: '', facebook: '', website: '' });
    }
  });

  // Get device transaction limit (public)
  app.get("/api/device-limit", async (req, res) => {
    try {
      const { device_id } = req.query;
      if (!device_id) return res.json({ limit: 100 });
      const result = await pool.query(
        "SELECT transaction_limit FROM device_activations WHERE device_id = $1",
        [device_id]
      );
      const limit = result.rows.length > 0 ? (result.rows[0].transaction_limit ?? 100) : 100;
      res.json({ limit });
    } catch {
      res.json({ limit: 100 });
    }
  });

  // Update device transaction limit (admin only)
  app.put("/api/admin/devices/:id/limit", verifyAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const { transaction_limit } = req.body;
      const limit = parseInt(transaction_limit);
      if (isNaN(limit)) return res.status(400).json({ error: "Invalid limit" });
      const result = await pool.query(
        "UPDATE device_activations SET transaction_limit = $2 WHERE id = $1 RETURNING *",
        [id, limit]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: "Device not found" });
      res.json(result.rows[0]);
    } catch (error) {
      res.status(500).json({ error: "Failed to update limit" });
    }
  });

  // Get active announcements (public)
  app.get("/api/announcements", async (req, res) => {
    try {
      const result = await pool.query(
        "SELECT * FROM announcements WHERE is_active = TRUE ORDER BY created_at DESC"
      );
      res.json(result.rows);
    } catch {
      res.json([]);
    }
  });

  // Admin: get all announcements
  app.get("/api/admin/announcements", verifyAdmin, async (req, res) => {
    try {
      const result = await pool.query("SELECT * FROM announcements ORDER BY created_at DESC");
      res.json(result.rows);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch announcements" });
    }
  });

  // Admin: create announcement
  app.post("/api/admin/announcements", verifyAdmin, async (req, res) => {
    try {
      const { title, body, is_active } = req.body;
      if (!title || !body) return res.status(400).json({ error: "Title and body required" });
      const result = await pool.query(
        "INSERT INTO announcements (title, body, is_active) VALUES ($1, $2, $3) RETURNING *",
        [title, body, is_active !== false]
      );
      res.json(result.rows[0]);
    } catch (error) {
      res.status(500).json({ error: "Failed to create announcement" });
    }
  });

  // Admin: toggle announcement active
  app.put("/api/admin/announcements/:id", verifyAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const { is_active } = req.body;
      const result = await pool.query(
        "UPDATE announcements SET is_active = $2 WHERE id = $1 RETURNING *",
        [id, is_active]
      );
      res.json(result.rows[0]);
    } catch (error) {
      res.status(500).json({ error: "Failed to update announcement" });
    }
  });

  // Admin: delete announcement
  app.delete("/api/admin/announcements/:id", verifyAdmin, async (req, res) => {
    try {
      await pool.query("DELETE FROM announcements WHERE id = $1", [req.params.id]);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to delete announcement" });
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

      if (codeRecord.is_used && codeRecord.device_id === device_id) {
        return res.json({ 
          success: true, 
          message: "Already activated", 
          activated_at: codeRecord.activated_at,
          subscription_type: codeRecord.subscription_type || 'annual'
        });
      }

      const updateResult = await pool.query(
        "UPDATE activation_codes SET is_used = TRUE, device_id = $1, activated_at = CURRENT_TIMESTAMP WHERE code = $2 RETURNING activated_at, subscription_type",
        [device_id, cleanCode]
      );

      res.json({ 
        success: true, 
        message: "Activated successfully", 
        activated_at: updateResult.rows[0].activated_at,
        subscription_type: updateResult.rows[0].subscription_type || 'annual'
      });
    } catch (error) {
      console.error("Error activating code:", error);
      res.status(500).json({ error: "Activation failed", success: false });
    }
  });

  // Register device (from app - called on first launch)
  app.post("/api/register-device", async (req, res) => {
    try {
      const { device_id } = req.body;
      if (!device_id) return res.json({ success: false });
      await pool.query(
        "INSERT INTO device_activations (device_id) VALUES ($1) ON CONFLICT (device_id) DO NOTHING",
        [device_id]
      );
      res.json({ success: true });
    } catch (error) {
      console.error("Error registering device:", error);
      res.json({ success: false });
    }
  });

  // Check activation status (from app) - checks both tables
  app.post("/api/check-activation", async (req, res) => {
    try {
      const { device_id } = req.body;
      
      if (!device_id) {
        return res.json({ activated: false });
      }

      // Check activation_codes table (old code-based system)
      const result = await pool.query(
        "SELECT code, activated_at, subscription_type FROM activation_codes WHERE device_id = $1 AND is_used = TRUE",
        [device_id]
      );

      if (result.rows.length > 0) {
        return res.json({ 
          activated: true, 
          code: result.rows[0].code, 
          activated_at: result.rows[0].activated_at,
          subscription_type: result.rows[0].subscription_type || 'lifetime'
        });
      }

      // Check device_activations table (new direct activation system)
      const devResult = await pool.query(
        "SELECT activated_at, subscription_type FROM device_activations WHERE device_id = $1 AND status = 'activated'",
        [device_id]
      );

      if (devResult.rows.length > 0) {
        return res.json({ 
          activated: true, 
          activated_at: devResult.rows[0].activated_at,
          subscription_type: devResult.rows[0].subscription_type || 'lifetime'
        });
      }

      res.json({ activated: false });
    } catch (error) {
      console.error("Error checking activation:", error);
      res.json({ activated: false });
    }
  });

  // Get all pending/activated devices (admin only)
  app.get("/api/admin/devices", verifyAdmin, async (req, res) => {
    try {
      const result = await pool.query(
        "SELECT * FROM device_activations ORDER BY registered_at DESC"
      );
      res.json(result.rows);
    } catch (error) {
      console.error("Error fetching devices:", error);
      res.status(500).json({ error: "Failed to fetch devices" });
    }
  });

  // Activate a device (admin only)
  app.post("/api/admin/devices/:id/activate", verifyAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const { customer_name, notes, subscription_type } = req.body;
      const subType = subscription_type === 'annual' ? 'annual' : 'lifetime';
      const result = await pool.query(
        "UPDATE device_activations SET status = 'activated', activated_at = CURRENT_TIMESTAMP, customer_name = COALESCE($2, customer_name), notes = COALESCE($3, notes), subscription_type = $4, transaction_limit = -1 WHERE id = $1 RETURNING *",
        [id, customer_name || null, notes || null, subType]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: "Device not found" });
      res.json(result.rows[0]);
    } catch (error) {
      console.error("Error activating device:", error);
      res.status(500).json({ error: "Failed to activate device" });
    }
  });

  // Set subscription type for a device (annual or lifetime) → auto sets limit to -1
  app.put("/api/admin/devices/:id/subscription", verifyAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const { subscription_type } = req.body;
      if (subscription_type !== 'annual' && subscription_type !== 'lifetime') {
        return res.status(400).json({ error: "subscription_type must be 'annual' or 'lifetime'" });
      }
      const result = await pool.query(
        `UPDATE device_activations
         SET subscription_type = $2,
             status = 'activated',
             activated_at = COALESCE(activated_at, CURRENT_TIMESTAMP),
             transaction_limit = -1
         WHERE id = $1 RETURNING *`,
        [id, subscription_type]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: "Device not found" });
      res.json(result.rows[0]);
    } catch (error) {
      console.error("Error updating subscription:", error);
      res.status(500).json({ error: "Failed to update subscription" });
    }
  });

  // Deactivate a device (admin only)
  app.post("/api/admin/devices/:id/deactivate", verifyAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const result = await pool.query(
        "UPDATE device_activations SET status = 'pending', activated_at = NULL, transaction_limit = 100 WHERE id = $1 RETURNING *",
        [id]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: "Device not found" });
      res.json(result.rows[0]);
    } catch (error) {
      console.error("Error deactivating device:", error);
      res.status(500).json({ error: "Failed to deactivate device" });
    }
  });

  // Update device info (admin only)
  app.put("/api/admin/devices/:id", verifyAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const { customer_name, notes } = req.body;
      const result = await pool.query(
        "UPDATE device_activations SET customer_name = $2, notes = $3 WHERE id = $1 RETURNING *",
        [id, customer_name || null, notes || null]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: "Device not found" });
      res.json(result.rows[0]);
    } catch (error) {
      console.error("Error updating device:", error);
      res.status(500).json({ error: "Failed to update device" });
    }
  });

  // Delete device (admin only)
  app.delete("/api/admin/devices/:id", verifyAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      await pool.query("DELETE FROM device_activations WHERE id = $1", [id]);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting device:", error);
      res.status(500).json({ error: "Failed to delete device" });
    }
  });

  app.post("/api/import/excel-data", upload.single("file"), async (req, res) => {
    try {
      let buffer: Buffer;
      if (req.file) {
        console.log("File received via multer:", req.file.originalname, "size:", req.file.size);
        buffer = req.file.buffer;
      } else if (req.body?.fileData) {
        console.log("File received via base64 JSON, fileName:", req.body.fileName);
        buffer = Buffer.from(req.body.fileData, "base64");
      } else {
        console.log("No file in request. Content-Type:", req.headers["content-type"]);
        return res.status(400).json({ error: "No file uploaded" });
      }

      const workbook = XLSX.read(buffer, { type: "buffer" });
      const allImportData: any[] = [];

      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        const data: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });
        
        if (data.length < 5) continue;

        const accountNameRow = String(data[0]?.[0] || "");
        const dateRow = String(data[1]?.[0] || "");
        const phoneRow = String(data[2]?.[0] || "");
        const addressRow = String(data[3]?.[0] || "");

        const accountName = accountNameRow.replace("اسم الحساب :", "").replace("اسم الحساب:", "").trim();
        const openDate = dateRow.replace("تاريخ فتح الحساب :-", "").replace("تاريخ فتح الحساب:", "").trim();
        const phone = phoneRow.replace("الهاتف :", "").replace("الهاتف:", "").trim();
        const address = addressRow.replace("العنوان :", "").replace("العنوان:", "").trim();

        const transactions: any[] = [];
        const referencedAccounts = new Set<string>();

        for (let i = 5; i < data.length; i++) {
          const row = data[i];
          if (!row || row.length < 6) continue;
          
          const dateVal = row[0];
          const debit = Number(row[2]) || 0;
          const credit = Number(row[3]) || 0;
          const balance = Number(row[4]) || 0;
          const details = String(row[5] || "");

          if (typeof dateVal === "string" && (dateVal.includes("إجمالي") || dateVal.includes("الرصيد الحالي"))) {
            continue;
          }

          let dateStr = "";
          if (typeof dateVal === "number") {
            const excelDate = new Date((dateVal - 25569) * 86400 * 1000);
            dateStr = excelDate.toISOString();
          }

          let counterParty = "";
          let transferDirection = "";
          const transferToMatch = details.match(/\(تحويل إلى\s*:?\s*-?\s*(.+?)\)/);
          const transferFromMatch = details.match(/\(تحويل من\s*:?\s*-?\s*(.+?)\)/);
          
          if (transferToMatch) {
            counterParty = transferToMatch[1].trim();
            transferDirection = "to";
            referencedAccounts.add(counterParty);
          } else if (transferFromMatch) {
            counterParty = transferFromMatch[1].trim();
            transferDirection = "from";
            referencedAccounts.add(counterParty);
          }

          const cleanDetails = details
            .replace(/\(تحويل إلى\s*:?\s*-?\s*.+?\)\s*/, "")
            .replace(/\(تحويل من\s*:?\s*-?\s*.+?\)\s*/, "")
            .trim();

          transactions.push({
            date: dateStr,
            debit,
            credit,
            balance,
            details: cleanDetails,
            fullDetails: details,
            counterParty,
            transferDirection,
          });
        }

        allImportData.push({
          fileName: req.file.originalname,
          accountName,
          openDate,
          phone,
          address,
          referencedAccounts: Array.from(referencedAccounts),
          transactions,
          totalTransactions: transactions.length,
        });
      }

      res.json({ 
        success: true, 
        data: allImportData,
        totalFiles: 1,
      });
    } catch (error: any) {
      console.error("Error parsing Excel:", error);
      res.status(500).json({ error: "Failed to parse Excel file", details: error.message });
    }
  });

  app.post("/api/import/balance-sheet", upload.single("file"), async (req, res) => {
    try {
      let buffer: Buffer;
      if (req.file) {
        console.log("Balance file received via multer:", req.file.originalname, "size:", req.file.size);
        buffer = req.file.buffer;
      } else if (req.body?.fileData) {
        console.log("Balance file received via base64 JSON, fileName:", req.body.fileName);
        buffer = Buffer.from(req.body.fileData, "base64");
      } else {
        console.log("No file in balance-sheet request. Content-Type:", req.headers["content-type"]);
        return res.status(400).json({ error: "No file uploaded" });
      }

      const workbook = XLSX.read(buffer, { type: "buffer" });
      const balanceData: any[] = [];

      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        const data: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });
        
        if (data.length < 2) continue;

        const header = data[0];
        if (!header || !Array.isArray(header)) continue;
        const headerStr = header.map(h => String(h || "").trim());
        
        const hasBalanceHeader = headerStr.some(h => h.includes("الرصيد")) && headerStr.some(h => h.includes("الاسم"));
        if (!hasBalanceHeader) continue;

        const nameIdx = headerStr.findIndex(h => h.includes("الاسم"));
        const balanceIdx = headerStr.findIndex(h => h.includes("الرصيد"));
        const lastPayIdx = headerStr.findIndex(h => h.includes("سداد"));

        for (let i = 1; i < data.length; i++) {
          const row = data[i];
          if (!row || !row[nameIdx]) continue;
          
          const name = String(row[nameIdx]).trim();
          const balance = Number(row[balanceIdx]) || 0;
          let lastPayment = "";
          if (lastPayIdx >= 0 && row[lastPayIdx]) {
            lastPayment = String(row[lastPayIdx]);
          }

          if (!name) continue;

          balanceData.push({
            name,
            balance,
            lastPayment,
            fileName: req.file.originalname,
          });
        }
      }

      res.json({ 
        success: true, 
        data: balanceData,
        totalAccounts: balanceData.length,
      });
    } catch (error: any) {
      console.error("Error parsing balance sheet:", error);
      res.status(500).json({ error: "Failed to parse balance sheet", details: error.message });
    }
  });

  // ─── شبكة الوكلاء P2P ──────────────────────────────────────────────────────

  app.post("/api/network/register-peer", async (req: Request, res: Response) => {
    try {
      const { peerId, officeName } = req.body;
      if (!peerId) return res.status(400).json({ error: "peerId مطلوب" });
      await pool.query(
        `INSERT INTO peer_registry (peer_id, office_name, last_seen)
         VALUES ($1, $2, NOW())
         ON CONFLICT (peer_id) DO UPDATE SET office_name = $2, last_seen = NOW()`,
        [peerId, officeName || ""]
      );
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: "فشل التسجيل" });
    }
  });

  function generateTransferId(): string {
    return "TRF-" + Math.floor(100000000 + Math.random() * 900000000).toString();
  }

  function generateTransferNumber(): string {
    // 8 أرقام فقط بدون حروف
    return Math.floor(10000000 + Math.random() * 90000000).toString();
  }

  function generateOTPCode(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  app.post("/api/network/transfers", async (req: Request, res: Response) => {
    try {
      const { fromPeerId, toPeerId, fromOfficeName, senderName, beneficiaryName, beneficiaryPhone, amount, currency, receivingCity, notes, commission, commissionCurrency } = req.body;
      if (!fromPeerId || !toPeerId || !senderName || !beneficiaryName || !amount || !currency) {
        return res.status(400).json({ error: "بيانات غير مكتملة" });
      }
      const id = generateTransferId();
      const transferNumber = generateTransferNumber();
      // OTP يُولَّد فوراً ويُعطى للمستفيد الحقيقي — بدون انتهاء صلاحية
      const otp = generateOTPCode();
      const result = await pool.query(
        `INSERT INTO peer_transfers
          (id, from_peer_id, to_peer_id, from_office_name, sender_name, beneficiary_name, beneficiary_phone,
           amount, currency, receiving_city, notes, commission, commission_currency, transfer_number, otp, otp_expiry, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,NULL,'awaiting_approval') RETURNING *`,
        [id, fromPeerId, toPeerId, fromOfficeName, senderName, beneficiaryName, beneficiaryPhone || null,
         amount, currency, receivingCity || null, notes || null, commission || 0, commissionCurrency || currency,
         transferNumber, otp]
      );
      const row = result.rows[0];
      res.json({
        id: row.id, fromPeerId: row.from_peer_id, toPeerId: row.to_peer_id, fromOfficeName: row.from_office_name,
        senderName: row.sender_name, beneficiaryName: row.beneficiary_name, beneficiaryPhone: row.beneficiary_phone,
        amount: parseFloat(row.amount), currency: row.currency, receivingCity: row.receiving_city, notes: row.notes,
        commission: parseFloat(row.commission), commissionCurrency: row.commission_currency,
        transferNumber: row.transfer_number, otp: row.otp,
        status: row.status, createdAt: row.created_at,
      });
    } catch (error: any) {
      console.error("Error creating network transfer:", error);
      res.status(500).json({ error: "فشل إنشاء الحوالة", details: error.message });
    }
  });

  app.get("/api/network/transfers/incoming/:peerId", async (req: Request, res: Response) => {
    try {
      const { peerId } = req.params;
      const result = await pool.query(
        "SELECT * FROM peer_transfers WHERE to_peer_id = $1 ORDER BY created_at DESC",
        [peerId]
      );
      const rows = result.rows.map((row: any) => ({
        id: row.id, fromPeerId: row.from_peer_id, toPeerId: row.to_peer_id, fromOfficeName: row.from_office_name,
        senderName: row.sender_name, beneficiaryName: row.beneficiary_name, beneficiaryPhone: row.beneficiary_phone,
        amount: parseFloat(row.amount), currency: row.currency, receivingCity: row.receiving_city, notes: row.notes,
        commission: parseFloat(row.commission), commissionCurrency: row.commission_currency,
        transferNumber: row.transfer_number, otp: row.otp, otpExpiry: row.otp_expiry, status: row.status,
        createdAt: row.created_at, deliveredAt: row.delivered_at,
      }));
      res.json(rows);
    } catch (error: any) {
      console.error("Error fetching incoming transfers:", error);
      res.status(500).json({ error: "فشل جلب الحوالات" });
    }
  });

  app.get("/api/network/transfers/outgoing/:peerId", async (req: Request, res: Response) => {
    try {
      const { peerId } = req.params;
      const result = await pool.query(
        "SELECT * FROM peer_transfers WHERE from_peer_id = $1 ORDER BY created_at DESC",
        [peerId]
      );
      const rows = result.rows.map((row: any) => ({
        id: row.id, fromPeerId: row.from_peer_id, toPeerId: row.to_peer_id, fromOfficeName: row.from_office_name,
        senderName: row.sender_name, beneficiaryName: row.beneficiary_name, beneficiaryPhone: row.beneficiary_phone,
        amount: parseFloat(row.amount), currency: row.currency, receivingCity: row.receiving_city, notes: row.notes,
        commission: parseFloat(row.commission), commissionCurrency: row.commission_currency,
        transferNumber: row.transfer_number, otp: row.otp, otpExpiry: row.otp_expiry, status: row.status,
        createdAt: row.created_at, deliveredAt: row.delivered_at,
      }));
      res.json(rows);
    } catch (error: any) {
      console.error("Error fetching outgoing transfers:", error);
      res.status(500).json({ error: "فشل جلب الحوالات" });
    }
  });

  app.post("/api/network/transfers/:id/otp", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const check = await pool.query("SELECT * FROM peer_transfers WHERE id = $1", [id]);
      if (check.rows.length === 0) return res.status(404).json({ error: "الحوالة غير موجودة" });
      if (check.rows[0].status === "delivered") return res.status(400).json({ error: "الحوالة مُسلَّمة مسبقاً" });
      if (check.rows[0].status === "cancelled") return res.status(400).json({ error: "الحوالة ملغية" });

      // إذا كان OTP مُولَّداً مسبقاً عند الإنشاء — نُعيده مباشرةً
      if (check.rows[0].otp) {
        return res.json({ otp: check.rows[0].otp, expiry: check.rows[0].otp_expiry || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString() });
      }

      // حوالات قديمة بدون OTP — نولّده الآن (للتوافق مع الإصدارات السابقة)
      const otp = generateOTPCode();
      const expiry = new Date(Date.now() + 30 * 60 * 1000);
      await pool.query(
        "UPDATE peer_transfers SET otp = $1, otp_expiry = $2, status = 'otp_generated' WHERE id = $3",
        [otp, expiry, id]
      );
      res.json({ otp, expiry: expiry.toISOString() });
    } catch (error: any) {
      console.error("Error generating OTP:", error);
      res.status(500).json({ error: "فشل توليد الرمز" });
    }
  });

  app.post("/api/network/transfers/:id/deliver", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { otp } = req.body;
      if (!otp) return res.status(400).json({ error: "الرمز مطلوب" });

      const check = await pool.query("SELECT * FROM peer_transfers WHERE id = $1", [id]);
      if (check.rows.length === 0) return res.status(404).json({ error: "الحوالة غير موجودة" });
      const transfer = check.rows[0];
      if (transfer.status === "delivered") return res.status(400).json({ error: "الحوالة مُسلَّمة مسبقاً" });
      if (transfer.status === "cancelled") return res.status(400).json({ error: "الحوالة ملغية" });
      if (transfer.otp !== otp) return res.status(400).json({ error: "الرمز غير صحيح" });
      // انتهاء الصلاحية يُفحص فقط إذا كان مضبوطاً (حوالات قديمة بدون OTP فوري)
      if (transfer.otp_expiry && new Date(transfer.otp_expiry) < new Date()) return res.status(400).json({ error: "انتهت صلاحية الرمز" });

      const deliveredAt = new Date();
      const result = await pool.query(
        "UPDATE peer_transfers SET status = 'delivered', delivered_at = $1 WHERE id = $2 RETURNING *",
        [deliveredAt, id]
      );
      const row = result.rows[0];
      res.json({
        id: row.id, fromPeerId: row.from_peer_id, toPeerId: row.to_peer_id, fromOfficeName: row.from_office_name,
        senderName: row.sender_name, beneficiaryName: row.beneficiary_name,
        amount: parseFloat(row.amount), currency: row.currency, receivingCity: row.receiving_city,
        commission: parseFloat(row.commission), commissionCurrency: row.commission_currency,
        otp: row.otp, status: row.status, createdAt: row.created_at, deliveredAt: row.delivered_at,
      });
    } catch (error: any) {
      console.error("Error delivering transfer:", error);
      res.status(500).json({ error: "فشل تأكيد التسليم", details: error.message });
    }
  });

  app.post("/api/network/transfers/:id/cancel", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const check = await pool.query("SELECT status FROM peer_transfers WHERE id = $1", [id]);
      if (check.rows.length === 0) return res.status(404).json({ error: "الحوالة غير موجودة" });
      if (check.rows[0].status === "delivered") return res.status(400).json({ error: "لا يمكن إلغاء حوالة مُسلَّمة" });
      await pool.query("UPDATE peer_transfers SET status = 'cancelled' WHERE id = $1", [id]);
      res.json({ success: true });
    } catch (error: any) {
      console.error("Error cancelling transfer:", error);
      res.status(500).json({ error: "فشل الإلغاء" });
    }
  });

  app.post("/api/network/transfers/:id/approve", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const check = await pool.query("SELECT status FROM peer_transfers WHERE id = $1", [id]);
      if (check.rows.length === 0) return res.status(404).json({ error: "الحوالة غير موجودة" });
      if (check.rows[0].status !== "awaiting_approval") return res.status(400).json({ error: "الحوالة ليست بانتظار الموافقة" });
      const result = await pool.query(
        "UPDATE peer_transfers SET status = 'pending' WHERE id = $1 RETURNING *", [id]
      );
      const row = result.rows[0];
      res.json({
        id: row.id, fromPeerId: row.from_peer_id, toPeerId: row.to_peer_id, fromOfficeName: row.from_office_name,
        senderName: row.sender_name, beneficiaryName: row.beneficiary_name, beneficiaryPhone: row.beneficiary_phone,
        amount: parseFloat(row.amount), currency: row.currency, receivingCity: row.receiving_city, notes: row.notes,
        commission: parseFloat(row.commission), commissionCurrency: row.commission_currency,
        status: row.status, createdAt: row.created_at,
      });
    } catch (error: any) {
      res.status(500).json({ error: "فشل الموافقة", details: error.message });
    }
  });

  app.post("/api/network/transfers/:id/reject", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const check = await pool.query("SELECT status FROM peer_transfers WHERE id = $1", [id]);
      if (check.rows.length === 0) return res.status(404).json({ error: "الحوالة غير موجودة" });
      if (check.rows[0].status === "delivered") return res.status(400).json({ error: "لا يمكن رفض حوالة مُسلَّمة" });
      await pool.query("UPDATE peer_transfers SET status = 'rejected' WHERE id = $1", [id]);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: "فشل الرفض", details: error.message });
    }
  });

  // جلب تفاصيل حوالة شبكة بالـ ID (يشمل OTP ورقم الحوالة)
  app.get("/api/network/transfers/:id", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const result = await pool.query("SELECT * FROM peer_transfers WHERE id = $1", [id]);
      if (result.rows.length === 0) return res.status(404).json({ error: "الحوالة غير موجودة" });
      const row = result.rows[0];
      res.json({
        id: row.id,
        transferNumber: row.transfer_number,
        otp: row.otp,
        fromPeerId: row.from_peer_id,
        toPeerId: row.to_peer_id,
        senderName: row.sender_name,
        beneficiaryName: row.beneficiary_name,
        amount: row.amount,
        currency: row.currency,
        status: row.status,
        createdAt: row.created_at,
      });
    } catch (error: any) {
      res.status(500).json({ error: "فشل جلب بيانات الحوالة", details: error.message });
    }
  });

  // ─── طلبات الربط بين المكاتب ──────────────────────────────────────────────

  function generatePairRequestId(): string {
    return "REQ-" + Math.floor(100000000 + Math.random() * 900000000).toString();
  }

  app.get("/api/network/pair-requests/sent", async (req: Request, res: Response) => {
    try {
      const { fromPeerId } = req.query;
      if (!fromPeerId) return res.status(400).json({ error: "fromPeerId مطلوب" });
      const result = await pool.query(
        "SELECT * FROM agent_pair_requests WHERE from_peer_id = $1 ORDER BY created_at DESC LIMIT 50",
        [fromPeerId]
      );
      res.json(result.rows.map((row: any) => ({
        id: row.id, fromPeerId: row.from_peer_id, fromOfficeName: row.from_office_name,
        toPeerId: row.to_peer_id, status: row.status, createdAt: row.created_at,
      })));
    } catch (error: any) {
      res.status(500).json({ error: "فشل جلب الطلبات المرسلة" });
    }
  });

  app.post("/api/network/pair-requests", async (req: Request, res: Response) => {
    try {
      const { fromPeerId, fromOfficeName, toPeerId } = req.body;
      if (!fromPeerId || !toPeerId) return res.status(400).json({ error: "بيانات ناقصة: fromPeerId و toPeerId مطلوبان" });
      if (fromPeerId === toPeerId) return res.status(400).json({ error: "لا يمكن إرسال طلب ربط لنفسك" });

      // التحقق من وجود المعرف في سجل الأجهزة
      const registry = await pool.query("SELECT peer_id FROM peer_registry WHERE peer_id = $1", [toPeerId]);
      if (registry.rows.length === 0) {
        return res.status(404).json({ error: "لا يوجد مكتب بهذا المعرف — تأكد من صحة الكود", code: "PEER_NOT_FOUND" });
      }

      const existing = await pool.query(
        "SELECT id FROM agent_pair_requests WHERE from_peer_id = $1 AND to_peer_id = $2 AND status = 'pending'",
        [fromPeerId, toPeerId]
      );
      if (existing.rows.length > 0) return res.status(409).json({ error: "يوجد طلب ربط معلق مسبقاً لهذا المكتب" });

      const id = generatePairRequestId();
      const result = await pool.query(
        "INSERT INTO agent_pair_requests (id, from_peer_id, from_office_name, to_peer_id) VALUES ($1,$2,$3,$4) RETURNING *",
        [id, fromPeerId, fromOfficeName || "", toPeerId]
      );
      const row = result.rows[0];
      res.json({ id: row.id, fromPeerId: row.from_peer_id, fromOfficeName: row.from_office_name, toPeerId: row.to_peer_id, status: row.status, createdAt: row.created_at });
    } catch (error: any) {
      console.error("Error sending pair request:", error);
      res.status(500).json({ error: "فشل إرسال طلب الربط", details: error.message });
    }
  });

  app.get("/api/network/pair-requests", async (req: Request, res: Response) => {
    try {
      const { toPeerId } = req.query;
      if (!toPeerId) return res.status(400).json({ error: "toPeerId مطلوب" });
      const result = await pool.query(
        "SELECT * FROM agent_pair_requests WHERE to_peer_id = $1 AND status = 'pending' ORDER BY created_at DESC",
        [toPeerId]
      );
      res.json(result.rows.map((row: any) => ({
        id: row.id, fromPeerId: row.from_peer_id, fromOfficeName: row.from_office_name,
        toPeerId: row.to_peer_id, status: row.status, createdAt: row.created_at,
      })));
    } catch (error: any) {
      console.error("Error fetching pair requests:", error);
      res.status(500).json({ error: "فشل جلب طلبات الربط" });
    }
  });

  app.put("/api/network/pair-requests/:id", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { status } = req.body;
      if (!["accepted", "rejected"].includes(status)) return res.status(400).json({ error: "حالة غير صالحة" });
      const result = await pool.query(
        "UPDATE agent_pair_requests SET status = $1 WHERE id = $2 AND status = 'pending' RETURNING *",
        [status, id]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: "الطلب غير موجود أو تمت معالجته مسبقاً" });
      const row = result.rows[0];
      res.json({ id: row.id, fromPeerId: row.from_peer_id, fromOfficeName: row.from_office_name, toPeerId: row.to_peer_id, status: row.status, createdAt: row.created_at });
    } catch (error: any) {
      console.error("Error responding to pair request:", error);
      res.status(500).json({ error: "فشل تحديث طلب الربط", details: error.message });
    }
  });

  // ─── إلغاء شراكة (من أي طرف) ──────────────────────────────────────────────
  app.post("/api/network/pair-requests/cancel-partnership", async (req: Request, res: Response) => {
    try {
      const { myPeerId, agentPeerId } = req.body;
      if (!myPeerId || !agentPeerId) return res.status(400).json({ error: "myPeerId و agentPeerId مطلوبان" });
      // يلغي الشراكة بغض النظر عن الاتجاه
      const result = await pool.query(
        `UPDATE agent_pair_requests SET status = 'partnership_cancelled'
         WHERE status IN ('accepted','pending')
           AND ((from_peer_id = $1 AND to_peer_id = $2) OR (from_peer_id = $2 AND to_peer_id = $1))
         RETURNING *`,
        [myPeerId, agentPeerId]
      );
      res.json({ cancelled: result.rowCount ?? 0 });
    } catch (error: any) {
      res.status(500).json({ error: "فشل إلغاء الشراكة", details: error.message });
    }
  });

  // ─── جلب الشراكات الملغاة من الطرف الآخر ──────────────────────────────────
  app.get("/api/network/pair-requests/cancelled", async (req: Request, res: Response) => {
    try {
      const { peerId } = req.query;
      if (!peerId) return res.status(400).json({ error: "peerId مطلوب" });
      const result = await pool.query(
        `SELECT * FROM agent_pair_requests
         WHERE status = 'partnership_cancelled'
           AND (from_peer_id = $1 OR to_peer_id = $1)
         ORDER BY created_at DESC`,
        [peerId]
      );
      res.json(result.rows.map((row: any) => ({
        id: row.id, fromPeerId: row.from_peer_id, fromOfficeName: row.from_office_name,
        toPeerId: row.to_peer_id, status: row.status, createdAt: row.created_at,
      })));
    } catch (error: any) {
      res.status(500).json({ error: "فشل جلب الشراكات الملغاة" });
    }
  });

  // ─── نسخ احتياطي بالبريد الإلكتروني ───────────────────────────────────────
  app.post("/api/backup/email", async (req: Request, res: Response) => {
    const { email, password, backupData, fileName } = req.body;
    if (!email || !password || !backupData) {
      return res.status(400).json({ error: "بيانات غير مكتملة" });
    }
    try {
      const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: { user: email, pass: password },
      });
      await transporter.sendMail({
        from: email,
        to: email,
        subject: `نسخة احتياطية - محاسب بروماكس - ${new Date().toLocaleDateString("ar-IQ")}`,
        text: "مرفق ملف النسخة الاحتياطية لتطبيق محاسب بروماكس. احتفظ بهذا الملف في مكان آمن.",
        attachments: [{ filename: fileName || "backup.json", content: backupData, contentType: "application/json" }],
      });
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: "فشل الإرسال", details: err.message });
    }
  });

  const httpServer = createServer(app);

  return httpServer;
}
