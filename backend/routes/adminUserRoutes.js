const crypto = require("crypto");
const express = require("express");
const db = require("../config/db");
const { createWalletTransaction } = require("../utils/poolUtils");
const { ensureWalletsForUser } = require("../utils/userWallets");

const router = express.Router();

function parsePositiveAmount(value, decimalPlaces) {
  const text = String(value ?? "").trim();
  if (!/^\d+(\.\d+)?$/.test(text)) {
    throw new Error("Enter a valid positive amount");
  }

  const fractionalDigits = text.split(".")[1]?.length || 0;
  const amount = Number(text);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000_000) {
    throw new Error("Amount must be greater than zero and within the allowed limit");
  }
  if (fractionalDigits > Number(decimalPlaces)) {
    throw new Error(`This currency supports up to ${decimalPlaces} decimal places`);
  }
  return amount;
}

router.get("/", async (req, res) => {
  try {
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const offset = (page - 1) * limit;
    const searchPattern = `%${search}%`;
    const [countRows] = await db.execute(
      `SELECT COUNT(*) AS total FROM users
       WHERE (? = '' OR name LIKE ? OR email LIKE ?)`,
      [search, searchPattern, searchPattern]
    );
    const [users] = await db.execute(
      `SELECT id, name, email, role, email_verified, created_at
       FROM users
       WHERE (? = '' OR name LIKE ? OR email LIKE ?)
       ORDER BY created_at DESC, id DESC
       LIMIT ? OFFSET ?`,
      [search, searchPattern, searchPattern, limit, offset]
    );

    const userIds = users.map((user) => Number(user.id));
    let wallets = [];
    if (userIds.length) {
      const placeholders = userIds.map(() => "?").join(",");
      [wallets] = await db.execute(
        `SELECT w.user_id, w.id AS wallet_id, w.currency_id, c.code AS currency_code,
                c.name AS currency_name, c.decimal_places, w.balance, w.status
         FROM user_wallets w
         JOIN currencies c ON c.id = w.currency_id
         WHERE w.user_id IN (${placeholders})
         ORDER BY c.id`,
        userIds
      );
    }

    const walletMap = new Map();
    for (const wallet of wallets) {
      const userId = Number(wallet.user_id);
      if (!walletMap.has(userId)) walletMap.set(userId, []);
      walletMap.get(userId).push(wallet);
    }

    res.json({
      users: users.map((user) => ({ ...user, wallets: walletMap.get(Number(user.id)) || [] })),
      pagination: { page, limit, total: Number(countRows[0]?.total || 0) },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Could not load users" });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ message: "Invalid user id" });
    }

    const [users] = await db.execute(
      `SELECT id, name, email, role, email_verified, created_at
       FROM users WHERE id = ?`,
      [userId]
    );
    if (!users.length) return res.status(404).json({ message: "User not found" });

    const [wallets] = await db.execute(
      `SELECT w.id AS wallet_id, c.id AS currency_id, c.code AS currency_code,
              c.name AS currency_name, c.decimal_places, COALESCE(w.balance, 0) AS balance,
              COALESCE(w.status, 'missing') AS status
       FROM currencies c
       LEFT JOIN user_wallets w ON w.currency_id = c.id AND w.user_id = ?
       WHERE c.status = 'active'
       ORDER BY c.id`,
      [userId]
    );
    const [transactions] = await db.execute(
      `SELECT tx.id, tx.wallet_id, c.code AS currency_code, c.decimal_places,
              tx.type, tx.amount, tx.balance_after, tx.reference, tx.description,
              tx.status, tx.created_at
       FROM wallet_transactions tx
       JOIN user_wallets w ON w.id = tx.wallet_id
       JOIN currencies c ON c.id = w.currency_id
       WHERE w.user_id = ?
       ORDER BY tx.created_at DESC, tx.id DESC
       LIMIT 25`,
      [userId]
    );

    res.json({ user: { ...users[0], wallets, transactions } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Could not load user details" });
  }
});

router.post("/:id/balance-adjustments", async (req, res) => {
  try {
    const userId = Number(req.params.id);
    const currencyId = Number(req.body.currency_id);
    const direction = req.body.direction;
    const note = typeof req.body.note === "string" ? req.body.note.trim() : "";

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ message: "Invalid user id" });
    }
    if (!Number.isInteger(currencyId) || currencyId <= 0) {
      return res.status(400).json({ message: "Select a currency" });
    }
    if (!new Set(["credit", "debit"]).has(direction)) {
      return res.status(400).json({ message: "Direction must be credit or debit" });
    }
    if (note.length < 3 || note.length > 180) {
      return res.status(400).json({ message: "Add a note between 3 and 180 characters" });
    }

    const [users] = await db.execute(
      "SELECT id, role FROM users WHERE id = ?",
      [userId]
    );
    if (!users.length) return res.status(404).json({ message: "User not found" });
    if (users[0].role !== "user") {
      return res.status(400).json({ message: "Only user accounts can receive balance adjustments" });
    }

    const [currencies] = await db.execute(
      "SELECT id, code, decimal_places FROM currencies WHERE id = ? AND status = 'active'",
      [currencyId]
    );
    if (!currencies.length) return res.status(400).json({ message: "Currency is unavailable" });

    const amount = parsePositiveAmount(req.body.amount, currencies[0].decimal_places);
    await ensureWalletsForUser(userId);

    const [wallets] = await db.execute(
      `SELECT id, balance, status FROM user_wallets
       WHERE user_id = ? AND currency_id = ?`,
      [userId, currencyId]
    );
    if (!wallets.length || wallets[0].status !== "active") {
      return res.status(400).json({ message: "The user's wallet is not active" });
    }

    const wallet = wallets[0];
    const signedAmount = direction === "credit" ? amount : -amount;
    const [updated] = await db.execute(
      `UPDATE user_wallets
       SET balance = balance + ?
       WHERE id = ? AND status = 'active' AND balance + ? >= 0`,
      [signedAmount, wallet.id, signedAmount]
    );
    if (updated.affectedRows === 0) {
      return res.status(400).json({ message: "Insufficient wallet balance for this debit" });
    }

    const [balanceRows] = await db.execute(
      "SELECT balance FROM user_wallets WHERE id = ?",
      [wallet.id]
    );
    const balanceAfter = Number(balanceRows[0].balance);
    const reference = `admin-balance-${userId}-${crypto.randomUUID()}`;
    await createWalletTransaction(db, {
      walletId: wallet.id,
      type: direction,
      amount,
      balanceAfter,
      reference,
      description: `Admin adjustment by ${req.user.email || req.user.id}: ${note}`,
    });

    res.status(201).json({
      message: `Wallet ${direction} recorded`,
      wallet: { wallet_id: wallet.id, currency_id: currencyId, currency_code: currencies[0].code, balance: balanceAfter },
    });
  } catch (err) {
    console.error(err);
    res.status(400).json({ message: err.message || "Could not adjust user balance" });
  }
});

module.exports = router;
