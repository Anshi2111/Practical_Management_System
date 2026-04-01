require("../env-loader");

const path = require("path");
const mysql = require("mysql2/promise");
const sqlite3 = require("sqlite3").verbose();

const SQLITE_DB_FILE = path.join(__dirname, "..", "data", "experiment-system.sqlite");

const dbConfig = {
  host: process.env.MYSQL_HOST || "127.0.0.1",
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || "root",
  password: process.env.MYSQL_PASSWORD || "",
  database: process.env.MYSQL_DATABASE || "experiment_submission_system"
};

const TABLES = ["users", "subjects", "experiments", "submissions", "notifications"];

function sqliteAll(db, sql, params) {
  return new Promise((resolve, reject) => {
    db.all(sql, params || [], (error, rows) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(rows);
    });
  });
}

function formatDateTime(value) {
  if (!value) {
    return null;
  }

  const stringValue = String(value).trim();
  if (!stringValue) {
    return null;
  }

  return stringValue.replace("T", " ").slice(0, 19);
}

function normalizeRow(tableName, row) {
  if (tableName === "submissions") {
    return {
      ...row,
      submitted_at: formatDateTime(row.submitted_at),
      locked: Number(Boolean(row.locked)),
      reupload_allowed: Number(Boolean(row.reupload_allowed))
    };
  }

  if (tableName === "experiments") {
    return {
      ...row,
      deadline: formatDateTime(row.deadline)
    };
  }

  if (tableName === "notifications") {
    return {
      ...row,
      created_at: formatDateTime(row.created_at),
      is_read: Number(Boolean(row.is_read))
    };
  }

  return row;
}

async function migrateTable(mysqlConnection, sqliteDb, tableName) {
  const rows = await sqliteAll(sqliteDb, `SELECT * FROM ${tableName}`, []);
  if (!rows.length) {
    console.log(`Skipping ${tableName}: no rows found in SQLite.`);
    return;
  }

  const normalizedRows = rows.map((row) => normalizeRow(tableName, row));
  const columns = Object.keys(normalizedRows[0]);
  const placeholders = columns.map(() => "?").join(", ");
  const updateClause = columns
    .filter((column) => column !== "id")
    .map((column) => `${column} = VALUES(${column})`)
    .join(", ");

  const sql = `
    INSERT INTO ${tableName} (${columns.join(", ")})
    VALUES (${placeholders})
    ON DUPLICATE KEY UPDATE ${updateClause}
  `;

  await mysqlConnection.beginTransaction();
  try {
    for (const row of normalizedRows) {
      const values = columns.map((column) => row[column]);
      await mysqlConnection.execute(sql, values);
    }
    await mysqlConnection.commit();
    console.log(`Migrated ${normalizedRows.length} row(s) into ${tableName}.`);
  } catch (error) {
    await mysqlConnection.rollback();
    throw error;
  }
}

async function ensureDatabaseExists() {
  const bootstrapConnection = await mysql.createConnection({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password,
    multipleStatements: true
  });

  try {
    await bootstrapConnection.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbConfig.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } finally {
    await bootstrapConnection.end();
  }
}

async function main() {
  const sqliteDb = new sqlite3.Database(SQLITE_DB_FILE);
  let mysqlConnection;

  try {
    await ensureDatabaseExists();
    mysqlConnection = await mysql.createConnection({
      host: dbConfig.host,
      port: dbConfig.port,
      user: dbConfig.user,
      password: dbConfig.password,
      database: dbConfig.database,
      multipleStatements: true
    });

    await mysqlConnection.query("SET FOREIGN_KEY_CHECKS = 0");
    await mysqlConnection.query(
      [
        "CREATE TABLE IF NOT EXISTS users (",
        "  id INT AUTO_INCREMENT PRIMARY KEY,",
        "  username VARCHAR(120) NOT NULL UNIQUE,",
        "  password VARCHAR(255) NOT NULL,",
        "  role VARCHAR(40) NOT NULL,",
        "  display_name VARCHAR(255) NOT NULL,",
        "  assigned_subjects TEXT NULL",
        ");",
        "",
        "CREATE TABLE IF NOT EXISTS submissions (",
        "  id VARCHAR(120) PRIMARY KEY,",
        "  student_name VARCHAR(255) NOT NULL,",
        "  roll_no VARCHAR(120) NOT NULL,",
        "  subject VARCHAR(255) NOT NULL,",
        "  experiment_no VARCHAR(60) NOT NULL,",
        "  file_name VARCHAR(255) NOT NULL,",
        "  stored_file_name VARCHAR(255) NULL,",
        "  submitted_at DATETIME NOT NULL,",
        "  status VARCHAR(60) NOT NULL,",
        "  mark_c1 INT NULL,",
        "  mark_c2 INT NULL,",
        "  mark_c3 INT NULL,",
        "  mark_total INT NULL,",
        "  remarks TEXT NULL,",
        "  locked TINYINT(1) NOT NULL DEFAULT 0,",
        "  reupload_allowed TINYINT(1) NOT NULL DEFAULT 0",
        ");",
        "",
        "CREATE TABLE IF NOT EXISTS subjects (",
        "  id INT AUTO_INCREMENT PRIMARY KEY,",
        "  name VARCHAR(255) NOT NULL UNIQUE",
        ");",
        "",
        "CREATE TABLE IF NOT EXISTS notifications (",
        "  id INT AUTO_INCREMENT PRIMARY KEY,",
        "  user_id INT NOT NULL,",
        "  submission_id VARCHAR(120) NOT NULL,",
        "  title VARCHAR(255) NOT NULL,",
        "  message TEXT NOT NULL,",
        "  type VARCHAR(80) NOT NULL,",
        "  is_read TINYINT(1) NOT NULL DEFAULT 0,",
        "  created_at DATETIME NOT NULL",
        ");",
        "",
        "CREATE TABLE IF NOT EXISTS experiments (",
        "  id VARCHAR(120) PRIMARY KEY,",
        "  subject VARCHAR(255) NOT NULL,",
        "  experiment_no VARCHAR(60) NOT NULL,",
        "  title VARCHAR(255) NOT NULL,",
        "  deadline DATETIME NOT NULL,",
        "  instructions TEXT NULL",
        ");"
      ].join("\n")
    );

    for (const tableName of TABLES) {
      await migrateTable(mysqlConnection, sqliteDb, tableName);
    }

    await mysqlConnection.query("SET FOREIGN_KEY_CHECKS = 1");
    console.log("SQLite to MySQL migration completed successfully.");
  } finally {
    sqliteDb.close();
    if (mysqlConnection) {
      await mysqlConnection.end();
    }
  }
}

main().catch((error) => {
  console.error("Migration failed:", error.message);
  process.exitCode = 1;
});




