require("./env-loader");

const express = require("express");
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const multer = require("multer");
const session = require("express-session");
const mysql = require("mysql2/promise");
const sqlite3 = require("sqlite3").verbose();
const XLSX = require("xlsx");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, "data");
const UPLOAD_DIR = path.join(__dirname, "uploads");
const SQLITE_DB_FILE = path.join(DATA_DIR, "experiment-system.sqlite");

const dbConfig = {
  host: process.env.MYSQL_HOST || "127.0.0.1",
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || "root",
  password: process.env.MYSQL_PASSWORD || "",
  database: process.env.MYSQL_DATABASE || "experiment_submission_system"
};

const uploadPolicy = {
  fileSizeLimitMb: 10,
  allowedFormats: ["PDF", "DOCX"],
  timezone: "Asia/Kolkata",
  autoApproval: "Disabled",
  branding: "Experiment Submission System"
};

const seededUsers = [
  { username: "admin", password: "admin123", role: "admin", displayName: "System Admin", assignedSubjects: [] },
  {
    username: "faculty",
    password: "faculty123",
    role: "faculty",
    displayName: "Faculty Reviewer",
    assignedSubjects: ["Physics", "Chemistry", "Biology", "Computer Science"]
  }
];

const seededSubmissions = [
  {
    id: "row-1",
    studentName: "Isha Verma",
    rollNo: "23CS004",
    subject: "Physics",
    experimentNo: "1",
    fileName: "isha_physics_exp1.pdf",
    storedFileName: null,
    submittedAt: "2026-03-18T14:15:00",
    status: "Submitted",
    marks: null,
    remarks: "",
    locked: false
  },
  {
    id: "row-2",
    studentName: "Rohan Gupta",
    rollNo: "23CS009",
    subject: "Chemistry",
    experimentNo: "2",
    fileName: "rohan_chemistry_exp2.docx",
    storedFileName: null,
    submittedAt: "2026-03-19T11:40:00",
    status: "Under Review",
    marks: null,
    remarks: "",
    locked: false
  },
  {
    id: "row-3",
    studentName: "Neha Das",
    rollNo: "23CS012",
    subject: "Biology",
    experimentNo: "3",
    fileName: "neha_biology_exp3.pdf",
    storedFileName: null,
    submittedAt: "2026-03-20T09:10:00",
    status: "Evaluated",
    marks: { c1: 4, c2: 5, c3: 4, total: 13 },
    remarks: "Clear observations. Tighten the conclusion section.",
    locked: true
  },
  {
    id: "row-4",
    studentName: "Kabir Khan",
    rollNo: "23CS021",
    subject: "Computer Science",
    experimentNo: "4",
    fileName: "kabir_cs_exp4.pdf",
    storedFileName: null,
    submittedAt: "2026-03-22T08:30:00",
    status: "Late",
    marks: null,
    remarks: "",
    locked: false
  }
];

const seededExperiments = [
  {
    id: "exp-1",
    subject: "Physics",
    experimentNo: "1",
    title: "Measurement of acceleration due to gravity",
    deadline: "2026-03-18T23:59:59",
    instructions: "Upload a clear report with aim, apparatus, observations, and result."
  },
  {
    id: "exp-2",
    subject: "Chemistry",
    experimentNo: "2",
    title: "Acid-base titration",
    deadline: "2026-03-19T23:59:59",
    instructions: "Include balanced equations, calculations, and indicator observations."
  },
  {
    id: "exp-3",
    subject: "Biology",
    experimentNo: "3",
    title: "Microscopic slide observation",
    deadline: "2026-03-20T23:59:59",
    instructions: "Upload labelled diagrams and observation notes."
  },
  {
    id: "exp-4",
    subject: "Computer Science",
    experimentNo: "4",
    title: "Algorithm implementation",
    deadline: "2026-03-21T23:59:59",
    instructions: "Include code, output screenshots, and complexity discussion."
  }
];

const seededSubjects = Array.from(new Set(seededExperiments.map(function (experiment) {
  return experiment.subject;
})));

let dbMode = "mysql";
let mysqlPool = null;
let sqliteDb = null;

function ensureStorage() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function isAllowedFile(fileName) {
  const lowerName = fileName.toLowerCase();
  return lowerName.endsWith(".pdf") || lowerName.endsWith(".docx");
}

function sanitizeFileName(fileName) {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function normalizeUsernameForRole(role, username) {
  const value = String(username || "").trim();
  return role === "student" ? value.toUpperCase() : value;
}

function parseAssignedSubjects(rawValue) {
  if (!rawValue) {
    return [];
  }

  return String(rawValue)
    .split(",")
    .map(function (item) {
      return item.trim();
    })
    .filter(Boolean);
}

function serializeAssignedSubjects(subjects) {
  const normalized = Array.from(new Set((subjects || []).map(function (item) {
    return String(item || "").trim();
  }).filter(Boolean)));
  return normalized.join(", ");
}

function toIsoDate(value) {
  if (!value) {
    return null;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  return new Date(value).toISOString();
}

function toDbDateTime(value) {
  return toIsoDate(value).replace("T", " ").slice(0, 19);
}

function decodeXmlEntities(value) {
  return String(value || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&apos;/g, "'");
}

function normalizeExtractedText(value) {
  return String(value || "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function findZipEndOfCentralDirectory(buffer) {
  const minimumOffset = Math.max(0, buffer.length - 65557);
  for (let offset = buffer.length - 22; offset >= minimumOffset; offset -= 1) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) {
      return offset;
    }
  }
  return -1;
}

function extractZipEntryBuffer(buffer, entryName) {
  const eocdOffset = findZipEndOfCentralDirectory(buffer);
  if (eocdOffset === -1) {
    return null;
  }

  const centralDirectoryOffset = buffer.readUInt32LE(eocdOffset + 16);
  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  let offset = centralDirectoryOffset;

  for (let index = 0; index < totalEntries; index += 1) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) {
      return null;
    }

    const compressionMethod = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const fileNameLength = buffer.readUInt16LE(offset + 28);
    const extraFieldLength = buffer.readUInt16LE(offset + 30);
    const fileCommentLength = buffer.readUInt16LE(offset + 32);
    const localHeaderOffset = buffer.readUInt32LE(offset + 42);
    const fileName = buffer.toString("utf8", offset + 46, offset + 46 + fileNameLength);

    if (fileName === entryName) {
      if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
        return null;
      }

      const localNameLength = buffer.readUInt16LE(localHeaderOffset + 26);
      const localExtraLength = buffer.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength;
      const compressed = buffer.subarray(dataStart, dataStart + compressedSize);

      if (compressionMethod === 0) {
        return Buffer.from(compressed);
      }

      if (compressionMethod === 8) {
        return zlib.inflateRawSync(compressed);
      }

      return null;
    }

    offset += 46 + fileNameLength + extraFieldLength + fileCommentLength;
  }

  return null;
}

function extractDocxTextFromBuffer(buffer) {
  try {
    const documentXml = extractZipEntryBuffer(buffer, "word/document.xml");
    if (!documentXml) {
      return "";
    }

    return decodeXmlEntities(
      documentXml.toString("utf8")
        .replace(/<\/w:p>/g, "\n")
        .replace(/<[^>]+>/g, " ")
    );
  } catch (_error) {
    return "";
  }
}

