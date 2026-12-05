const db = require("../config/db");
const { ensureCurrencyDecimalPlacesSchema } = require("./currencyUtils");
const { ensurePoolCreationSchema } = require("./poolCreationUtils");

const POOL_STATUSES = new Set([
  "pending",
  "open",
  "locked",
  "awaiting_result",
  "settled",
  "cancelled",
]);

let poolScheduleSchemaReady = false;

function toDecimal(value, fieldName) {
  const num = Number(value);

  if (!Number.isFinite(num)) {
    throw new Error(`${fieldName} must be a valid number`);
  }

  return num;
}

function normalizeOptionalText(value) {
  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return null;
  }

  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

function normalizeRequiredText(value, fieldName) {
  const text = normalizeOptionalText(value);

  if (!text) {
    throw new Error(`${fieldName} is required`);
  }

  return text;
}

function normalizeDateTime(value, fieldName) {
  const date = new Date(value);

  if (!value || Number.isNaN(date.getTime())) {
    throw new Error(`${fieldName} must be a valid datetime`);
  }

  return date;
}

function normalizeOptionalDateTime(value, fieldName) {
  if (value === undefined) {
    return undefined;
  }

  if (value === null || value === "") {
    return null;
  }

  return normalizeDateTime(value, fieldName);
}

function requireStatus(status, allowedStatuses, fieldName = "status") {
  if (!allowedStatuses.has(status)) {
    throw new Error(`${fieldName} is invalid`);
  }

  return status;
}

async function ensurePoolScheduleSchema() {
  if (poolScheduleSchemaReady) {
    return;
  }

  const [columns] = await db.query("SHOW COLUMNS FROM pools");
  const columnMap = new Map(columns.map((column) => [column.Field, column]));
  const alterStatements = [];

  if (!columnMap.has("end_time")) {
    alterStatements.push("ADD COLUMN `end_time` datetime DEFAULT NULL AFTER `lock_time`");
    alterStatements.push("ADD KEY `idx_pools_end_time` (`end_time`)");
  }

  if (columnMap.get("start_time")?.Null === "NO") {
    alterStatements.push("MODIFY `start_time` datetime DEFAULT NULL");
  }

  if (columnMap.get("lock_time")?.Null === "NO") {
    alterStatements.push("MODIFY `lock_time` datetime DEFAULT NULL");
  }

  if (alterStatements.length > 0) {
    await db.query(`ALTER TABLE pools ${alterStatements.join(", ")}`);
  }

  poolScheduleSchemaReady = true;
}

async function fetchPoolOptions(connection, poolId) {
  const [rows] = await connection.execute(
    `SELECT
        po.id,
        po.pool_id,
        po.option_label,
        po.option_key,
        po.sort_order,
        COALESCE(option_summary.total_entries, 0) AS total_entries,
        COALESCE(option_summary.total_staked, 0) AS total_staked,
        po.created_at,
        po.updated_at
     FROM pool_options po
     LEFT JOIN (
       SELECT
         pool_option_id,
         COUNT(*) AS total_entries,
         COALESCE(SUM(stake_amount), 0) AS total_staked
       FROM pool_entries
       GROUP BY pool_option_id
     ) option_summary ON option_summary.pool_option_id = po.id
     WHERE po.pool_id = ?
     ORDER BY po.sort_order ASC, po.id ASC`,
    [poolId]
  );

  return rows;
}

async function advanceEndedPools(connection = db) {
  await ensurePoolScheduleSchema();

  await connection.execute(
    `UPDATE pools
     SET status = 'locked'
     WHERE lock_time IS NOT NULL
       AND lock_time <= NOW()
       AND status = 'open'`
  );

  await connection.execute(
    `UPDATE pools
     SET status = 'awaiting_result'
     WHERE end_time IS NOT NULL
       AND end_time <= NOW()
       AND status IN ('pending', 'open', 'locked')`
  );
}

