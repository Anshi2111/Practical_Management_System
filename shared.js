/* Shared API and helper methods used by the app pages. */
(function () {
  async function apiRequest(url, options) {
    const response = await fetch(url, options);
    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json") ? await response.json() : null;

    if (!response.ok) {
      throw new Error(payload && payload.message ? payload.message : "Request failed.");
    }

    return payload;
  }

  function formatDateTime(isoDate) {
    return new Date(isoDate).toLocaleString();
  }

  function toDateTimeLocalValue(isoDate) {
    if (!isoDate) {
      return "";
    }

    const date = new Date(isoDate);
    const offset = date.getTimezoneOffset();
    const localDate = new Date(date.getTime() - offset * 60000);
    return localDate.toISOString().slice(0, 16);
  }

  function isAllowedFile(fileName) {
    const lowerName = fileName.toLowerCase();
    return lowerName.endsWith(".pdf") || lowerName.endsWith(".docx");
  }

  function getStatusBadgeHTML(status) {
    const classMap = {
      Pending: "pending",
      Submitted: "submitted",
      "Under Review": "review",
      Evaluated: "evaluated",
      Late: "late"
    };
    const className = classMap[status] || "pending";
    return `<span class="status-badge ${className}">${status}</span>`;
  }

  function getRollNumericValue(rollNo) {
    const matches = rollNo.match(/\d+/g);
    return matches ? Number(matches[matches.length - 1]) : Number.MAX_SAFE_INTEGER;
  }

  function canOpenInline(submission) {
    return Boolean(submission && submission.fileUrl && submission.fileName.toLowerCase().endsWith(".pdf"));
  }

  function canDownloadFile(submission) {
    return Boolean(submission && submission.fileUrl);
  }

  function getPlagiarismBadgeHTML(submission) {
    const plagiarism = submission && submission.plagiarism ? submission.plagiarism : { score: 0, level: "Clear" };
    const classMap = {
      Clear: "evaluated",
      Low: "pending",
      Medium: "review",
      High: "late"
    };
    const className = classMap[plagiarism.level] || "pending";
    return `<span class="status-badge ${className}">${plagiarism.score}% ${plagiarism.level}</span>`;
  }

  function getPlagiarismSummary(submission) {
    if (!submission || !submission.plagiarism) {
      return "No similarity analysis is available for this submission yet.";
    }

    if (!submission.plagiarism.hasExtractedText) {
      return "The report text could not be extracted cleanly, so similarity checks are limited.";
    }

    if (!submission.plagiarism.matchId) {
      return `Similarity score: ${submission.plagiarism.score}% (${submission.plagiarism.level}). No close matching submission was found in this experiment yet.`;
    }

    return `Similarity score: ${submission.plagiarism.score}% (${submission.plagiarism.level}) compared with ${submission.plagiarism.matchStudentName} (${submission.plagiarism.matchRollNo}). This is a review signal, not proof of copying.`;
  }

  async function fetchSession() {
    return apiRequest("/api/session");
  }

  async function loginUser(payload) {
    return apiRequest("/api/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });
  }

  async function registerUser(payload) {
    return apiRequest("/api/register", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });
  }

  async function logoutUser() {
    return apiRequest("/api/logout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({})
    });
  }

  async function fetchSubmissions() {
    return apiRequest("/api/submissions");
  }

  function downloadSubmissionExport() {
    window.location.href = "/api/submissions/export";
  }

  async function fetchStudentSubmissions() {
    return apiRequest("/api/student-submissions");
  }

  async function createSubmission(formData) {
    return apiRequest("/api/submissions", {
      method: "POST",
      body: formData
    });
  }

  async function markUnderReview(submissionId) {
    return apiRequest(`/api/submissions/${submissionId}/review`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({})
    });
  }

  async function evaluateSubmission(submissionId, payload) {
    return apiRequest(`/api/submissions/${submissionId}/evaluate`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });
  }

  async function deleteSubmission(submissionId) {
    return apiRequest(`/api/submissions/${submissionId}`, {
      method: "DELETE"
    });
  }

  async function fetchAdminOverview() {
    return apiRequest("/api/admin/overview");
  }

  async function createSubject(name) {
    return apiRequest("/api/admin/subjects", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ name: name })
    });
  }

  async function deleteSubject(subjectId) {
    return apiRequest(`/api/admin/subjects/${subjectId}`, {
      method: "DELETE"
    });
  }

  async function fetchExperiments() {
    return apiRequest("/api/experiments");
  }

  async function createExperiment(payload) {
    return apiRequest("/api/admin/experiments", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });
  }

  async function deleteExperiment(experimentId) {
    return apiRequest(`/api/admin/experiments/${experimentId}`, {
      method: "DELETE"
    });
  }

  async function updateExperimentDeadline(experimentId, deadline) {
    return apiRequest(`/api/experiments/${experimentId}/deadline`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ deadline: deadline })
    });
  }

  async function updateSubmissionReupload(submissionId, allowed) {
    return apiRequest(`/api/submissions/${submissionId}/reupload`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ allowed: allowed })
    });
  }

  async function updateFacultySubjects(userId, subjects) {
    return apiRequest(`/api/admin/users/${userId}/subjects`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ subjects: subjects })
    });
  }

  async function deleteManagedUser(userId) {
    return apiRequest(`/api/admin/users/${userId}`, {
      method: "DELETE"
    });
  }

  async function deleteOwnAccount() {
    return apiRequest("/api/account", {
      method: "DELETE"
    });
  }

  async function changePassword(payload) {
    return apiRequest("/api/change-password", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });
  }

  async function fetchStudentNotifications() {
    return apiRequest("/api/student-notifications");
  }

  async function markStudentNotificationsRead() {
    return apiRequest("/api/student-notifications/read-all", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({})
    });
  }

  function wirePasswordModal(options) {
    const {
      openButton,
      closeButton,
      modal,
      form,
      currentPasswordInput,
      newPasswordInput,
      confirmPasswordInput,
      messageElement,
      afterSuccess
    } = options;

    if (!openButton || !closeButton || !modal || !form || !currentPasswordInput || !newPasswordInput || !confirmPasswordInput || !messageElement) {
      return;
    }

    function setModalOpen(isOpen) {
      if (isOpen) {
        modal.classList.add("show");
        modal.setAttribute("aria-hidden", "false");
        document.body.style.overflow = "hidden";
        return;
      }

      modal.classList.remove("show");
      modal.setAttribute("aria-hidden", "true");
      document.body.style.overflow = "";
    }

    function closeModal() {
      form.reset();
      messageElement.textContent = "";
      setModalOpen(false);
    }

    openButton.addEventListener("click", function () {
      closeModal();
      setModalOpen(true);
    });

    closeButton.addEventListener("click", closeModal);

    modal.addEventListener("click", function (event) {
      if (event.target === modal) {
        closeModal();
      }
    });

    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      messageElement.textContent = "";

      const currentPassword = currentPasswordInput.value.trim();
      const newPassword = newPasswordInput.value.trim();
      const confirmPassword = confirmPasswordInput.value.trim();

      if (!currentPassword || !newPassword || !confirmPassword) {
        messageElement.textContent = "Please fill current password, new password, and confirmation.";
        return;
      }

      if (newPassword.length < 6) {
        messageElement.textContent = "New password must be at least 6 characters.";
        return;
      }

      if (newPassword !== confirmPassword) {
        messageElement.textContent = "New password and confirmation do not match.";
        return;
      }

      try {
        const response = await changePassword({
          currentPassword: currentPassword,
          newPassword: newPassword
        });
        messageElement.textContent = response.message;
        if (typeof afterSuccess === "function") {
          afterSuccess(response);
        }
        window.setTimeout(closeModal, 900);
      } catch (error) {
        messageElement.textContent = error.message || "Unable to change password.";
      }
    });
  }

  window.AppStore = {
    fetchSession,
    loginUser,
    registerUser,
    logoutUser,
    fetchSubmissions,
    downloadSubmissionExport,
    fetchStudentSubmissions,
    createSubmission,
    markUnderReview,
    evaluateSubmission,
    deleteSubmission,
    fetchAdminOverview,
    createSubject,
    deleteSubject,
    fetchExperiments,
    createExperiment,
    deleteExperiment,
    updateExperimentDeadline,
    updateSubmissionReupload,
    updateFacultySubjects,
    deleteManagedUser,
    deleteOwnAccount,
    changePassword,
    fetchStudentNotifications,
    markStudentNotificationsRead,
    wirePasswordModal,
    formatDateTime,
    toDateTimeLocalValue,
    isAllowedFile,
    getStatusBadgeHTML,
    getPlagiarismBadgeHTML,
    getPlagiarismSummary,
    getRollNumericValue,
    canOpenInline,
    canDownloadFile
  };
})();