function decodePdfLiteralString(value) {
  return value
    .replace(/\\([\\()])/g, "$1")
    .replace(/\\n/g, " ")
    .replace(/\\r/g, " ")
    .replace(/\\t/g, " ")
    .replace(/\\b/g, " ")
    .replace(/\\f/g, " ");
}

function extractPdfTextFromBuffer(buffer) {
  try {
    const source = buffer.toString("latin1");
    const textParts = [];
    const literalPattern = /\((?:\\.|[^\\()])*\)/g;
    let match = literalPattern.exec(source);

    while (match) {
      const value = match[0].slice(1, -1);
      const decoded = decodePdfLiteralString(value).trim();
      if (decoded && /[a-zA-Z]{3,}/.test(decoded)) {
        textParts.push(decoded);
      }
      match = literalPattern.exec(source);
    }

    return textParts.join(" ");
  } catch (_error) {
    return "";
  }
}

function extractSubmissionTextFromFile(filePath, fileName) {
  if (!filePath || !fs.existsSync(filePath)) {
    return "";
  }

  const extension = path.extname(String(fileName || filePath)).toLowerCase();
  const buffer = fs.readFileSync(filePath);

  if (extension === ".docx") {
    return normalizeExtractedText(extractDocxTextFromBuffer(buffer));
  }

  if (extension === ".pdf") {
    return normalizeExtractedText(extractPdfTextFromBuffer(buffer));
  }

  return "";
}

function buildTokenFrequencyMap(text) {
  const tokens = String(text || "")
    .split(" ")
    .filter(function (token) {
      return token.length >= 3;
    });
  const counts = new Map();

  tokens.forEach(function (token) {
    counts.set(token, (counts.get(token) || 0) + 1);
  });

  return counts;
}

function computeTextSimilarityScore(leftText, rightText) {
  const leftMap = buildTokenFrequencyMap(leftText);
  const rightMap = buildTokenFrequencyMap(rightText);

  if (leftMap.size === 0 || rightMap.size === 0) {
    return 0;
  }

  const tokenSet = new Set(Array.from(leftMap.keys()).concat(Array.from(rightMap.keys())));
  let intersection = 0;
  let union = 0;

  tokenSet.forEach(function (token) {
    const leftCount = leftMap.get(token) || 0;
    const rightCount = rightMap.get(token) || 0;
    intersection += Math.min(leftCount, rightCount);
    union += Math.max(leftCount, rightCount);
  });

  if (union === 0) {
    return 0;
  }

  return Math.max(0, Math.min(100, Math.round((intersection / union) * 100)));
}

function getPlagiarismLevel(score) {
  if (score >= 80) {
    return "High";
  }
  if (score >= 55) {
    return "Medium";
  }
  if (score >= 30) {
    return "Low";
  }
  return "Clear";
}

function buildSubmissionSelectQuery(whereClause) {
  return `SELECT submissions.id, submissions.student_name, submissions.roll_no, submissions.subject,
                 submissions.experiment_no, submissions.file_name, submissions.stored_file_name,
                 submissions.submitted_at, submissions.status, submissions.mark_c1, submissions.mark_c2,
                 submissions.mark_c3, submissions.mark_total, submissions.remarks, submissions.locked,
                 submissions.reupload_allowed, submissions.plagiarism_score, submissions.plagiarism_match_id,
                 submissions.plagiarism_text, matched.student_name AS plagiarism_match_student_name,
                 matched.roll_no AS plagiarism_match_roll_no
          FROM submissions
          LEFT JOIN submissions AS matched ON matched.id = submissions.plagiarism_match_id
          ${whereClause}`;
}

async function refreshPlagiarismForGroup(subject, experimentNo) {
  const rows = await query(
    `SELECT id, roll_no, stored_file_name, file_name, plagiarism_text
     FROM submissions
     WHERE subject = ? AND experiment_no = ?`,
    [subject, experimentNo]
  );

  const preparedRows = rows.map(function (row) {
    let normalizedText = normalizeExtractedText(row.plagiarism_text || "");

    if (!normalizedText && row.stored_file_name) {
      normalizedText = extractSubmissionTextFromFile(
        path.join(UPLOAD_DIR, row.stored_file_name),
        row.file_name
      );
    }

    return {
      id: row.id,
      rollNo: row.roll_no,
      normalizedText: normalizedText
    };
  });

  for (const row of preparedRows) {
    let bestScore = 0;
    let bestMatchId = null;

    for (const candidate of preparedRows) {
      if (candidate.id === row.id || !candidate.normalizedText || !row.normalizedText) {
        continue;
      }

      const score = computeTextSimilarityScore(row.normalizedText, candidate.normalizedText);
      if (score > bestScore) {
        bestScore = score;
        bestMatchId = candidate.id;
      }
    }

    await execute(
      `UPDATE submissions
       SET plagiarism_text = ?, plagiarism_score = ?, plagiarism_match_id = ?
       WHERE id = ?`,
      [row.normalizedText, bestScore, bestMatchId, row.id]
    );
  }
}