async function fetchPoolWithOptions(connection, poolId) {
  await ensurePoolScheduleSchema();
  await ensurePoolCreationSchema();
  await ensureCurrencyDecimalPlacesSchema();
  await advanceEndedPools(connection);

  const [pools] = await connection.execute(
    `SELECT
        p.id,
        p.title,
        p.description,
        p.category_id,
        COALESCE(cat.name, 'Unknown category') AS category_name,
        COALESCE(cat.type, 'event') AS category_type,
        COALESCE(cat.is_active, 0) AS category_is_active,
        p.currency_id,
        COALESCE(c.code, 'N/A') AS currency_code,
        COALESCE(c.name, 'Unknown currency') AS currency_name,
        COALESCE(c.decimal_places, 2) AS currency_decimal_places,
        COALESCE(entry_summary.total_entries, 0) AS total_pool_entries,
        COALESCE(entry_summary.total_staked, 0) AS total_pool_amount,
        p.min_stake,
        p.platform_fee_percent,
        p.start_time,
        p.lock_time,
        p.end_time,
        p.status,
        p.review_status,
        p.review_notes,
        p.reviewed_by,
        p.reviewed_at,
        p.approved_at,
        p.rejected_at,
        p.winning_option_id,
        p.created_by,
        p.creation_fee_amount,
        p.creation_fee_wallet_id,
        creator.role AS created_by_role,
        COALESCE(creator.name, creator.email, 'Unknown admin') AS created_by_name,
        COALESCE(reviewer.name, reviewer.email, 'Unreviewed') AS reviewed_by_name,
        p.created_at,
        p.updated_at
      FROM pools p
      LEFT JOIN categories cat ON cat.id = p.category_id
      LEFT JOIN currencies c ON c.id = p.currency_id
      LEFT JOIN (
        SELECT
          pool_id,
          COUNT(*) AS total_entries,
          COALESCE(SUM(stake_amount), 0) AS total_staked
        FROM pool_entries
        GROUP BY pool_id
      ) entry_summary ON entry_summary.pool_id = p.id
      LEFT JOIN users creator ON creator.id = p.created_by
      LEFT JOIN users reviewer ON reviewer.id = p.reviewed_by
      WHERE p.id = ?`,
    [poolId]
  );

  if (pools.length === 0) {
    return null;
  }

  const pool = pools[0];
  pool.options = await fetchPoolOptions(connection, poolId);

  return pool;
}

async function fetchPoolTotals(connection, poolId) {
  const [summaryRows] = await connection.execute(
    `SELECT
        COUNT(*) AS total_entries,
        COALESCE(SUM(stake_amount), 0) AS total_staked,
        COALESCE(SUM(CASE WHEN status = 'active' THEN stake_amount ELSE 0 END), 0) AS active_stake,
        COALESCE(SUM(CASE WHEN status = 'won' THEN payout_amount ELSE 0 END), 0) AS settled_payout,
        COALESCE(SUM(CASE WHEN status = 'refunded' THEN payout_amount ELSE 0 END), 0) AS refunded_amount
      FROM pool_entries
      WHERE pool_id = ?`,
    [poolId]
  );

  const [optionRows] = await connection.execute(
    `SELECT
        po.id AS pool_option_id,
        po.option_label,
        po.option_key,
        po.sort_order,
        COUNT(pe.id) AS total_entries,
        COALESCE(SUM(pe.stake_amount), 0) AS total_staked,
        COALESCE(SUM(CASE WHEN pe.status = 'active' THEN pe.stake_amount ELSE 0 END), 0) AS active_stake
      FROM pool_options po
      LEFT JOIN pool_entries pe ON pe.pool_option_id = po.id
      WHERE po.pool_id = ?
      GROUP BY po.id, po.option_label, po.option_key, po.sort_order
      ORDER BY po.sort_order ASC, po.id ASC`,
    [poolId]
  );

  return {
    summary: summaryRows[0],
    options: optionRows,
  };
}

async function ensurePoolIsEditable(connection, poolId) {
  const pool = await fetchPoolWithOptions(connection, poolId);

  if (!pool) {
    return null;
  }

  if (pool.status === "settled" || pool.status === "cancelled") {
    throw new Error("Pool can no longer be modified");
  }

  return pool;
}

async function createWalletTransaction(connection, {
  walletId,
  type,
  amount,
  balanceAfter,
  reference,
  description,
}) {
  await connection.execute(
    `INSERT INTO wallet_transactions
      (wallet_id, type, amount, balance_after, reference, status, description)
     VALUES (?, ?, ?, ?, ?, 'completed', ?)`,
    [walletId, type, amount, balanceAfter, reference, description]
  );
}

