/* Admin submission management page behavior. */
(function () {
  const {
    fetchAdminOverview,
    deleteSubmission,
    updateSubmissionReupload,
    downloadSubmissionExport,
    canOpenInline,
    canDownloadFile,
    getStatusBadgeHTML,
    getPlagiarismBadgeHTML
  } = window.AppStore;

  const adminSubmissionsBody = document.getElementById("adminSubmissionsBody");
  const adminBanner = document.getElementById("adminBanner");
  const adminExportBtn = document.getElementById("adminExportBtn");

  let cachedSubmissions = [];

  function renderSubmissions(submissions) {
    if (submissions.length === 0) {
      adminSubmissionsBody.innerHTML = "<tr><td colspan=\"8\">No submissions found.</td></tr>";
      return;
    }

    adminSubmissionsBody.innerHTML = submissions.map(function (submission) {
      const fileCell = canOpenInline(submission)
        ? "<a class=\"inline-file-link\" href=\"" + submission.fileUrl + "\" target=\"_blank\" rel=\"noopener noreferrer\">Open PDF</a>"
        : (canDownloadFile(submission)
          ? "<a class=\"inline-file-link\" href=\"" + submission.fileUrl + "\" target=\"_blank\" rel=\"noopener noreferrer\" download=\"" + submission.fileName + "\">Download</a>"
          : "<span class=\"file-missing-text\">No file stored</span>");

      return [
        "<tr>",
        "<td>" + submission.studentName + "</td>",
        "<td>" + submission.rollNo + "</td>",
        "<td>" + submission.subject + " / Exp " + submission.experimentNo + "</td>",
        "<td>" + fileCell + "</td>",
        "<td>" + getPlagiarismBadgeHTML(submission) + "</td>",
        "<td>" + getStatusBadgeHTML(submission.status) + "</td>",
        "<td><span class=\"role-pill\">" + (submission.reuploadAllowed ? "Allowed" : "Locked") + "</span></td>",
        "<td><div class=\"table-action-row\"><button type=\"button\" class=\"ghost-btn admin-reupload-btn\" data-id=\"" + submission.id + "\">" + (submission.reuploadAllowed ? "Lock Reupload" : "Allow Reupload") + "</button><button type=\"button\" class=\"danger-btn admin-delete-btn\" data-id=\"" + submission.id + "\">Delete</button></div></td>",
        "</tr>"
      ].join("");
    }).join("");

    Array.prototype.forEach.call(document.querySelectorAll(".admin-reupload-btn"), function (button) {
      button.addEventListener("click", async function () {
        const submissionId = button.getAttribute("data-id");
        const submission = cachedSubmissions.find(function (item) {
          return item.id === submissionId;
        });

        if (!submission) {
          return;
        }

        try {
          const updatedSubmission = await updateSubmissionReupload(submissionId, !submission.reuploadAllowed);
          adminBanner.textContent = updatedSubmission.reuploadAllowed
            ? "Reupload enabled for " + updatedSubmission.studentName + "."
            : "Reupload locked for " + updatedSubmission.studentName + ".";
          await loadSubmissionPage();
        } catch (error) {
          adminBanner.textContent = error.message || "Unable to change reupload access.";
        }
      });
    });

    Array.prototype.forEach.call(document.querySelectorAll(".admin-delete-btn"), function (button) {
      button.addEventListener("click", async function () {
        const submissionId = button.getAttribute("data-id");
        const submission = cachedSubmissions.find(function (item) {
          return item.id === submissionId;
        });

        if (!submission) {
          return;
        }

        const confirmed = window.confirm("Delete submission for " + submission.studentName + "?");
        if (!confirmed) {
          return;
        }

        try {
          const response = await deleteSubmission(submissionId);
          adminBanner.textContent = response.message;
          await loadSubmissionPage();
        } catch (error) {
          adminBanner.textContent = error.message || "Unable to delete submission.";
        }
      });
    });
  }

  async function loadSubmissionPage() {
    const overview = await fetchAdminOverview();
    cachedSubmissions = overview.submissions;
    renderSubmissions(overview.submissions);
  }

  if (adminExportBtn) {
    adminExportBtn.addEventListener("click", function () {
      adminBanner.textContent = "Preparing submission export...";
      downloadSubmissionExport();
      window.setTimeout(function () {
        adminBanner.textContent = "Export started.";
      }, 300);
    });
  }

  window.AdminShell.init({
    pageKey: "submissions",
    onReady: async function () {
      await loadSubmissionPage();
    }
  });
})();