function buildSubmissionWorkbookBuffer(submissions) {
  const sheetRows = submissions.map(function (submission) {
    return {
      "Submission ID": submission.id,
      "Student Name": submission.studentName,
      "Roll No": submission.rollNo,
      Subject: submission.subject,
      "Experiment No": submission.experimentNo,
      "File Name": submission.fileName,
      "Submitted At": toDbDateTime(submission.submittedAt),
      Status: submission.status,
      "Criterion 1": submission.marks ? submission.marks.c1 : "",
      "Criterion 2": submission.marks ? submission.marks.c2 : "",
      "Criterion 3": submission.marks ? submission.marks.c3 : "",
      "Total Marks": submission.marks ? submission.marks.total : "",
      Remarks: submission.remarks,
      "Similarity Score": submission.plagiarism ? submission.plagiarism.score + "%" : "0%",
      "Similarity Level": submission.plagiarism ? submission.plagiarism.level : "Clear",
      "Closest Match": submission.plagiarism && submission.plagiarism.matchRollNo
        ? `${submission.plagiarism.matchStudentName} (${submission.plagiarism.matchRollNo})`
        : "",
      Locked: submission.locked ? "Yes" : "No",
      "Reupload Allowed": submission.reuploadAllowed ? "Yes" : "No"
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(sheetRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Submissions");
  return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
}

async function getExperimentBySubjectAndNumber(subject, experimentNo) {
  return getOne(
    `SELECT id, subject, experiment_no, title, deadline, instructions
     FROM experiments
     WHERE subject = ? AND experiment_no = ?`,
    [subject, experimentNo]
  );
}

async function computeStatusAtSubmission(subject, experimentNo, submittedAtIso) {
  const experiment = await getExperimentBySubjectAndNumber(subject, experimentNo);
  const deadline = experiment ? toIsoDate(experiment.deadline) : null;
  if (!deadline) {
    return "Submitted";
  }
  return new Date(submittedAtIso) > new Date(deadline) ? "Late" : "Submitted";
}

function mapRowToExperiment(row) {
  return {
    id: row.id,
    subject: row.subject,
    experimentNo: row.experiment_no,
    title: row.title,
    deadline: toIsoDate(row.deadline),
    instructions: row.instructions || ""
  };
}

function mapRowToSubmission(row) {
  const plagiarismScore = Number(row.plagiarism_score || 0);
  return {
    id: row.id,
    studentName: row.student_name,
    rollNo: row.roll_no,
    subject: row.subject,
    experimentNo: row.experiment_no,
    fileName: row.file_name,
    storedFileName: row.stored_file_name,
    fileUrl: row.stored_file_name ? `/uploads/${row.stored_file_name}` : null,
    submittedAt: toIsoDate(row.submitted_at),
    status: row.status,
    marks: row.mark_c1 === null ? null : {
      c1: row.mark_c1,
      c2: row.mark_c2,
      c3: row.mark_c3,
      total: row.mark_total
    },
    remarks: row.remarks || "",
    locked: Boolean(row.locked),
    reuploadAllowed: Boolean(row.reupload_allowed),
    plagiarism: {
      score: plagiarismScore,
      level: getPlagiarismLevel(plagiarismScore),
      matchId: row.plagiarism_match_id || null,
      matchStudentName: row.plagiarism_match_student_name || "",
      matchRollNo: row.plagiarism_match_roll_no || "",
      hasExtractedText: Boolean(String(row.plagiarism_text || "").trim())
    }
  };
}

function mapUserRow(row) {
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    displayName: row.display_name,
    assignedSubjects: parseAssignedSubjects(row.assigned_subjects)
  };
}

function mapNotificationRow(row) {
  return {
    id: row.id,
    submissionId: row.submission_id,
    title: row.title,
    message: row.message,
    type: row.type,
    isRead: Boolean(row.is_read),
    createdAt: toIsoDate(row.created_at)
  };
}

function mapSubjectRow(row) {
  return {
    id: row.id,
    name: row.name,
    experimentCount: Number(row.experiment_count || 0)
  };
}

function sqliteRun(sql, params) {
  return new Promise(function (resolve, reject) {
    sqliteDb.run(sql, params || [], function (error) {
      if (error) {
        reject(error);
        return;
      }
      resolve(this);
    });
  });
}

function sqliteAll(sql, params) {
  return new Promise(function (resolve, reject) {
    sqliteDb.all(sql, params || [], function (error, rows) {
      if (error) {
        reject(error);
        return;
      }
      resolve(rows || []);
    });
  });
}

function sqliteGet(sql, params) {
  return new Promise(function (resolve, reject) {
    sqliteDb.get(sql, params || [], function (error, row) {
      if (error) {
        reject(error);
        return;
      }
      resolve(row || null);
    });
  });
}

async function query(sql, params) {
  if (dbMode === "mysql") {
    const [rows] = await mysqlPool.execute(sql, params || []);
    return rows;
  }
  return sqliteAll(sql, params);
}

async function getOne(sql, params) {
  if (dbMode === "mysql") {
    const [rows] = await mysqlPool.execute(sql, params || []);
    return rows[0] || null;
  }
  return sqliteGet(sql, params);
}

async function execute(sql, params) {
  if (dbMode === "mysql") {
    const [result] = await mysqlPool.execute(sql, params || []);
    return result;
  }
  return sqliteRun(sql, params);
}

async function columnExists(tableName, columnName) {
  if (dbMode === "mysql") {
    const row = await getOne(
      `SELECT COUNT(*) AS total
       FROM information_schema.columns
       WHERE table_schema = ?
         AND table_name = ?
         AND column_name = ?`,
      [dbConfig.database, tableName, columnName]
    );
    return Boolean(row && row.total > 0);
  }

  const rows = await query(`PRAGMA table_info(${tableName})`);
  return rows.some(function (row) {
    return row.name === columnName;
  });
}

async function ensureColumn(tableName, columnName, mysqlDefinition, sqliteDefinition) {
  if (await columnExists(tableName, columnName)) {
    return;
  }

  const definition = dbMode === "mysql" ? mysqlDefinition : sqliteDefinition;
  await execute(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
}

async function ensureSubmissionSchema() {
  await ensureColumn(
    "submissions",
    "reupload_allowed",
    "TINYINT(1) NOT NULL DEFAULT 0",
    "INTEGER NOT NULL DEFAULT 0"
  );
  await ensureColumn(
    "submissions",
    "plagiarism_score",
    "INT NOT NULL DEFAULT 0",
    "INTEGER NOT NULL DEFAULT 0"
  );
  await ensureColumn(
    "submissions",
    "plagiarism_match_id",
    "VARCHAR(120) NULL",
    "TEXT"
  );
  await ensureColumn(
    "submissions",
    "plagiarism_text",
    "LONGTEXT NULL",
    "TEXT"
  );
}

async function ensureUserSchema() {
  await ensureColumn(
    "users",
    "assigned_subjects",
    "TEXT NULL",
    "TEXT"
  );
}

async function listSubjects() {
  const rows = await query(
    `SELECT subjects.id, subjects.name, COUNT(experiments.id) AS experiment_count
     FROM subjects
     LEFT JOIN experiments ON experiments.subject = subjects.name
     GROUP BY subjects.id, subjects.name
     ORDER BY subjects.name ASC`
  );

  return rows.map(mapSubjectRow);
}

async function getCurrentUserFromSession(req) {
  if (!req.session.user || !req.session.user.id) {
    return null;
  }

  const row = await getOne(
    "SELECT id, username, role, display_name, assigned_subjects FROM users WHERE id = ?",
    [req.session.user.id]
  );

  if (!row) {
    req.session.user = null;
    return null;
  }

  const user = mapUserRow(row);
  req.session.user = user;
  return user;
}

function canAccessSubject(user, subject) {
  if (!user) {
    return false;
  }

  if (user.role === "admin") {
    return true;
  }

  if (user.role === "faculty") {
    return user.assignedSubjects.indexOf(subject) !== -1;
  }

  return false;
}

async function deleteSubmissionsForRollNo(rollNo) {
  const rows = await query(
    `SELECT id
     FROM submissions
     WHERE roll_no = ?`,
    [rollNo]
  );

  for (const row of rows) {
    await deleteSubmissionById(row.id);
  }
}

async function deleteUserById(userId) {
  const row = await getOne(
    "SELECT id, username, role, display_name, assigned_subjects FROM users WHERE id = ?",
    [userId]
  );

  if (!row) {
    return null;
  }

  const user = mapUserRow(row);

  if (user.role === "student") {
    await deleteSubmissionsForRollNo(normalizeUsernameForRole("student", user.username));
  }

  await execute("DELETE FROM notifications WHERE user_id = ?", [userId]);
  await execute("DELETE FROM users WHERE id = ?", [userId]);
  return user;
}

async function createNotification(userId, submissionId, title, message, type) {
  await execute(
    `INSERT INTO notifications (user_id, submission_id, title, message, type, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [userId, submissionId, title, message, type, 0, toDbDateTime(new Date())]
  );
}

async function listNotificationsForUser(userId) {
  const rows = await query(
    `SELECT id, user_id, submission_id, title, message, type, is_read, created_at
     FROM notifications
     WHERE user_id = ?
     ORDER BY created_at DESC, id DESC`,
    [userId]
  );

  return rows.map(mapNotificationRow);
}

async function markNotificationsReadForUser(userId) {
  await execute(
    "UPDATE notifications SET is_read = ? WHERE user_id = ? AND is_read = ?",
    [1, userId, 0]
  );
}

async function removeSubjectFromFacultyAssignments(subjectName) {
  const facultyUsers = await query(
    "SELECT id, assigned_subjects FROM users WHERE role = ?",
    ["faculty"]
  );

  for (const user of facultyUsers) {
    const nextSubjects = parseAssignedSubjects(user.assigned_subjects).filter(function (subject) {
      return subject !== subjectName;
    });

    await execute(
      "UPDATE users SET assigned_subjects = ? WHERE id = ?",
      [serializeAssignedSubjects(nextSubjects), user.id]
    );
  }
}

async function listSubmissions() {
  const rows = await query(buildSubmissionSelectQuery("ORDER BY submissions.submitted_at DESC"));
  return rows.map(mapRowToSubmission);
}

async function deleteSubmissionById(submissionId) {
  const row = await getOne("SELECT * FROM submissions WHERE id = ?", [submissionId]);
  if (!row) {
    return null;
  }

  if (row.stored_file_name) {
    const filePath = path.join(UPLOAD_DIR, row.stored_file_name);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  await execute("DELETE FROM notifications WHERE submission_id = ?", [submissionId]);
  await execute("DELETE FROM submissions WHERE id = ?", [submissionId]);
  await refreshPlagiarismForGroup(row.subject, row.experiment_no);
  return mapRowToSubmission(row);
}

async function listStudentSubmissions(rollNo) {
  const rows = await query(
    buildSubmissionSelectQuery("WHERE submissions.roll_no = ? ORDER BY submissions.submitted_at DESC"),
    [rollNo]
  );
  return rows.map(mapRowToSubmission);
}

async function seedSubjectsIfNeeded() {
  const subjectCount = await getOne("SELECT COUNT(*) AS total FROM subjects");
  if (subjectCount && subjectCount.total > 0) {
    return;
  }

  for (const subject of seededSubjects) {
    await execute("INSERT INTO subjects (name) VALUES (?)", [subject]);
  }
}

async function ensureSubjectRecordsFromExperiments() {
  const experimentSubjects = await query(
    "SELECT DISTINCT subject FROM experiments ORDER BY subject ASC"
  );

  for (const row of experimentSubjects) {
    const subjectName = String(row.subject || "").trim();
    if (!subjectName) {
      continue;
    }

    const existingSubject = await getOne(
      "SELECT id FROM subjects WHERE LOWER(name) = LOWER(?)",
      [subjectName]
    );

    if (!existingSubject) {
      await execute("INSERT INTO subjects (name) VALUES (?)", [subjectName]);
    }
  }
}

async function refreshStatusesForExperiment(subject, experimentNo, deadline) {
  const rows = await query(
    `SELECT id, submitted_at, status, locked
     FROM submissions
     WHERE subject = ? AND experiment_no = ?`,
    [subject, experimentNo]
  );

  for (const row of rows) {
    if (row.locked || row.status === "Under Review" || row.status === "Evaluated") {
      continue;
    }

    const nextStatus = new Date(toIsoDate(row.submitted_at)) > new Date(deadline)
      ? "Late"
      : "Submitted";

    if (nextStatus !== row.status) {
      await execute("UPDATE submissions SET status = ? WHERE id = ?", [nextStatus, row.id]);
    }
  }
}

async function seedUsersIfNeeded() {
  const userCount = await getOne("SELECT COUNT(*) AS total FROM users");
  if (!userCount || userCount.total === 0) {
    for (const user of seededUsers) {
      await execute(
        "INSERT INTO users (username, password, role, display_name, assigned_subjects) VALUES (?, ?, ?, ?, ?)",
        [
          user.username,
          user.password,
          user.role,
          user.displayName,
          serializeAssignedSubjects(user.assignedSubjects)
        ]
      );
    }
  }
}

async function backfillSeededFacultyAssignment() {
  const facultyRow = await getOne(
    "SELECT id, assigned_subjects FROM users WHERE username = ? AND role = ?",
    ["faculty", "faculty"]
  );

  if (!facultyRow || String(facultyRow.assigned_subjects || "").trim()) {
    return;
  }

  await execute(
    "UPDATE users SET assigned_subjects = ? WHERE id = ?",
    [serializeAssignedSubjects(seededUsers[1].assignedSubjects), facultyRow.id]
  );
}

async function seedSubmissionsIfNeeded() {
  const submissionCount = await getOne("SELECT COUNT(*) AS total FROM submissions");
  if (submissionCount && submissionCount.total > 0) {
    return;
  }

  for (const submission of seededSubmissions) {
    const marks = submission.marks || {};
    await execute(
      `INSERT INTO submissions (
        id, student_name, roll_no, subject, experiment_no, file_name, stored_file_name,
        submitted_at, status, mark_c1, mark_c2, mark_c3, mark_total, remarks, locked, reupload_allowed,
        plagiarism_score, plagiarism_match_id, plagiarism_text
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)` ,
      [
        submission.id,
        submission.studentName,
        submission.rollNo,
        submission.subject,
        submission.experimentNo,
        submission.fileName,
        submission.storedFileName,
        submission.submittedAt.replace("T", " ").slice(0, 19),
        submission.status,
        submission.marks ? marks.c1 : null,
        submission.marks ? marks.c2 : null,
        submission.marks ? marks.c3 : null,
        submission.marks ? marks.total : null,
        submission.remarks || "",
        submission.locked ? 1 : 0,
        0,
        0,
        null,
        ""
      ]
    );
  }
}

async function seedExperimentsIfNeeded() {
  const experimentCount = await getOne("SELECT COUNT(*) AS total FROM experiments");
  if (experimentCount && experimentCount.total > 0) {
    return;
  }

  for (const experiment of seededExperiments) {
    await execute(
      `INSERT INTO experiments (
        id, subject, experiment_no, title, deadline, instructions
      ) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        experiment.id,
        experiment.subject,
        experiment.experimentNo,
        experiment.title,
        toDbDateTime(experiment.deadline),
        experiment.instructions
      ]
    );
  }
}

async function initializeMySqlDatabase() {
  const bootstrapConnection = await mysql.createConnection({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password
  });

  await bootstrapConnection.query(
    `CREATE DATABASE IF NOT EXISTS \`${dbConfig.database}\`
     CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await bootstrapConnection.end();

  mysqlPool = mysql.createPool({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password,
    database: dbConfig.database,
    waitForConnections: true,
    connectionLimit: 10
  });

  await execute(
    `CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      username VARCHAR(120) NOT NULL UNIQUE,
      password VARCHAR(255) NOT NULL,
      role VARCHAR(40) NOT NULL,
      display_name VARCHAR(255) NOT NULL,
      assigned_subjects TEXT NULL
    )`
  );

  await execute(
    `CREATE TABLE IF NOT EXISTS submissions (
      id VARCHAR(120) PRIMARY KEY,
      student_name VARCHAR(255) NOT NULL,
      roll_no VARCHAR(120) NOT NULL,
      subject VARCHAR(255) NOT NULL,
      experiment_no VARCHAR(60) NOT NULL,
      file_name VARCHAR(255) NOT NULL,
      stored_file_name VARCHAR(255) NULL,
      submitted_at DATETIME NOT NULL,
      status VARCHAR(60) NOT NULL,
      mark_c1 INT NULL,
      mark_c2 INT NULL,
      mark_c3 INT NULL,
      mark_total INT NULL,
      remarks TEXT NULL,
      locked TINYINT(1) NOT NULL DEFAULT 0,
      reupload_allowed TINYINT(1) NOT NULL DEFAULT 0,
      plagiarism_score INT NOT NULL DEFAULT 0,
      plagiarism_match_id VARCHAR(120) NULL,
      plagiarism_text LONGTEXT NULL
    )`
  );

  await execute(
    `CREATE TABLE IF NOT EXISTS subjects (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL UNIQUE
    )`
  );

  await execute(
    `CREATE TABLE IF NOT EXISTS notifications (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      submission_id VARCHAR(120) NOT NULL,
      title VARCHAR(255) NOT NULL,
      message TEXT NOT NULL,
      type VARCHAR(80) NOT NULL,
      is_read TINYINT(1) NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL
    )`
  );

  await execute(
    `CREATE TABLE IF NOT EXISTS experiments (
      id VARCHAR(120) PRIMARY KEY,
      subject VARCHAR(255) NOT NULL,
      experiment_no VARCHAR(60) NOT NULL,
      title VARCHAR(255) NOT NULL,
      deadline DATETIME NOT NULL,
      instructions TEXT NULL
    )`
  );

  await ensureUserSchema();
  await ensureSubmissionSchema();
  await seedUsersIfNeeded();
  await seedSubjectsIfNeeded();
  await ensureSubjectRecordsFromExperiments();
  await backfillSeededFacultyAssignment();
  await seedExperimentsIfNeeded();
  await seedSubmissionsIfNeeded();
}

async function initializeSqliteDatabase() {
  dbMode = "sqlite";
  sqliteDb = new sqlite3.Database(SQLITE_DB_FILE);

  await execute(
    `CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      role TEXT NOT NULL,
      display_name TEXT NOT NULL,
      assigned_subjects TEXT
    )`
  );

  await execute(
    `CREATE TABLE IF NOT EXISTS submissions (
      id TEXT PRIMARY KEY,
      student_name TEXT NOT NULL,
      roll_no TEXT NOT NULL,
      subject TEXT NOT NULL,
      experiment_no TEXT NOT NULL,
      file_name TEXT NOT NULL,
      stored_file_name TEXT,
      submitted_at TEXT NOT NULL,
      status TEXT NOT NULL,
      mark_c1 INTEGER,
      mark_c2 INTEGER,
      mark_c3 INTEGER,
      mark_total INTEGER,
      remarks TEXT DEFAULT '',
      locked INTEGER NOT NULL DEFAULT 0,
      reupload_allowed INTEGER NOT NULL DEFAULT 0,
      plagiarism_score INTEGER NOT NULL DEFAULT 0,
      plagiarism_match_id TEXT,
      plagiarism_text TEXT
    )`
  );

  await execute(
    `CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE
    )`
  );

  await execute(
    `CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      submission_id TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    )`
  );

  await execute(
    `CREATE TABLE IF NOT EXISTS experiments (
      id TEXT PRIMARY KEY,
      subject TEXT NOT NULL,
      experiment_no TEXT NOT NULL,
      title TEXT NOT NULL,
      deadline TEXT NOT NULL,
      instructions TEXT
    )`
  );

  await ensureUserSchema();
  await ensureSubmissionSchema();
  await seedUsersIfNeeded();
  await seedSubjectsIfNeeded();
  await ensureSubjectRecordsFromExperiments();
  await backfillSeededFacultyAssignment();
  await seedExperimentsIfNeeded();
  await seedSubmissionsIfNeeded();
}

async function initializeDatabase() {
  ensureStorage();

  try {
    dbMode = "mysql";
    await initializeMySqlDatabase();
    console.log(`Database mode: MySQL (${dbConfig.host}:${dbConfig.port}/${dbConfig.database})`);
  } catch (error) {
    console.log("MySQL not available right now. Using SQLite fallback instead.");
    console.log(`Fallback reason: ${error.message}`);
    await initializeSqliteDatabase();
    console.log(`Database mode: SQLite (${SQLITE_DB_FILE})`);
  }
}

const storage = multer.diskStorage({
  destination: function (_req, _file, cb) {
    ensureStorage();
    cb(null, UPLOAD_DIR);
  },
  filename: function (_req, file, cb) {
    cb(null, `${Date.now()}-${sanitizeFileName(file.originalname)}`);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: uploadPolicy.fileSizeLimitMb * 1024 * 1024
  },
  fileFilter: function (_req, file, cb) {
    if (!isAllowedFile(file.originalname)) {
      cb(new Error("Only .pdf and .docx files are allowed."));
      return;
    }
    cb(null, true);
  }
});

function requireRole(roles) {
  return async function (req, res, next) {
    try {
      const user = await getCurrentUserFromSession(req);
      if (!user) {
        res.status(401).json({ message: "Login required." });
        return;
      }

      if (roles.indexOf(user.role) === -1) {
        res.status(403).json({ message: "You do not have access to this section." });
        return;
      }

      req.currentUser = user;
      next();
    } catch (error) {
      next(error);
    }
  };
}

app.use(express.json());
app.use(
  session({
    secret: "mini-project-session-secret",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax"
    }
  })
);
app.use("/uploads", express.static(UPLOAD_DIR));
app.use(express.static(__dirname));

app.post("/api/login", async function (req, res, next) {
  try {
    const role = String(req.body.role || "").trim();
    const username = normalizeUsernameForRole(role, req.body.username);
    const password = String(req.body.password || "").trim();

    if (!username || !password || !role) {
      res.status(400).json({ message: "Username, password, and role are required." });
      return;
    }

    const row = await getOne(
      "SELECT id, username, password, role, display_name, assigned_subjects FROM users WHERE username = ? AND role = ?",
      [username, role]
    );

    if (!row || row.password !== password) {
      res.status(401).json({ message: "Invalid login credentials." });
      return;
    }

    req.session.user = mapUserRow(row);
    res.json({ user: req.session.user });
  } catch (error) {
    next(error);
  }
});

app.post("/api/register", async function (req, res, next) {
  try {
    const role = String(req.body.role || "").trim();
    const username = normalizeUsernameForRole(role, req.body.username);
    const password = String(req.body.password || "").trim();
    const displayName = String(req.body.displayName || "").trim();

    if (!role || !username || !password || !displayName) {
      res.status(400).json({ message: "Role, display name, username, and password are required." });
      return;
    }

    if (["student", "faculty"].indexOf(role) === -1) {
      res.status(403).json({ message: "Only student and faculty accounts can be created here." });
      return;
    }

    const existingUser = await getOne(
      "SELECT id FROM users WHERE username = ?",
      [username]
    );

    if (existingUser) {
      res.status(409).json({ message: "This username already exists. Please choose another one." });
      return;
    }

    const result = await execute(
      "INSERT INTO users (username, password, role, display_name, assigned_subjects) VALUES (?, ?, ?, ?, ?)",
      [username, password, role, displayName, ""]
    );

    const userId = dbMode === "mysql" ? result.insertId : result.lastID;
    req.session.user = {
      id: userId,
      username: username,
      role: role,
      displayName: displayName,
      assignedSubjects: []
    };

    res.status(201).json({ user: req.session.user });
  } catch (error) {
    next(error);
  }
});

app.post("/api/logout", function (req, res, next) {
  req.session.destroy(function (error) {
    if (error) {
      next(error);
      return;
    }
    res.json({ success: true });
  });
});

app.get("/api/session", async function (req, res, next) {
  try {
    const user = await getCurrentUserFromSession(req);
    res.json({ user: user || null });
  } catch (error) {
    next(error);
  }
});

app.post("/api/change-password", requireRole(["student", "faculty", "admin"]), async function (req, res, next) {
  try {
    const currentPassword = String(req.body.currentPassword || "").trim();
    const newPassword = String(req.body.newPassword || "").trim();

    if (!currentPassword || !newPassword) {
      res.status(400).json({ message: "Current password and new password are required." });
      return;
    }

    if (newPassword.length < 6) {
      res.status(400).json({ message: "New password must be at least 6 characters long." });
      return;
    }

    if (currentPassword === newPassword) {
      res.status(400).json({ message: "New password must be different from the current password." });
      return;
    }

    const userRow = await getOne(
      "SELECT id, password FROM users WHERE id = ?",
      [req.currentUser.id]
    );

    if (!userRow || userRow.password !== currentPassword) {
      res.status(401).json({ message: "Current password is incorrect." });
      return;
    }

    await execute("UPDATE users SET password = ? WHERE id = ?", [newPassword, req.currentUser.id]);
    res.json({ message: "Password updated successfully." });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/account", requireRole(["student", "faculty"]), async function (req, res, next) {
  try {
    const deletedUser = await deleteUserById(req.currentUser.id);
    req.session.destroy(function (error) {
      if (error) {
        next(error);
        return;
      }

      res.json({
        message: "Your account has been deleted permanently.",
        user: deletedUser
      });
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/student-notifications", requireRole(["student"]), async function (req, res, next) {
  try {
    res.json(await listNotificationsForUser(req.currentUser.id));
  } catch (error) {
    next(error);
  }
});

app.patch("/api/student-notifications/read-all", requireRole(["student"]), async function (req, res, next) {
  try {
    await markNotificationsReadForUser(req.currentUser.id);
    res.json({ message: "Notifications marked as seen." });
  } catch (error) {
    next(error);
  }
});

app.get("/api/submissions", requireRole(["faculty", "admin"]), async function (req, res, next) {
  try {
    const submissions = await listSubmissions();
    if (req.currentUser.role === "admin") {
      res.json(submissions);
      return;
    }

    res.json(submissions.filter(function (submission) {
      return canAccessSubject(req.currentUser, submission.subject);
    }));
  } catch (error) {
    next(error);
  }
});

app.get("/api/submissions/export", requireRole(["faculty", "admin"]), async function (req, res, next) {
  try {
    const submissions = await listSubmissions();
    const visibleSubmissions = req.currentUser.role === "admin"
      ? submissions
      : submissions.filter(function (submission) {
        return canAccessSubject(req.currentUser, submission.subject);
      });

    const timestamp = new Date().toISOString().slice(0, 10);
    const fileName = `${req.currentUser.role}-submissions-${timestamp}.xlsx`;

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.send(buildSubmissionWorkbookBuffer(visibleSubmissions));
  } catch (error) {
    next(error);
  }
});

app.get("/api/student-submissions", requireRole(["student"]), async function (req, res, next) {
  try {
    res.json(await listStudentSubmissions(req.currentUser.username));
  } catch (error) {
    next(error);
  }
});

app.get("/api/experiments", async function (_req, res, next) {
  try {
    const experiments = await query(
      `SELECT id, subject, experiment_no, title, deadline, instructions
       FROM experiments
       ORDER BY subject ASC, experiment_no ASC`
    );

    res.json(experiments.map(mapRowToExperiment));
  } catch (error) {
    next(error);
  }
});

app.post("/api/admin/subjects", requireRole(["admin"]), async function (req, res, next) {
  try {
    const name = String(req.body.name || "").trim().replace(/\s+/g, " ");
    if (!name) {
      res.status(400).json({ message: "Subject name is required." });
      return;
    }

    const existingSubject = await getOne(
      "SELECT id FROM subjects WHERE LOWER(name) = LOWER(?)",
      [name]
    );

    if (existingSubject) {
      res.status(409).json({ message: "This subject already exists." });
      return;
    }

    const result = await execute("INSERT INTO subjects (name) VALUES (?)", [name]);
    const subjectId = dbMode === "mysql" ? result.insertId : result.lastID;
    res.status(201).json({
      message: "Subject added successfully.",
      subject: {
        id: subjectId,
        name: name,
        experimentCount: 0
      }
    });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/admin/subjects/:id", requireRole(["admin"]), async function (req, res, next) {
  try {
    const subject = await getOne("SELECT id, name FROM subjects WHERE id = ?", [req.params.id]);
    if (!subject) {
      res.status(404).json({ message: "Subject not found." });
      return;
    }

    const linkedExperiment = await getOne(
      "SELECT id FROM experiments WHERE subject = ? LIMIT 1",
      [subject.name]
    );

    if (linkedExperiment) {
      res.status(409).json({ message: "Delete the experiments under this subject first." });
      return;
    }

    await execute("DELETE FROM subjects WHERE id = ?", [req.params.id]);
    await removeSubjectFromFacultyAssignments(subject.name);

    res.json({ message: "Subject deleted successfully." });
  } catch (error) {
    next(error);
  }
});

app.post("/api/submissions", requireRole(["student"]), upload.single("reportFile"), async function (req, res, next) {
  try {
    if (!req.file) {
      res.status(400).json({ message: "Please upload a report file." });
      return;
    }

    const studentName = req.currentUser.displayName;
    const rollNo = normalizeUsernameForRole("student", req.currentUser.username);
    const subject = String(req.body.subject || "").trim();
    const experimentNo = String(req.body.experimentNo || "").trim();

    if (!studentName || !rollNo || !subject || !experimentNo) {
      fs.unlinkSync(req.file.path);
      res.status(400).json({ message: "Subject, experiment, and file are required." });
      return;
    }

    const existingSubmission = await getOne(
      "SELECT * FROM submissions WHERE roll_no = ? AND subject = ? AND experiment_no = ?",
      [rollNo, subject, experimentNo]
    );

    if (existingSubmission && !existingSubmission.reupload_allowed) {
      fs.unlinkSync(req.file.path);
      res.status(409).json({ message: "A submission for this roll number, subject, and experiment already exists." });
      return;
    }

    const submittedAt = new Date().toISOString();
    const status = await computeStatusAtSubmission(subject, experimentNo, submittedAt);

    if (existingSubmission && existingSubmission.reupload_allowed) {
      const plagiarismText = extractSubmissionTextFromFile(req.file.path, req.file.originalname);

      if (existingSubmission.stored_file_name) {
        const existingFilePath = path.join(UPLOAD_DIR, existingSubmission.stored_file_name);
        if (fs.existsSync(existingFilePath)) {
          fs.unlinkSync(existingFilePath);
        }
      }

      await execute(
        `UPDATE submissions
         SET student_name = ?, file_name = ?, stored_file_name = ?, submitted_at = ?, status = ?,
             mark_c1 = NULL, mark_c2 = NULL, mark_c3 = NULL, mark_total = NULL, remarks = '',
             locked = 0, reupload_allowed = 0, plagiarism_score = 0, plagiarism_match_id = NULL,
             plagiarism_text = ?
         WHERE id = ?`,
        [
          studentName,
          req.file.originalname,
          req.file.filename,
          toDbDateTime(submittedAt),
          status,
          plagiarismText,
          existingSubmission.id
        ]
      );

      await refreshPlagiarismForGroup(subject, experimentNo);
      await execute("DELETE FROM notifications WHERE submission_id = ?", [existingSubmission.id]);

      const updatedSubmission = await getOne(
        buildSubmissionSelectQuery("WHERE submissions.id = ?"),
        [existingSubmission.id]
      );
      res.json(mapRowToSubmission(updatedSubmission));
      return;
    }

    const plagiarismText = extractSubmissionTextFromFile(req.file.path, req.file.originalname);

    const submission = {
      id: `submission-${Date.now()}`,
      studentName: studentName,
      rollNo: rollNo,
      subject: subject,
      experimentNo: experimentNo,
      fileName: req.file.originalname,
      storedFileName: req.file.filename,
      submittedAt: submittedAt,
      status: status,
      remarks: "",
      locked: false,
      reuploadAllowed: false
    };

    await execute(
      `INSERT INTO submissions (
        id, student_name, roll_no, subject, experiment_no, file_name, stored_file_name,
        submitted_at, status, remarks, locked, reupload_allowed, plagiarism_score, plagiarism_match_id,
        plagiarism_text
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)` ,
      [
        submission.id,
        submission.studentName,
        submission.rollNo,
        submission.subject,
        submission.experimentNo,
        submission.fileName,
        submission.storedFileName,
        toDbDateTime(submission.submittedAt),
        submission.status,
        submission.remarks,
        0,
        0,
        0,
        null,
        plagiarismText
      ]
    );

    await refreshPlagiarismForGroup(subject, experimentNo);

    const createdSubmission = await getOne(
      buildSubmissionSelectQuery("WHERE submissions.id = ?"),
      [submission.id]
    );

    res.status(201).json(mapRowToSubmission(createdSubmission));
  } catch (error) {
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    next(error);
  }
});

app.patch("/api/submissions/:id/review", requireRole(["faculty", "admin"]), async function (req, res, next) {
  try {
    const row = await getOne("SELECT * FROM submissions WHERE id = ?", [req.params.id]);
    if (!row) {
      res.status(404).json({ message: "Submission not found." });
      return;
    }

    if (!canAccessSubject(req.currentUser, row.subject)) {
      res.status(403).json({ message: "You do not have access to this subject." });
      return;
    }

    if ((row.status === "Submitted" || row.status === "Late") && !row.locked) {
      await execute("UPDATE submissions SET status = ? WHERE id = ?", ["Under Review", req.params.id]);
    }

    const updated = await getOne(
      buildSubmissionSelectQuery("WHERE submissions.id = ?"),
      [req.params.id]
    );
    res.json(mapRowToSubmission(updated));
  } catch (error) {
    next(error);
  }
});

app.patch("/api/submissions/:id/evaluate", requireRole(["faculty", "admin"]), async function (req, res, next) {
  try {
    const values = [req.body.c1, req.body.c2, req.body.c3].map(Number);
    const hasInvalidValue = values.some(function (value) {
      return !Number.isFinite(value) || value < 0 || value > 5;
    });

    if (hasInvalidValue) {
      res.status(400).json({ message: "Each criterion must be a number from 0 to 5." });
      return;
    }

    const row = await getOne("SELECT * FROM submissions WHERE id = ?", [req.params.id]);
    if (!row) {
      res.status(404).json({ message: "Submission not found." });
      return;
    }

    if (!canAccessSubject(req.currentUser, row.subject)) {
      res.status(403).json({ message: "You do not have access to this subject." });
      return;
    }

    if (row.locked) {
      res.status(409).json({ message: "Marks are already locked for this submission." });
      return;
    }

    await execute(
      `UPDATE submissions
       SET mark_c1 = ?, mark_c2 = ?, mark_c3 = ?, mark_total = ?, remarks = ?, status = ?, locked = 1
       WHERE id = ?`,
      [
        values[0],
        values[1],
        values[2],
        values[0] + values[1] + values[2],
        String(req.body.remarks || "").trim(),
        "Evaluated",
        req.params.id
      ]
    );

    const studentUser = await getOne(
      "SELECT id FROM users WHERE username = ? AND role = ?",
      [normalizeUsernameForRole("student", row.roll_no), "student"]
    );

    if (studentUser) {
      const totalMarks = values[0] + values[1] + values[2];
      await createNotification(
        studentUser.id,
        row.id,
        "Marks Published",
        "Your " + row.subject + " experiment " + row.experiment_no + " has been evaluated. Total marks: " + totalMarks + " / 15.",
        "marks_published"
      );
    }

    const updated = await getOne(
      buildSubmissionSelectQuery("WHERE submissions.id = ?"),
      [req.params.id]
    );
    res.json(mapRowToSubmission(updated));
  } catch (error) {
    next(error);
  }
});

app.patch("/api/submissions/:id/reupload", requireRole(["faculty", "admin"]), async function (req, res, next) {
  try {
    const row = await getOne("SELECT * FROM submissions WHERE id = ?", [req.params.id]);
    if (!row) {
      res.status(404).json({ message: "Submission not found." });
      return;
    }

    if (!canAccessSubject(req.currentUser, row.subject)) {
      res.status(403).json({ message: "You do not have access to this subject." });
      return;
    }

    const allowed = Boolean(req.body.allowed);
    await execute("UPDATE submissions SET reupload_allowed = ? WHERE id = ?", [allowed ? 1 : 0, req.params.id]);

    const updated = await getOne(
      buildSubmissionSelectQuery("WHERE submissions.id = ?"),
      [req.params.id]
    );
    res.json(mapRowToSubmission(updated));
  } catch (error) {
    next(error);
  }
});

app.delete("/api/submissions/:id", requireRole(["faculty", "admin"]), async function (req, res, next) {
  try {
    const row = await getOne("SELECT * FROM submissions WHERE id = ?", [req.params.id]);
    if (!row) {
      res.status(404).json({ message: "Submission not found." });
      return;
    }

    if (!canAccessSubject(req.currentUser, row.subject)) {
      res.status(403).json({ message: "You do not have access to this subject." });
      return;
    }

    const deleted = await deleteSubmissionById(req.params.id);
    res.json({ message: "Submission deleted successfully.", submission: deleted });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/experiments/:id/deadline", requireRole(["faculty", "admin"]), async function (req, res, next) {
  try {
    const deadline = String(req.body.deadline || "").trim();
    if (!deadline) {
      res.status(400).json({ message: "Deadline is required." });
      return;
    }

    if (Number.isNaN(Date.parse(deadline))) {
      res.status(400).json({ message: "Please provide a valid deadline date." });
      return;
    }

    const experiment = await getOne(
      "SELECT id, subject, experiment_no, title, deadline, instructions FROM experiments WHERE id = ?",
      [req.params.id]
    );

    if (!experiment) {
      res.status(404).json({ message: "Experiment not found." });
      return;
    }

    if (!canAccessSubject(req.currentUser, experiment.subject)) {
      res.status(403).json({ message: "You do not have access to this subject." });
      return;
    }

    await execute("UPDATE experiments SET deadline = ? WHERE id = ?", [toDbDateTime(deadline), req.params.id]);
    await refreshStatusesForExperiment(experiment.subject, experiment.experiment_no, deadline);

    const updated = await getOne(
      "SELECT id, subject, experiment_no, title, deadline, instructions FROM experiments WHERE id = ?",
      [req.params.id]
    );

    res.json({
      message: "Deadline updated successfully.",
      experiment: mapRowToExperiment(updated)
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/admin/experiments", requireRole(["admin"]), async function (req, res, next) {
  try {
    const subject = String(req.body.subject || "").trim();
    const experimentNo = String(req.body.experimentNo || "").trim();
    const title = String(req.body.title || "").trim();
    const deadline = String(req.body.deadline || "").trim();
    const instructions = String(req.body.instructions || "").trim();

    if (!subject || !experimentNo || !title || !deadline) {
      res.status(400).json({ message: "Subject, experiment number, title, and deadline are required." });
      return;
    }

    if (Number.isNaN(Date.parse(deadline))) {
      res.status(400).json({ message: "Please provide a valid deadline date." });
      return;
    }

    const existingSubject = await getOne(
      "SELECT id, name FROM subjects WHERE name = ?",
      [subject]
    );

    if (!existingSubject) {
      res.status(400).json({ message: "Please choose a subject from the subject list first." });
      return;
    }

    const existingExperiment = await getOne(
      "SELECT id FROM experiments WHERE subject = ? AND experiment_no = ?",
      [subject, experimentNo]
    );

    if (existingExperiment) {
      res.status(409).json({ message: "This subject and experiment number already exists." });
      return;
    }

    const experiment = {
      id: "exp-" + Date.now(),
      subject: subject,
      experimentNo: experimentNo,
      title: title,
      deadline: deadline,
      instructions: instructions
    };

    await execute(
      `INSERT INTO experiments (id, subject, experiment_no, title, deadline, instructions)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        experiment.id,
        experiment.subject,
        experiment.experimentNo,
        experiment.title,
        toDbDateTime(experiment.deadline),
        experiment.instructions
      ]
    );

    res.status(201).json({ experiment: experiment });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/admin/experiments/:id", requireRole(["admin"]), async function (req, res, next) {
  try {
    const experiment = await getOne("SELECT id FROM experiments WHERE id = ?", [req.params.id]);
    if (!experiment) {
      res.status(404).json({ message: "Experiment not found." });
      return;
    }

    await execute("DELETE FROM experiments WHERE id = ?", [req.params.id]);
    res.json({ message: "Experiment deleted successfully." });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/admin/users/:id/subjects", requireRole(["admin"]), async function (req, res, next) {
  try {
    const row = await getOne(
      "SELECT id, username, role, display_name, assigned_subjects FROM users WHERE id = ?",
      [req.params.id]
    );

    if (!row) {
      res.status(404).json({ message: "User not found." });
      return;
    }

    if (row.role !== "faculty") {
      res.status(400).json({ message: "Subjects can only be assigned to faculty accounts." });
      return;
    }

    const availableSubjects = (await listSubjects()).map(function (item) {
      return item.name;
    });

    const requestedSubjects = Array.isArray(req.body.subjects) ? req.body.subjects : [];
    const normalizedSubjects = requestedSubjects.map(function (item) {
      return String(item || "").trim();
    }).filter(Boolean);
    const invalidSubjects = normalizedSubjects.filter(function (item) {
      return availableSubjects.indexOf(item) === -1;
    });

    if (invalidSubjects.length > 0) {
      res.status(400).json({ message: "One or more selected subjects are invalid." });
      return;
    }

    await execute(
      "UPDATE users SET assigned_subjects = ? WHERE id = ?",
      [serializeAssignedSubjects(normalizedSubjects), req.params.id]
    );

    const updated = await getOne(
      "SELECT id, username, role, display_name, assigned_subjects FROM users WHERE id = ?",
      [req.params.id]
    );

    res.json({
      message: "Faculty subject access updated successfully.",
      user: mapUserRow(updated)
    });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/admin/users/:id", requireRole(["admin"]), async function (req, res, next) {
  try {
    const row = await getOne(
      "SELECT id, username, role, display_name, assigned_subjects FROM users WHERE id = ?",
      [req.params.id]
    );

    if (!row) {
      res.status(404).json({ message: "User not found." });
      return;
    }

    if (row.role === "admin") {
      res.status(403).json({ message: "Admin accounts cannot be removed from this panel." });
      return;
    }

    const deletedUser = await deleteUserById(req.params.id);
    res.json({
      message: "Account deleted permanently.",
      user: deletedUser
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/admin/overview", requireRole(["admin"]), async function (_req, res, next) {
  try {
    const submissions = await listSubmissions();
    const subjects = await listSubjects();
    const experiments = await query(
      `SELECT id, subject, experiment_no, title, deadline, instructions
       FROM experiments
       ORDER BY subject ASC, experiment_no ASC`
    );
    const registeredUsers = (await query(
      "SELECT id, username, role, display_name, assigned_subjects FROM users ORDER BY role ASC, username ASC"
    )).map(mapUserRow);

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(startOfToday);
    startOfWeek.setDate(startOfWeek.getDate() - 6);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const allUsers = registeredUsers.map(function (user) {
      if (user.role !== "student") {
        return {
          id: user.id,
          username: user.username,
          role: user.role,
          displayName: user.displayName,
          assignedSubjects: user.assignedSubjects,
          status: "Active",
          submissionCount: 0,
          lastSubmissionAt: null
        };
      }

      const studentSubmissions = submissions.filter(function (submission) {
        return submission.rollNo === normalizeUsernameForRole("student", user.username);
      });
      const lastSubmission = studentSubmissions[0] || null;
      const hasLateSubmission = studentSubmissions.some(function (submission) {
        return submission.status === "Late";
      });

      return {
        id: user.id,
        username: user.username,
        role: user.role,
        displayName: user.displayName,
        assignedSubjects: [],
        status: studentSubmissions.length === 0
          ? "New"
          : (hasLateSubmission ? "Attention" : "Active"),
        submissionCount: studentSubmissions.length,
        lastSubmissionAt: lastSubmission ? lastSubmission.submittedAt : null
      };
    });

    const studentUsers = allUsers.filter(function (user) {
      return user.role === "student";
    });
    const submissionsToday = submissions.filter(function (item) {
      return new Date(item.submittedAt) >= startOfToday;
    });
    const submissionsWeek = submissions.filter(function (item) {
      return new Date(item.submittedAt) >= startOfWeek;
    });
    const submissionsMonth = submissions.filter(function (item) {
      return new Date(item.submittedAt) >= startOfMonth;
    });
    const pendingApprovals = submissions.filter(function (item) {
      return item.status === "Submitted" || item.status === "Under Review";
    });
    const lateSubmissions = submissions.filter(function (item) {
      return item.status === "Late";
    });
    const activeStreakUsers = studentUsers.filter(function (user) {
      return user.submissionCount >= 1 && user.status !== "Attention";
    });

    const stats = {
      totalUsers: allUsers.length,
      totalStudents: studentUsers.length,
      totalFaculty: allUsers.filter(function (user) { return user.role === "faculty"; }).length,
      totalStaff: allUsers.filter(function (user) { return user.role !== "student"; }).length,
      totalSubmissions: submissions.length,
      submissionsToday: submissionsToday.length,
      submissionsWeek: submissionsWeek.length,
      submissionsMonth: submissionsMonth.length,
      pendingApprovals: pendingApprovals.length,
      lateSubmissions: lateSubmissions.length,
      activeStreakUsers: activeStreakUsers.length,
      evaluatedCount: submissions.filter(function (item) { return item.status === "Evaluated"; }).length
    };

    res.json({
      stats,
      users: allUsers,
      subjects,
      experiments: experiments.map(mapRowToExperiment),
      submissions,
      availableSubjects: subjects.map(function (subject) {
        return subject.name;
      })
    });
  } catch (error) {
    next(error);
  }
});

app.use(function (error, _req, res, _next) {
  if (error instanceof multer.MulterError || error.message) {
    res.status(400).json({ message: error.message });
    return;
  }

  res.status(500).json({ message: "Unexpected server error." });
});

initializeDatabase()
  .then(function () {
    app.listen(PORT, function () {
      console.log(`Server running at http://localhost:${PORT}`);
    });
  })
  .catch(function (error) {
    console.error("Failed to initialize database:", error.message);
    process.exit(1);
  });



