# Practical Management System

A Node.js and Express web app for managing practical or experiment submissions in a college workflow.

It includes:
- student report uploads
- faculty review and evaluation
- admin management for users, subjects, and experiments
- Excel export for submissions
- a built-in similarity check for reports submitted in the same subject and experiment

## Tech Stack

- Node.js
- Express
- MySQL with SQLite fallback
- Multer for file uploads
- XLSX for export
- Plain HTML, CSS, and JavaScript frontend

## Features

- Student login and report submission
- Faculty dashboard for reviewing and marking submissions
- Admin dashboard for experiments, subjects, access control, and user management
- Reupload control for incorrect submissions
- Deadline management per experiment
- Submission export to Excel
- Similarity check to compare reports within the same experiment group

## Similarity Check

This project uses a local similarity check, not an internet-wide plagiarism engine.

What it does:
- extracts text from uploaded `.docx` and text-based `.pdf` files
- normalizes the text
- compares the report with other submissions from the same subject and experiment
- stores a similarity score and the closest matching submission

What it does not do:
- search Google or external websites
- replace manual faculty review
- reliably read scanned image PDFs

The score should be treated as a review signal only.

## Default Accounts

These seeded accounts are available by default:

- Admin
  Username: `admin`
  Password: `admin123`
- Faculty
  Username: `faculty`
  Password: `faculty123`

Students can register from the app.

## Project Structure

```text
.
|-- admin*.html / admin*.js
|-- login.html / login.js
|-- student.html / student.js
|-- teacher.html / teacher.js
|-- shared.js
|-- server.js
|-- schema.sql
|-- scripts/
|-- uploads/
|-- data/
```

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Create your environment file

Copy `.env.example` to `.env` and update values if needed.

Example:

```env
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=
MYSQL_DATABASE=experiment_submission_system
PORT=3000
```

### 3. Start the app

```bash
npm start
```

Then open:

```text
http://localhost:3000
```

## Database Behavior

The app tries to use MySQL first.

If MySQL is not available, it falls back to a local SQLite database stored under `data/`.

## Available Scripts

```bash
npm start
npm run dev
npm run migrate:mysql
```

## Notes

- Uploaded files are stored in `uploads/`
- Local SQLite data is stored in `data/`
- These folders are ignored in git by default
- `.env` is also ignored and should not be committed

## GitHub

Repository:

`https://github.com/Anshi2111/Practical_Management_System`
