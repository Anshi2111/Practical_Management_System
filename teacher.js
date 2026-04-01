/* Faculty page behavior: filtered review queues, deadline control, and reupload access. */
(function () {
  const {
    fetchSession,
    logoutUser,
    fetchSubmissions,
    downloadSubmissionExport,
    fetchExperiments,
    markUnderReview,
    evaluateSubmission,
    deleteSubmission,
    updateExperimentDeadline,
    updateSubmissionReupload,
    deleteOwnAccount,
    wirePasswordModal,
    formatDateTime,
    toDateTimeLocalValue,
    getStatusBadgeHTML,
    getPlagiarismBadgeHTML,
    getPlagiarismSummary,
    getRollNumericValue,
    canOpenInline,
    canDownloadFile
  } = window.AppStore;

  let activeSubmissionId = null;
  let cachedSubmissions = [];
  let cachedExperiments = [];
  let currentFaculty = null;

  const facultyIdentity = document.getElementById("facultyIdentity");
  const facultyChangePasswordBtn = document.getElementById("facultyChangePasswordBtn");
  const facultyLogoutBtn = document.getElementById("facultyLogoutBtn");
  const facultyDeleteAccountBtn = document.getElementById("facultyDeleteAccountBtn");
  const facultyExportBtn = document.getElementById("facultyExportBtn");
  const sortBy = document.getElementById("sortBy");
  const facultySearchInput = document.getElementById("facultySearchInput");
  const facultyStatusFilter = document.getElementById("facultyStatusFilter");
  const facultyPendingBody = document.getElementById("facultyPendingBody");
  const facultyEvaluatedBody = document.getElementById("facultyEvaluatedBody");
  const facultyBanner = document.getElementById("facultyBanner");
  const evaluationModal = document.getElementById("evaluationModal");
  const closeModalBtn = document.getElementById("closeModalBtn");
  const evaluationForm = document.getElementById("evaluationForm");
  const modalStudentInfo = document.getElementById("modalStudentInfo");
  const modalFileName = document.getElementById("modalFileName");
  const plagiarismSummaryText = document.getElementById("plagiarismSummaryText");
  const openFileLink = document.getElementById("openFileLink");
  const downloadFileLink = document.getElementById("downloadFileLink");
  const fileAccessMessage = document.getElementById("fileAccessMessage");
  const submissionDeadlineInput = document.getElementById("submissionDeadlineInput");
  const reuploadStateText = document.getElementById("reuploadStateText");
  const saveDeadlineBtn = document.getElementById("saveDeadlineBtn");
  const toggleReuploadBtn = document.getElementById("toggleReuploadBtn");
  const permissionMessage = document.getElementById("permissionMessage");
  const criterion1 = document.getElementById("criterion1");
  const criterion2 = document.getElementById("criterion2");
  const criterion3 = document.getElementById("criterion3");
  const totalMarks = document.getElementById("totalMarks");
  const facultyRemarks = document.getElementById("facultyRemarks");
  const evaluationMessage = document.getElementById("evaluationMessage");
  const lockMessage = document.getElementById("lockMessage");
  const saveMarksBtn = document.getElementById("saveMarksBtn");
  const deleteSubmissionBtn = document.getElementById("deleteSubmissionBtn");
  const facultyPasswordModal = document.getElementById("facultyPasswordModal");
  const closeFacultyPasswordModalBtn = document.getElementById("closeFacultyPasswordModalBtn");
  const facultyPasswordForm = document.getElementById("facultyPasswordForm");
  const facultyCurrentPasswordInput = document.getElementById("facultyCurrentPasswordInput");
  const facultyNewPasswordInput = document.getElementById("facultyNewPasswordInput");
  const facultyConfirmPasswordInput = document.getElementById("facultyConfirmPasswordInput");
  const facultyPasswordMessage = document.getElementById("facultyPasswordMessage");

  function redirectToLogin() {
    window.location.href = "login.html";
  }

  function getFilteredSubmissions() {
    const searchValue = facultySearchInput.value.trim().toLowerCase();
    const statusValue = facultyStatusFilter.value;
    const submissions = cachedSubmissions.filter(function (submission) {
      const matchesSearch = !searchValue || submission.studentName.toLowerCase().indexOf(searchValue) !== -1;
      const matchesStatus = statusValue === "all" || submission.status === statusValue;
      return matchesSearch && matchesStatus;
    });

    if (sortBy.value === "rollAsc") {
      submissions.sort(function (a, b) {
        return getRollNumericValue(a.rollNo) - getRollNumericValue(b.rollNo);
      });
    } else if (sortBy.value === "rollDesc") {
      submissions.sort(function (a, b) {
        return getRollNumericValue(b.rollNo) - getRollNumericValue(a.rollNo);
      });
    } else if (sortBy.value === "timeNewest") {
      submissions.sort(function (a, b) {
        return new Date(b.submittedAt) - new Date(a.submittedAt);
      });
    } else {
      submissions.sort(function (a, b) {
        return new Date(a.submittedAt) - new Date(b.submittedAt);
      });
    }

    return submissions;
  }

  function getSubmissionById(submissionId) {
    return cachedSubmissions.find(function (item) {
      return item.id === submissionId;
    }) || null;
  }

  function getExperimentForSubmission(submission) {
    return cachedExperiments.find(function (experiment) {
      return experiment.subject === submission.subject && experiment.experimentNo === submission.experimentNo;
    }) || null;
  }

  function renderTableRows(targetBody, submissions, emptyMessage) {
    if (submissions.length === 0) {
      targetBody.innerHTML = "<tr><td colspan=\"9\">" + emptyMessage + "</td></tr>";
      return;
    }

    targetBody.innerHTML = submissions.map(function (submission) {
      const buttonLabel = submission.locked ? "View" : "Evaluate";
      const rowClass = submission.status === "Late" ? " class=\"late-row\"" : "";
      const fileCell = canOpenInline(submission)
        ? "<a class=\"inline-file-link\" href=\"" + submission.fileUrl + "\" target=\"_blank\" rel=\"noopener noreferrer\">Open PDF</a>"
        : (canDownloadFile(submission)
          ? "<a class=\"inline-file-link\" href=\"" + submission.fileUrl + "\" target=\"_blank\" rel=\"noopener noreferrer\" download=\"" + submission.fileName + "\">Download</a>"
          : "<span class=\"file-missing-text\">No file stored</span>");

      return [
        "<tr" + rowClass + ">",
        "<td>" + submission.studentName + "</td>",
        "<td>" + submission.rollNo + "</td>",
        "<td>" + submission.subject + "</td>",
        "<td>" + submission.experimentNo + "</td>",
        "<td>" + fileCell + "</td>",
        "<td>" + getPlagiarismBadgeHTML(submission) + "</td>",
        "<td>" + formatDateTime(submission.submittedAt) + "</td>",
        "<td>" + getStatusBadgeHTML(submission.status) + "</td>",
        "<td><button type=\"button\" class=\"table-btn\" data-id=\"" + submission.id + "\">" + buttonLabel + "</button></td>",
        "</tr>"
      ].join("");
    }).join("");
  }

  function bindOpenButtons() {
    Array.prototype.forEach.call(document.querySelectorAll(".table-btn"), function (button) {
      button.addEventListener("click", function () {
        openEvaluationModal(button.getAttribute("data-id"));
      });
    });
  }

  function renderFacultyTables() {
    const submissions = getFilteredSubmissions();
    const pendingSubmissions = submissions.filter(function (submission) {
      return submission.status !== "Evaluated";
    });
    const evaluatedSubmissions = submissions.filter(function (submission) {
      return submission.status === "Evaluated";
    });

    renderTableRows(facultyPendingBody, pendingSubmissions, "No unchecked submissions match the current filters.");
    renderTableRows(facultyEvaluatedBody, evaluatedSubmissions, "No evaluated submissions match the current filters.");
    bindOpenButtons();
  }

  function setModalOpen(isOpen) {
    if (isOpen) {
      evaluationModal.classList.add("show");
      evaluationModal.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";
      return;
    }

    evaluationModal.classList.remove("show");
    evaluationModal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  function setFieldsLocked(isLocked) {
    criterion1.readOnly = isLocked;
    criterion2.readOnly = isLocked;
    criterion3.readOnly = isLocked;
    facultyRemarks.readOnly = isLocked;
    saveMarksBtn.disabled = isLocked;
    lockMessage.classList.toggle("hidden", !isLocked);
  }

  function calculateTotal() {
    const c1 = Number(criterion1.value) || 0;
    const c2 = Number(criterion2.value) || 0;
    const c3 = Number(criterion3.value) || 0;
    totalMarks.value = c1 + c2 + c3;
  }

  function closeEvaluationModal() {
    activeSubmissionId = null;
    permissionMessage.textContent = "";
    evaluationMessage.textContent = "";
    setModalOpen(false);
  }

  function renderFileAccess(submission) {
    const hasDownload = canDownloadFile(submission);
    const hasInlineOpen = canOpenInline(submission);

    openFileLink.classList.toggle("hidden", !hasInlineOpen);
    downloadFileLink.classList.toggle("hidden", !hasDownload);

    openFileLink.href = hasInlineOpen ? submission.fileUrl : "#";
    downloadFileLink.href = hasDownload ? submission.fileUrl : "#";
    downloadFileLink.setAttribute("download", submission ? submission.fileName : "");

    if (hasInlineOpen) {
      fileAccessMessage.textContent = "Faculty can open uploaded PDFs in a new tab.";
      return;
    }

    if (hasDownload) {
      fileAccessMessage.textContent = "This file type cannot open inline here, but it can be downloaded.";
      return;
    }

    fileAccessMessage.textContent = "This submission has no stored file on the server.";
  }

  function renderPermissionControls(submission) {
    const experiment = getExperimentForSubmission(submission);

    if (experiment) {
      submissionDeadlineInput.value = toDateTimeLocalValue(experiment.deadline);
      submissionDeadlineInput.disabled = false;
      saveDeadlineBtn.disabled = false;
    } else {
      submissionDeadlineInput.value = "";
      submissionDeadlineInput.disabled = true;
      saveDeadlineBtn.disabled = true;
    }

    reuploadStateText.value = submission.reuploadAllowed ? "Allowed" : "Locked";
    toggleReuploadBtn.textContent = submission.reuploadAllowed ? "Lock Reupload" : "Allow Reupload";
  }

  async function refreshDashboardData() {
    const payload = await Promise.all([fetchSubmissions(), fetchExperiments()]);
    cachedSubmissions = payload[0];
    cachedExperiments = payload[1];

    if (currentFaculty && currentFaculty.assignedSubjects.length === 0) {
      facultyBanner.textContent = "No subjects are assigned to this faculty account yet. Ask the admin to allocate subjects.";
    } else {
      facultyBanner.textContent = "";
    }

    renderFacultyTables();
  }

  async function openEvaluationModal(submissionId) {
    try {
      const currentSubmission = getSubmissionById(submissionId);
      if (!currentSubmission) {
        return;
      }

      if ((currentSubmission.status === "Submitted" || currentSubmission.status === "Late") && !currentSubmission.locked) {
        await markUnderReview(submissionId);
        await refreshDashboardData();
      }

      const submission = getSubmissionById(submissionId);
      if (!submission) {
        return;
      }

      activeSubmissionId = submissionId;
      modalStudentInfo.textContent = submission.studentName
        + " (" + submission.rollNo + ") | " + submission.subject + " | Experiment " + submission.experimentNo;
      modalFileName.textContent = submission.fileName;
      plagiarismSummaryText.textContent = getPlagiarismSummary(submission);
      permissionMessage.textContent = "";
      evaluationMessage.textContent = "";
      renderFileAccess(submission);
      renderPermissionControls(submission);

      if (submission.marks) {
        criterion1.value = submission.marks.c1;
        criterion2.value = submission.marks.c2;
        criterion3.value = submission.marks.c3;
        totalMarks.value = submission.marks.total;
        facultyRemarks.value = submission.remarks || "";
      } else {
        evaluationForm.reset();
        totalMarks.value = 0;
        facultyRemarks.value = "";
        renderPermissionControls(submission);
      }

      setFieldsLocked(submission.locked);
      setModalOpen(true);
    } catch (error) {
      facultyBanner.textContent = error.message || "Unable to open the evaluation panel.";
    }
  }

  closeModalBtn.addEventListener("click", closeEvaluationModal);

  evaluationModal.addEventListener("click", function (event) {
    if (event.target === evaluationModal) {
      closeEvaluationModal();
    }
  });

  criterion1.addEventListener("input", calculateTotal);
  criterion2.addEventListener("input", calculateTotal);
  criterion3.addEventListener("input", calculateTotal);

  saveDeadlineBtn.addEventListener("click", async function () {
    const submission = getSubmissionById(activeSubmissionId);
    const experiment = submission ? getExperimentForSubmission(submission) : null;

    if (!submission || !experiment) {
      permissionMessage.textContent = "Experiment details are not available for this submission.";
      return;
    }

    if (!submissionDeadlineInput.value) {
      permissionMessage.textContent = "Please choose a valid deadline.";
      return;
    }

    try {
      const response = await updateExperimentDeadline(experiment.id, submissionDeadlineInput.value);
      permissionMessage.textContent = response.message;
      await refreshDashboardData();
      renderPermissionControls(getSubmissionById(activeSubmissionId));
    } catch (error) {
      permissionMessage.textContent = error.message || "Unable to update the deadline.";
    }
  });

  toggleReuploadBtn.addEventListener("click", async function () {
    const submission = getSubmissionById(activeSubmissionId);
    if (!submission) {
      return;
    }

    try {
      const updatedSubmission = await updateSubmissionReupload(activeSubmissionId, !submission.reuploadAllowed);
      permissionMessage.textContent = updatedSubmission.reuploadAllowed
        ? "Student can now reupload this experiment."
        : "Reupload has been locked again.";
      await refreshDashboardData();
      renderPermissionControls(getSubmissionById(activeSubmissionId));
    } catch (error) {
      permissionMessage.textContent = error.message || "Unable to change reupload access.";
    }
  });

  evaluationForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    evaluationMessage.textContent = "";

    const submission = getSubmissionById(activeSubmissionId);
    if (!submission) {
      return;
    }

    if (submission.locked) {
      evaluationMessage.textContent = "Marks locked after submission";
      return;
    }

    const c1 = Number(criterion1.value);
    const c2 = Number(criterion2.value);
    const c3 = Number(criterion3.value);
    const values = [c1, c2, c3];

    const hasInvalidValue = values.some(function (value) {
      return !Number.isFinite(value) || value < 0 || value > 5;
    });

    if (hasInvalidValue) {
      evaluationMessage.textContent = "Each criterion must be a number from 0 to 5.";
      return;
    }

    try {
      await evaluateSubmission(activeSubmissionId, {
        c1: c1,
        c2: c2,
        c3: c3,
        remarks: facultyRemarks.value.trim()
      });

      facultyBanner.textContent = "Marks saved successfully.";
      await refreshDashboardData();
      closeEvaluationModal();
    } catch (error) {
      evaluationMessage.textContent = error.message || "Unable to save marks.";
    }
  });

  deleteSubmissionBtn.addEventListener("click", async function () {
    const submission = getSubmissionById(activeSubmissionId);
    if (!submission) {
      return;
    }

    const confirmed = window.confirm("Delete submission for " + submission.studentName + "?");
    if (!confirmed) {
      return;
    }

    try {
      const response = await deleteSubmission(activeSubmissionId);
      facultyBanner.textContent = response.message;
      await refreshDashboardData();
      closeEvaluationModal();
    } catch (error) {
      evaluationMessage.textContent = error.message || "Unable to delete submission.";
    }
  });

  sortBy.addEventListener("change", renderFacultyTables);
  facultySearchInput.addEventListener("input", renderFacultyTables);
  facultyStatusFilter.addEventListener("change", renderFacultyTables);

  if (facultyExportBtn) {
    facultyExportBtn.addEventListener("click", function () {
      facultyBanner.textContent = "Preparing submission export...";
      downloadSubmissionExport();
      window.setTimeout(function () {
        facultyBanner.textContent = "Export started.";
      }, 300);
    });
  }

  facultyDeleteAccountBtn.addEventListener("click", async function () {
    const confirmed = window.confirm("Delete your faculty account permanently?");
    if (!confirmed) {
      return;
    }

    try {
      const response = await deleteOwnAccount();
      facultyBanner.textContent = response.message;
      redirectToLogin();
    } catch (error) {
      facultyBanner.textContent = error.message || "Unable to delete the faculty account.";
    }
  });

  wirePasswordModal({
    openButton: facultyChangePasswordBtn,
    closeButton: closeFacultyPasswordModalBtn,
    modal: facultyPasswordModal,
    form: facultyPasswordForm,
    currentPasswordInput: facultyCurrentPasswordInput,
    newPasswordInput: facultyNewPasswordInput,
    confirmPasswordInput: facultyConfirmPasswordInput,
    messageElement: facultyPasswordMessage,
    afterSuccess: function (response) {
      facultyBanner.textContent = response.message;
    }
  });

  facultyLogoutBtn.addEventListener("click", async function () {
    try {
      await logoutUser();
    } finally {
      redirectToLogin();
    }
  });

  fetchSession()
    .then(function (payload) {
      if (!payload.user || payload.user.role !== "faculty") {
        redirectToLogin();
        return;
      }

      currentFaculty = payload.user;
      const subjectLabel = currentFaculty.assignedSubjects.length > 0
        ? currentFaculty.assignedSubjects.join(", ")
        : "No subjects assigned";
      facultyIdentity.textContent = payload.user.displayName + " (" + payload.user.username + ") | Subjects: " + subjectLabel;
      return refreshDashboardData();
    })
    .catch(function () {
      redirectToLogin();
    });
})();
