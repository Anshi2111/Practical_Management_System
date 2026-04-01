/* Admin subjects and faculty access page behavior. */
(function () {
  const {
    fetchAdminOverview,
    createSubject,
    deleteSubject,
    updateFacultySubjects
  } = window.AppStore;

  const subjectForm = document.getElementById("subjectForm");
  const subjectNameInput = document.getElementById("subjectNameInput");
  const subjectLibrary = document.getElementById("subjectLibrary");
  const subjectMessage = document.getElementById("subjectMessage");
  const facultySubjectForm = document.getElementById("facultySubjectForm");
  const facultySelect = document.getElementById("facultySelect");
  const facultySubjectOptions = document.getElementById("facultySubjectOptions");
  const facultySubjectMessage = document.getElementById("facultySubjectMessage");
  const adminBanner = document.getElementById("adminBanner");

  let cachedUsers = [];
  let cachedSubjects = [];

  function getFacultyUsers() {
    return cachedUsers.filter(function (user) {
      return user.role === "faculty";
    });
  }

  function getSelectedFaculty() {
    const facultyId = Number(facultySelect.value);
    return getFacultyUsers().find(function (user) {
      return Number(user.id) === facultyId;
    }) || null;
  }

  function renderSubjectLibrary(subjects) {
    if (subjects.length === 0) {
      subjectLibrary.innerHTML = "<p class=\"helper-text no-margin\">No subjects added yet. Add Physics, Chemistry, Biology, or any other lab subject here first.</p>";
      return;
    }

    subjectLibrary.innerHTML = [
      "<div class=\"subject-library-list\">",
      subjects.map(function (subject) {
        const experimentLabel = subject.experimentCount === 1 ? "1 experiment" : subject.experimentCount + " experiments";
        return [
          "<article class=\"subject-library-pill\">",
          "<div>",
          "<strong>" + subject.name + "</strong>",
          "<span>" + experimentLabel + "</span>",
          "</div>",
          (subject.experimentCount === 0
            ? "<button type=\"button\" class=\"subject-delete-btn\" data-id=\"" + subject.id + "\">Remove</button>"
            : "<span class=\"mini-note-text\">In use</span>"),
          "</article>"
        ].join("");
      }).join(""),
      "</div>"
    ].join("");

    Array.prototype.forEach.call(document.querySelectorAll(".subject-delete-btn"), function (button) {
      button.addEventListener("click", async function () {
        const subjectId = Number(button.getAttribute("data-id"));
        const subject = cachedSubjects.find(function (item) {
          return Number(item.id) === subjectId;
        });

        if (!subject) {
          return;
        }

        const confirmed = window.confirm("Remove subject " + subject.name + "?");
        if (!confirmed) {
          return;
        }

        try {
          const response = await deleteSubject(subjectId);
          subjectMessage.textContent = response.message;
          await loadAccessPage();
        } catch (error) {
          subjectMessage.textContent = error.message || "Unable to delete the subject.";
        }
      });
    });
  }

  function renderFacultySelect() {
    const currentValue = facultySelect.value;
    const facultyUsers = getFacultyUsers();

    facultySelect.innerHTML = ["<option value=\"\">Select Faculty</option>"].concat(
      facultyUsers.map(function (user) {
        return "<option value=\"" + user.id + "\">" + user.displayName + " (" + user.username + ")</option>";
      })
    ).join("");

    if (facultyUsers.some(function (user) { return String(user.id) === currentValue; })) {
      facultySelect.value = currentValue;
    }
  }

  function renderFacultySubjectOptions() {
    const facultyUser = getSelectedFaculty();

    if (!facultyUser) {
      facultySubjectOptions.innerHTML = "<p class=\"helper-text no-margin\">Select a faculty account to assign subjects.</p>";
      return;
    }

    if (cachedSubjects.length === 0) {
      facultySubjectOptions.innerHTML = "<p class=\"helper-text no-margin\">Add subjects first, then assign them here.</p>";
      return;
    }

    facultySubjectOptions.innerHTML = cachedSubjects.map(function (subject) {
      const checked = facultyUser.assignedSubjects.indexOf(subject.name) !== -1 ? " checked" : "";
      return [
        "<label class=\"subject-assignment-chip\">",
        "<input type=\"checkbox\" value=\"" + subject.name + "\"" + checked + " />",
        "<span>" + subject.name + "</span>",
        "</label>"
      ].join("");
    }).join("");
  }

  async function loadAccessPage() {
    const overview = await fetchAdminOverview();
    cachedUsers = overview.users;
    cachedSubjects = overview.subjects || [];

    renderSubjectLibrary(cachedSubjects);
    renderFacultySelect();
    renderFacultySubjectOptions();
  }

  facultySelect.addEventListener("change", function () {
    facultySubjectMessage.textContent = "";
    renderFacultySubjectOptions();
  });

  subjectForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    subjectMessage.textContent = "";

    const subjectName = subjectNameInput.value.trim();
    if (!subjectName) {
      subjectMessage.textContent = "Please enter a subject name.";
      return;
    }

    try {
      const response = await createSubject(subjectName);
      subjectMessage.textContent = response.message;
      subjectForm.reset();
      await loadAccessPage();
    } catch (error) {
      subjectMessage.textContent = error.message || "Unable to add the subject.";
    }
  });

  facultySubjectForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    facultySubjectMessage.textContent = "";

    const facultyUser = getSelectedFaculty();
    if (!facultyUser) {
      facultySubjectMessage.textContent = "Please choose a faculty account first.";
      return;
    }

    const selectedSubjects = Array.prototype.map.call(
      facultySubjectOptions.querySelectorAll("input[type=\"checkbox\"]:checked"),
      function (input) {
        return input.value;
      }
    );

    try {
      const response = await updateFacultySubjects(facultyUser.id, selectedSubjects);
      facultySubjectMessage.textContent = response.message;
      await loadAccessPage();
      facultySelect.value = String(facultyUser.id);
      renderFacultySubjectOptions();
    } catch (error) {
      facultySubjectMessage.textContent = error.message || "Unable to save faculty subject access.";
    }
  });

  window.AdminShell.init({
    pageKey: "access",
    onReady: async function () {
      await loadAccessPage();
      if (adminBanner) {
        adminBanner.textContent = "";
      }
    }
  });
})();
