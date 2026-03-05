import type { Express } from "express";
import { createServer, type Server } from "node:http";
import pg from "pg";
import * as XLSX from "xlsx";
import * as path from "path";
import * as fs from "fs";
import multer from "multer";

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
      const { whatsapp, phone } = req.body;
      await pool.query(
        "INSERT INTO admin_settings (key, value) VALUES ('whatsapp', $1) ON CONFLICT (key) DO UPDATE SET value = $1",
        [whatsapp || '']
      );
      await pool.query(
        "INSERT INTO admin_settings (key, value) VALUES ('phone', $1) ON CONFLICT (key) DO UPDATE SET value = $1",
        [phone || '']
      );
      res.json({ success: true, whatsapp, phone });
    } catch (error) {
      console.error("Error updating settings:", error);
      res.status(500).json({ error: "Failed to update settings" });
    }
  });

  // Get contact info (public - for app to show)
  app.get("/api/contact-info", async (req, res) => {
    try {
      const result = await pool.query("SELECT key, value FROM admin_settings WHERE key IN ('whatsapp', 'phone')");
      const info: Record<string, string> = {};
      result.rows.forEach((row: any) => { info[row.key] = row.value; });
      res.json(info);
    } catch (error) {
      res.json({ whatsapp: '', phone: '' });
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
        return res.json({ success: true, message: "Already activated", activated_at: codeRecord.activated_at });
      }

      const updateResult = await pool.query(
        "UPDATE activation_codes SET is_used = TRUE, device_id = $1, activated_at = CURRENT_TIMESTAMP WHERE code = $2 RETURNING activated_at",
        [device_id, cleanCode]
      );

      res.json({ success: true, message: "Activated successfully", activated_at: updateResult.rows[0].activated_at });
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
        "SELECT code, activated_at FROM activation_codes WHERE device_id = $1 AND is_used = TRUE",
        [device_id]
      );

      if (result.rows.length > 0) {
        return res.json({ activated: true, code: result.rows[0].code, activated_at: result.rows[0].activated_at });
      }

      res.json({ activated: false });
    } catch (error) {
      console.error("Error checking activation:", error);
      res.json({ activated: false });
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

  app.get("/api/auth/google/callback", (_req, res) => {
    res.setHeader("Content-Type", "text/html");
    res.send(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Mohaseb - Google Auth</title>
  <style>
    body { font-family: -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #1a1a2e; color: #fff; text-align: center; direction: rtl; }
    .container { padding: 40px; }
    .spinner { width: 40px; height: 40px; border: 4px solid rgba(255,255,255,0.2); border-top-color: #4DAF88; border-radius: 50%; animation: spin 0.8s linear infinite; margin: 0 auto 20px; }
    @keyframes spin { to { transform: rotate(360deg); } }
    h2 { color: #4DAF88; margin-bottom: 10px; }
    p { color: #aaa; }
  </style>
</head>
<body>
  <div class="container">
    <div class="spinner"></div>
    <h2>جاري الربط...</h2>
    <p>يرجى الانتظار</p>
  </div>
  <script>
    (function() {
      var hash = window.location.hash.substring(1);
      var params = {};
      hash.split("&").forEach(function(pair) {
        var parts = pair.split("=");
        if (parts[0] && parts[1]) params[parts[0]] = decodeURIComponent(parts[1]);
      });
      if (params.access_token) {
        var appUrl = "mohaseb://auth/google?access_token=" + encodeURIComponent(params.access_token);
        if (params.expires_in) appUrl += "&expires_in=" + params.expires_in;
        window.location.href = appUrl;
        setTimeout(function() {
          document.querySelector("h2").textContent = "تم الربط بنجاح!";
          document.querySelector("p").textContent = "يمكنك العودة للتطبيق الآن";
          document.querySelector(".spinner").style.display = "none";
        }, 2000);
      } else if (params.error) {
        document.querySelector("h2").textContent = "فشل الربط";
        document.querySelector("p").textContent = params.error_description || params.error;
        document.querySelector(".spinner").style.display = "none";
      } else {
        var qs = window.location.search.substring(1);
        qs.split("&").forEach(function(pair) {
          var parts = pair.split("=");
          if (parts[0] && parts[1]) params[parts[0]] = decodeURIComponent(parts[1]);
        });
        if (params.access_token) {
          var appUrl2 = "mohaseb://auth/google?access_token=" + encodeURIComponent(params.access_token);
          if (params.expires_in) appUrl2 += "&expires_in=" + params.expires_in;
          window.location.href = appUrl2;
        } else {
          document.querySelector("h2").textContent = "خطأ";
          document.querySelector("p").textContent = "لم يتم استلام رمز الدخول";
          document.querySelector(".spinner").style.display = "none";
        }
      }
    })();
  </script>
</body>
</html>`);
  });

  const httpServer = createServer(app);

  return httpServer;
}
