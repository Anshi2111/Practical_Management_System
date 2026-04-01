/* Student page behavior: authenticated submission flow and marks view. */
(function () {
  const {
    fetchSession,
    logoutUser,
    fetchStudentSubmissions,
    fetchStudentNotifications,
    fetchExperiments,
    createSubmission,
    markStudentNotificationsRead,
    wirePasswordModal,
    formatDateTime,
    isAllowedFile,
    getStatusBadgeHTML
  } = window.AppStore;

  const studentIdentity = document.getElementById("studentIdentity");
  const studentChangePasswordBtn = document.getElementById("studentChangePasswordBtn");
  const studentLogoutBtn = document.getElementById("studentLogoutBtn");
  const studentForm = document.getElementById("studentForm");
  const subjectSelect = document.getElementById("subjectSelect");
  const experimentSelect = document.getElementById("experimentSelect");
  const experimentDetailsText = document.getElementById("experimentDetailsText");
  const fileInput = document.getElementById("fileInput");
  const submitBtn = document.getElementById("submitBtn");
  const studentFormMessage = document.getElementById("studentFormMessage");
  const resubmissionText = document.getElementById("resubmissionText");
  const confirmStudent = document.getElementById("confirmStudent");
  const confirmFile = document.getElementById("confirmFile");
  const confirmTime = document.getElementById("confirmTime");
  const confirmStatus = document.getElementById("confirmStatus");
  const mark1 = document.getElementById("mark1");
  const mark2 = document.getElementById("mark2");
  const mark3 = document.getElementById("mark3");
  const markTotal = document.getElementById("markTotal");
  const studentRemarks = document.getElementById("studentRemarks");
  const notificationSummary = document.getElementById("notificationSummary");
  const studentNotificationsList = document.getElementById("studentNotificationsList");
  const markNotificationsReadBtn = document.getElementById("markNotificationsReadBtn");
  const studentPasswordModal = document.getElementById("studentPasswordModal");
  const closeStudentPasswordModalBtn = document.getElementById("closeStudentPasswordModalBtn");
  const studentPasswordForm = document.getElementById("studentPasswordForm");
  const studentCurrentPasswordInput = document.getElementById("studentCurrentPasswordInput");
  const studentNewPasswordInput = document.getElementById("studentNewPasswordInput");
  const studentConfirmPasswordInput = document.getElementById("studentConfirmPasswordInput");
  const studentPasswordMessage = document.getElementById("studentPasswordMessage");

  let activeStudent = null;
  let experiments = [];
  let studentSubmissions = [];
  let studentNotifications = [];

  function redirectToLogin() {
    window.location.href = "login.html";
  }

  function setUploadControlsDisabled(isDisabled) {
    fileInput.disabled = isDisabled;
    submitBtn.disabled = isDisabled;
  }

  function renderPendingMarks() {
    mark1.textContent = "Pending";
    mark2.textContent = "Pending";
    mark3.textContent = "Pending";
    markTotal.textContent = "Pending";
    studentRemarks.textContent = "Pending";
  }

  function renderNotifications() {
    const unreadCount = studentNotifications.filter(function (notification) {
      return !notification.isRead;
    }).length;

    notificationSummary.textContent = unreadCount > 0
      ? unreadCount + " new notification" + (unreadCount === 1 ? "" : "s") + " about your submissions."
      : "No new alerts right now.";
    markNotificationsReadBtn.disabled = unreadCount === 0;

    if (studentNotifications.length === 0) {
      studentNotificationsList.innerHTML = "<article class=\"notification-item\"><h3>No notifications yet</h3><p>Your evaluated marks and submission updates will appear here.</p></article>";
      return;
    }

    studentNotificationsList.innerHTML = studentNotifications.map(function (notification) {
      const unreadClass = notification.isRead ? "" : " unread";
      return [
        "<article class=\"notification-item" + unreadClass + "\">",
        "<div class=\"notification-item-head\">",
        "<h3>" + notification.title + "</h3>",
        "<span>" + formatDateTime(notification.createdAt) + "</span>",
        "</div>",
        "<p>" + notification.message + "</p>",
        "</article>"
      ].join("");
    }).join("");
  }

  function getSelectedSubmission() {
    if (!activeStudent || !subjectSelect.value || !experimentSelect.value) {
      return null;
    }

    return studentSubmissions.find(function (submission) {
      return submission.rollNo === activeStudent.username
        && submission.subject === subjectSelect.value
        && submission.experimentNo === experimentSelect.value;
    }) || null;
  }

  function renderExperimentDetails() {
    const experiment = experiments.find(function (item) {
      return item.subject === subjectSelect.value && item.experimentNo === experimentSelect.value;
    });

    if (!experiment) {
      experimentDetailsText.textContent = "Admin-added experiment details will appear here.";
      return;
    }

    experimentDetailsText.textContent = experiment.title
      + " | Deadline: " + formatDateTime(experiment.deadline)
      + (experiment.instructions ? " | " + experiment.instructions : "");
  }

  function renderSubjectOptions() {
    const subjects = Array.from(new Set(experiments.map(function (item) {
      return item.subject;
    })));

    subjectSelect.innerHTML = ["<option value=\"\">Select Subject</option>"].concat(
      subjects.map(function (subject) {
        return "<option value=\"" + subject + "\">" + subject + "</option>";
      })
    ).join("");
  }

  function renderExperimentOptions() {
    const selectedSubject = subjectSelect.value;
    const currentExperimentNo = experimentSelect.value;
    const filteredExperiments = experiments.filter(function (item) {
      return item.subject === selectedSubject;
    });

    experimentSelect.innerHTML = ["<option value=\"\">Select Experiment</option>"].concat(
      filteredExperiments.map(function (item) {
        return "<option value=\"" + item.experimentNo + "\">Experiment " + item.experimentNo + "</option>";
      })
    ).join("");

    if (filteredExperiments.some(function (item) {
      return item.experimentNo === currentExperimentNo;
    })) {
      experimentSelect.value = currentExperimentNo;
    }
  }

  function renderSelectedSubmissionState() {
    confirmStudent.textContent = activeStudent
      ? activeStudent.displayName + " (" + activeStudent.username + ")"
      : "-";

    const selectedSubmission = getSelectedSubmission();

    if (!subjectSelect.value || !experimentSelect.value) {
      confirmFile.textContent = "Select subject and experiment";
      confirmTime.textContent = "-";
      confirmStatus.innerHTML = getStatusBadgeHTML("Pending");
      renderPendingMarks();
      resubmissionText.classList.add("hidden");
      setUploadControlsDisabled(false);
      return;
    }

    if (!selectedSubmission) {
      confirmFile.textContent = "Not submitted";
      confirmTime.textContent = "-";
      confirmStatus.innerHTML = getStatusBadgeHTML("Pending");
      renderPendingMarks();
      resubmissionText.classList.add("hidden");
      setUploadControlsDisabled(false);
      return;
    }

    confirmFile.textContent = selectedSubmission.fileName;
    confirmTime.textContent = formatDateTime(selectedSubmission.submittedAt);
    confirmStatus.innerHTML = getStatusBadgeHTML(selectedSubmission.status);

    if (selectedSubmission.status === "Evaluated" && selectedSubmission.marks) {
      mark1.textContent = selectedSubmission.marks.c1 + " / 5";
      mark2.textContent = selectedSubmission.marks.c2 + " / 5";
      mark3.textContent = selectedSubmission.marks.c3 + " / 5";
      markTotal.textContent = selectedSubmission.marks.total + " / 15";
      studentRemarks.textContent = selectedSubmission.remarks || "No remarks available";
    } else {
      renderPendingMarks();
    }

    if (selectedSubmission.reuploadAllowed) {
      resubmissionText.textContent = "Reupload unlocked by faculty or admin. Uploading again will replace the previous file.";
      resubmissionText.classList.remove("hidden");
      setUploadControlsDisabled(false);
      return;
    }

    resubmissionText.textContent = "Reupload locked. Ask faculty or admin to enable it for this submission.";
    resubmissionText.classList.remove("hidden");
    setUploadControlsDisabled(true);
  }

  async function loadExperiments() {
    const selectedSubject = subjectSelect.value;
    const selectedExperimentNo = experimentSelect.value;

    experiments = await fetchExperiments();
    renderSubjectOptions();

    if (selectedSubject) {
      subjectSelect.value = selectedSubject;
    }

    renderExperimentOptions();

    if (selectedExperimentNo) {
      experimentSelect.value = selectedExperimentNo;
    }

    renderExperimentDetails();
  }

  async function loadStudentSubmissionsForCurrentUser() {
    studentSubmissions = await fetchStudentSubmissions();
    renderSelectedSubmissionState();
  }

  async function loadStudentNotifications() {
    studentNotifications = await fetchStudentNotifications();
    renderNotifications();
  }

  async function initializeStudentPage() {
    const payload = await fetchSession();
    if (!payload.user || payload.user.role !== "student") {
      redirectToLogin();
      return;
    }

    activeStudent = {
      username: String(payload.user.username || "").toUpperCase(),
      displayName: payload.user.displayName
    };
    studentIdentity.textContent = activeStudent.displayName + " | Roll No: " + activeStudent.username;

    await loadExperiments();
    await Promise.all([
      loadStudentSubmissionsForCurrentUser(),
      loadStudentNotifications()
    ]);
  }

  subjectSelect.addEventListener("change", function () {
    renderExperimentOptions();
    renderExperimentDetails();
    renderSelectedSubmissionState();
  });

  experimentSelect.addEventListener("change", function () {
    renderExperimentDetails();
    renderSelectedSubmissionState();
  });

  studentLogoutBtn.addEventListener("click", async function () {
    try {
      await logoutUser();
    } finally {
      redirectToLogin();
    }
  });

  studentForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    studentFormMessage.textContent = "";

    const selectedSubmission = getSelectedSubmission();

    if (!subjectSelect.value || !experimentSelect.value || fileInput.files.length === 0) {
      studentFormMessage.textContent = "Please choose subject, experiment, and file.";
      return;
    }

    if (selectedSubmission && !selectedSubmission.reuploadAllowed) {
      studentFormMessage.textContent = "This experiment already has a submission. Ask faculty or admin to unlock reupload first.";
      return;
    }

    const selectedFile = fileInput.files[0];
    if (!isAllowedFile(selectedFile.name)) {
      studentFormMessage.textContent = "Only .pdf and .docx files are allowed.";
      return;
    }

    const formData = new FormData();
    formData.append("subject", subjectSelect.value);
    formData.append("experimentNo", experimentSelect.value);
    formData.append("reportFile", selectedFile);

    submitBtn.disabled = true;

    try {
      const submission = await createSubmission(formData);
      studentFormMessage.textContent = selectedSubmission
        ? "Reupload recorded successfully. Current status: " + submission.status
        : "Submission recorded successfully. Current status: " + submission.status;
      fileInput.value = "";
      await Promise.all([
        loadStudentSubmissionsForCurrentUser(),
        loadStudentNotifications()
      ]);
    } catch (error) {
      studentFormMessage.textContent = error.message || "Unable to submit the report.";
      renderSelectedSubmissionState();
    }
  });

  markNotificationsReadBtn.addEventListener("click", async function () {
    try {
      const response = await markStudentNotificationsRead();
      notificationSummary.textContent = response.message;
      await loadStudentNotifications();
    } catch (error) {
      notificationSummary.textContent = error.message || "Unable to update notifications.";
    }
  });

  wirePasswordModal({
    openButton: studentChangePasswordBtn,
    closeButton: closeStudentPasswordModalBtn,
    modal: studentPasswordModal,
    form: studentPasswordForm,
    currentPasswordInput: studentCurrentPasswordInput,
    newPasswordInput: studentNewPasswordInput,
    confirmPasswordInput: studentConfirmPasswordInput,
    messageElement: studentPasswordMessage,
    afterSuccess: function (response) {
      studentFormMessage.textContent = response.message;
    }
  });

  initializeStudentPage().catch(function (error) {
    studentFormMessage.textContent = error.message || "Unable to load the student page.";
  });
})();