function buildPoolUpdateFields(payload, existingPool) {
  const fields = [];
  const values = [];

  if (payload.title !== undefined) {
    fields.push("title = ?");
    values.push(normalizeRequiredText(payload.title, "title"));
  }

  if (payload.description !== undefined) {
    fields.push("description = ?");
    values.push(normalizeOptionalText(payload.description));
  }

  if (payload.category_id !== undefined) {
    const categoryId = Number(payload.category_id);

    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      throw new Error("category_id must be a positive integer");
    }

    fields.push("category_id = ?");
    values.push(categoryId);
  }

  if (payload.currency_id !== undefined) {
    const currencyId = Number(payload.currency_id);

    if (!Number.isInteger(currencyId) || currencyId <= 0) {
      throw new Error("currency_id must be a positive integer");
    }

    fields.push("currency_id = ?");
    values.push(currencyId);
  }

  if (payload.min_stake !== undefined) {
    const minStake = toDecimal(payload.min_stake, "min_stake");

    if (minStake < 0) {
      throw new Error("min_stake cannot be negative");
    }

    fields.push("min_stake = ?");
    values.push(minStake);
  }

  if (payload.platform_fee_percent !== undefined) {
    const feePercent = toDecimal(payload.platform_fee_percent, "platform_fee_percent");

    if (feePercent < 0 || feePercent > 100) {
      throw new Error("platform_fee_percent must be between 0 and 100");
    }

    fields.push("platform_fee_percent = ?");
    values.push(feePercent);
  }

  let startTime;
  let lockTime;
  let endTime;

  if (payload.start_time !== undefined) {
    startTime = normalizeOptionalDateTime(payload.start_time, "start_time");
    fields.push("start_time = ?");
    values.push(startTime);
  }

  if (payload.lock_time !== undefined) {
    lockTime = normalizeOptionalDateTime(payload.lock_time, "lock_time");
    fields.push("lock_time = ?");
    values.push(lockTime);
  }

  if (payload.end_time !== undefined) {
    endTime = normalizeOptionalDateTime(payload.end_time, "end_time");
    fields.push("end_time = ?");
    values.push(endTime);
  }

  const effectiveStartTime =
    startTime !== undefined
      ? startTime
      : existingPool.start_time
        ? new Date(existingPool.start_time)
        : null;
  const effectiveLockTime =
    lockTime !== undefined
      ? lockTime
      : existingPool.lock_time
        ? new Date(existingPool.lock_time)
        : null;
  const effectiveEndTime =
    endTime !== undefined
      ? endTime
      : existingPool.end_time
        ? new Date(existingPool.end_time)
        : null;

  if (effectiveLockTime && !effectiveStartTime) {
    throw new Error("start_time is required when lock_time is set");
  }

  if (effectiveEndTime && !effectiveLockTime) {
    throw new Error("lock_time must be set before end_time");
  }

  if (effectiveEndTime && effectiveLockTime && effectiveEndTime <= effectiveLockTime) {
    throw new Error("end_time must be after lock_time");
  }

  if (effectiveEndTime && effectiveStartTime && effectiveEndTime <= effectiveStartTime) {
    throw new Error("end_time must be after start_time");
  }

  if (payload.status !== undefined) {
    fields.push("status = ?");
    values.push(requireStatus(payload.status, POOL_STATUSES));
  }

  return { fields, values };
}

