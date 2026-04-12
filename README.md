# Practical Management System

A Node.js and Express web app for managing college practical experiment submissions. Students upload reports, faculty review and evaluate them, and admins manage users, subjects, experiments, deadlines, and access control.

## Features

- Shared login and role-based dashboards for students, faculty, and admins
- Student registration, report upload, submission history, notifications, and password changes
- Faculty review workflow with marks, remarks, locked evaluations, and reupload permission
- Admin panels for users, subject access, subjects, experiments, deadlines, and system overview
- PDF and DOCX uploads with a 10 MB file limit
- Excel export of submission records
- Local similarity scoring between reports submitted for the same subject and experiment
- MySQL support with automatic SQLite fallback for local development

## Tech Stack

- Node.js
- Express
- Express Session
- MySQL with `mysql2`
- SQLite with `sqlite3`
- Multer for uploads
- XLSX for Excel export
- Plain HTML, CSS, and JavaScript frontend

## Project Structure

```text
.
|-- index.html
|-- login.html / login.js
|-- student.html / student.js
|-- teacher.html / teacher.js
|-- admin*.html / admin*.js
|-- shared.js
|-- styles.css
|-- server.js
|-- env-loader.js
|-- schema.sql
|-- scripts/
|   `-- migrate-sqlite-to-mysql.js
|-- data/       # created locally for SQLite
`-- uploads/    # created locally for uploaded reports
```

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Optional: create a `.env` file

The app can run without a `.env` file. By default, it tries MySQL on `127.0.0.1:3306` using the database name `experiment_submission_system`. If MySQL is unavailable, it automatically uses SQLite in `data/experiment-system.sqlite`.

Create `.env` only when you want to override the defaults:

```env
PORT=3000
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=
MYSQL_DATABASE=experiment_submission_system
```

### 3. Start the server

```bash
npm start
```

Open the app at:

```text
http://localhost:3000
```

## Default Accounts

The app seeds these accounts automatically:

| Role | Username | Password |
| --- | --- | --- |
| Admin | `admin` | `admin123` |
| Faculty | `faculty` | `faculty123` |

Students can create their own accounts from the login page.

## Database

The server initializes the required tables on startup.

MySQL behavior:

- The app creates the configured database if it does not exist.
- Tables are created automatically.
- Default users, subjects, and experiments are seeded.
- You can also run `schema.sql` manually in a MySQL client if you want to inspect or reset the schema yourself.

SQLite behavior:

- If MySQL connection fails, the app falls back to SQLite.
- SQLite data is stored in `data/experiment-system.sqlite`.
- The `data/` folder is ignored by git.

To migrate local SQLite data into MySQL:

```bash
npm run migrate:mysql
```

## Available Scripts

```bash
npm start          # start the app
npm run dev        # start the app, same as npm start
npm run migrate:mysql
npm test           # placeholder; no tests configured yet
```

## Main Workflows

Student:

- Register or log in from `login.html`
- Choose a subject and experiment
- Upload a `.pdf` or `.docx` report
- View submission status, marks, remarks, and notifications

Faculty:

- Log in with a faculty account
- Review submissions for assigned subjects
- Open uploaded reports
- Mark criteria from 0 to 5
- Add remarks and publish total marks out of 15
- Allow reupload when a submission needs correction
- Export submissions to Excel

Admin:

- Manage users and remove non-admin accounts
- Assign subjects to faculty accounts
- Add or remove subjects
- Add or remove experiments
- Update deadlines
- Monitor submissions and overview statistics

## Similarity Check

The similarity check is local to this project. It is not an internet-wide plagiarism detector.

What it does:

- Extracts text from uploaded `.docx` files
- Extracts basic text from text-based `.pdf` files
- Normalizes the extracted text
- Compares reports within the same subject and experiment
- Stores a similarity score and closest matching submission

What it does not do:

- Search Google, external sites, or online databases
- Reliably read scanned or image-only PDFs
- Replace manual faculty review

Treat the score as a review signal, not a final plagiarism decision.

## Uploads And Local Files

- Uploaded reports are stored in `uploads/`
- SQLite data is stored in `data/`
- `.env`, `uploads/`, `data/`, SQLite databases, logs, and dependencies are ignored by git

## Repository

```text
https://github.com/Anshi2111/Practical_Management_System
```