async function fetchPoolsWithOptions(filters = {}) {
  await ensurePoolScheduleSchema();
  await ensurePoolCreationSchema();
  await ensureCurrencyDecimalPlacesSchema();
  await advanceEndedPools();

  const { status, categoryId, type, currencyId, reviewStatus, createdByRole, createdByUserId } = filters;
  const where = [];
  const params = [];

  if (status) {
    if (!POOL_STATUSES.has(status)) {
      throw new Error("Invalid status filter");
    }

    where.push("p.status = ?");
    params.push(status);
  }

  if (categoryId !== undefined) {
    if (!Number.isInteger(Number(categoryId)) || Number(categoryId) <= 0) {
      throw new Error("Invalid category_id filter");
    }

    where.push("p.category_id = ?");
    params.push(Number(categoryId));
  }

  if (type) {
    if (!["sport", "event"].includes(type)) {
      throw new Error("Invalid category type filter");
    }

    where.push("cat.type = ?");
    params.push(type);
  }

  if (currencyId !== undefined) {
    if (!Number.isInteger(Number(currencyId)) || Number(currencyId) <= 0) {
      throw new Error("Invalid currency_id filter");
    }

    where.push("p.currency_id = ?");
    params.push(Number(currencyId));
  }

  if (reviewStatus) {
    if (!["approved", "under_review", "rejected"].includes(reviewStatus)) {
      throw new Error("Invalid review_status filter");
    }

    where.push("p.review_status = ?");
    params.push(reviewStatus);
  }

  if (createdByRole) {
    if (!["user", "admin", "super_admin"].includes(createdByRole)) {
      throw new Error("Invalid creator role filter");
    }

    where.push("creator.role = ?");
    params.push(createdByRole);
  }

  if (createdByUserId !== undefined) {
    if (!Number.isInteger(Number(createdByUserId)) || Number(createdByUserId) <= 0) {
      throw new Error("Invalid created_by_user_id filter");
    }

    where.push("p.created_by = ?");
    params.push(Number(createdByUserId));
  }

  const sql = `
    SELECT
      p.id,
      p.title,
      p.description,
      p.category_id,
      COALESCE(cat.name, 'Unknown category') AS category_name,
      COALESCE(cat.type, 'event') AS category_type,
      COALESCE(cat.is_active, 0) AS category_is_active,
      p.currency_id,
      COALESCE(c.code, 'N/A') AS currency_code,
      COALESCE(c.name, 'Unknown currency') AS currency_name,
      COALESCE(c.decimal_places, 2) AS currency_decimal_places,
      COALESCE(entry_summary.total_entries, 0) AS total_pool_entries,
      COALESCE(entry_summary.total_staked, 0) AS total_pool_amount,
      p.min_stake,
      p.platform_fee_percent,
      p.start_time,
      p.lock_time,
      p.end_time,
      p.status,
      p.review_status,
      p.review_notes,
      p.reviewed_by,
      p.reviewed_at,
      p.approved_at,
      p.rejected_at,
      p.winning_option_id,
      p.created_by,
      p.creation_fee_amount,
      p.creation_fee_wallet_id,
      creator.role AS created_by_role,
      COALESCE(creator.name, creator.email, 'Unknown admin') AS created_by_name,
      COALESCE(reviewer.name, reviewer.email, 'Unreviewed') AS reviewed_by_name,
      p.created_at,
      p.updated_at
    FROM pools p
    LEFT JOIN categories cat ON cat.id = p.category_id
    LEFT JOIN currencies c ON c.id = p.currency_id
    LEFT JOIN (
      SELECT
        pool_id,
        COUNT(*) AS total_entries,
        COALESCE(SUM(stake_amount), 0) AS total_staked
      FROM pool_entries
      GROUP BY pool_id
    ) entry_summary ON entry_summary.pool_id = p.id
    LEFT JOIN users creator ON creator.id = p.created_by
    LEFT JOIN users reviewer ON reviewer.id = p.reviewed_by
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY p.created_at DESC, p.id DESC`;

  const [pools] = await db.execute(sql, params);

  if (pools.length === 0) {
    return [];
  }

  const poolIds = pools.map((pool) => pool.id);
  const [options] = await db.query(
    `SELECT
        po.id,
        po.pool_id,
        po.option_label,
        po.option_key,
        po.sort_order,
        COALESCE(option_summary.total_entries, 0) AS total_entries,
        COALESCE(option_summary.total_staked, 0) AS total_staked,
        po.created_at,
        po.updated_at
     FROM pool_options po
     LEFT JOIN (
       SELECT
         pool_option_id,
         COUNT(*) AS total_entries,
         COALESCE(SUM(stake_amount), 0) AS total_staked
       FROM pool_entries
       GROUP BY pool_option_id
     ) option_summary ON option_summary.pool_option_id = po.id
     WHERE po.pool_id IN (?)
     ORDER BY po.pool_id ASC, po.sort_order ASC, po.id ASC`,
    [poolIds]
  );

  const optionMap = new Map();

  for (const option of options) {
    if (!optionMap.has(option.pool_id)) {
      optionMap.set(option.pool_id, []);
    }

    optionMap.get(option.pool_id).push(option);
  }

  return pools.map((pool) => ({
    ...pool,
    options: optionMap.get(pool.id) || [],
  }));
}

module.exports = {
  POOL_STATUSES,
  buildPoolUpdateFields,
  advanceEndedPools,
  createWalletTransaction,
  ensurePoolIsEditable,
  fetchPoolOptions,
  fetchPoolTotals,
  fetchPoolWithOptions,
  fetchPoolsWithOptions,
  ensurePoolScheduleSchema,
  normalizeDateTime,
  normalizeOptionalDateTime,
  normalizeOptionalText,
  normalizeRequiredText,
  requireStatus,
  toDecimal,
};
