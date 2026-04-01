/* Admin experiment management page behavior. */
(function () {
  const {
    fetchAdminOverview,
    createExperiment,
    deleteExperiment,
    updateExperimentDeadline,
    formatDateTime,
    toDateTimeLocalValue
  } = window.AppStore;

  const experimentForm = document.getElementById("experimentForm");
  const adminSubjectSelect = document.getElementById("adminSubjectSelect");
  const adminExperimentNoInput = document.getElementById("adminExperimentNoInput");
  const adminTitleInput = document.getElementById("adminTitleInput");
  const adminDeadlineInput = document.getElementById("adminDeadlineInput");
  const adminInstructionsInput = document.getElementById("adminInstructionsInput");
  const experimentMessage = document.getElementById("experimentMessage");
  const taskBoardBody = document.getElementById("taskBoardBody");
  const adminBanner = document.getElementById("adminBanner");

  let cachedExperiments = [];
  let cachedSubjects = [];

  function renderExperimentSubjectSelect() {
    const currentValue = adminSubjectSelect.value;

    adminSubjectSelect.innerHTML = ["<option value=\"\">Select Subject</option>"].concat(
      cachedSubjects.map(function (subject) {
        return "<option value=\"" + subject.name + "\">" + subject.name + "</option>";
      })
    ).join("");

    if (cachedSubjects.some(function (subject) { return subject.name === currentValue; })) {
      adminSubjectSelect.value = currentValue;
    }
  }

  function renderExperiments(experiments) {
    if (experiments.length === 0) {
      taskBoardBody.innerHTML = [
        "<article class=\"empty-state-card\">",
        "<h3>No experiments added yet</h3>",
        "<p>Add the first experiment from the form above and it will appear here.</p>",
        "</article>"
      ].join("");
      return;
    }

    const groupedExperiments = experiments.reduce(function (groups, experiment) {
      if (!groups[experiment.subject]) {
        groups[experiment.subject] = [];
      }
      groups[experiment.subject].push(experiment);
      return groups;
    }, {});

    taskBoardBody.innerHTML = Object.keys(groupedExperiments).sort().map(function (subjectName) {
      const subjectExperiments = groupedExperiments[subjectName];
      const countLabel = subjectExperiments.length === 1 ? "1 experiment" : subjectExperiments.length + " experiments";

      return [
        "<section class=\"subject-domain-card\">",
        "<div class=\"subject-domain-header\">",
        "<div>",
        "<p class=\"eyebrow no-margin\">Subject Domain</p>",
        "<h3>" + subjectName + "</h3>",
        "</div>",
        "<span class=\"role-pill\">" + countLabel + "</span>",
        "</div>",
        "<div class=\"subject-domain-grid\">",
        subjectExperiments.map(function (experiment) {
          return [
            "<article class=\"experiment-card\">",
            "<div class=\"experiment-card-head\">",
            "<div>",
            "<h3>" + experiment.title + "</h3>",
            "<p class=\"helper-text no-margin\">Experiment " + experiment.experimentNo + "</p>",
            "</div>",
            "<span class=\"role-pill\">Deadline</span>",
            "</div>",
            "<div class=\"experiment-card-grid\">",
            "<div class=\"experiment-card-block\">",
            "<span class=\"experiment-label\">Deadline Date</span>",
            "<input class=\"deadline-edit-input\" data-id=\"" + experiment.id + "\" type=\"datetime-local\" value=\"" + toDateTimeLocalValue(experiment.deadline) + "\" />",
            "<p class=\"helper-text no-margin\">Current deadline: " + formatDateTime(experiment.deadline) + "</p>",
            "</div>",
            "<div class=\"experiment-card-block\">",
            "<span class=\"experiment-label\">Instructions</span>",
            "<p class=\"experiment-note\">" + (experiment.instructions || "No extra instructions added yet.") + "</p>",
            "</div>",
            "</div>",
            "<div class=\"table-action-row experiment-action-row\">",
            "<button type=\"button\" class=\"ghost-btn experiment-save-btn\" data-id=\"" + experiment.id + "\">Update Deadline</button>",
            "<button type=\"button\" class=\"danger-btn experiment-delete-btn\" data-id=\"" + experiment.id + "\">Delete Experiment</button>",
            "</div>",
            "</article>"
          ].join("");
        }).join(""),
        "</div>",
        "</section>"
      ].join("");
    }).join("");

    Array.prototype.forEach.call(document.querySelectorAll(".experiment-save-btn"), function (button) {
      button.addEventListener("click", async function () {
        const experimentId = button.getAttribute("data-id");
        const input = document.querySelector(".deadline-edit-input[data-id=\"" + experimentId + "\"]");
        if (!input || !input.value) {
          experimentMessage.textContent = "Please select a valid deadline before saving.";
          return;
        }

        try {
          const response = await updateExperimentDeadline(experimentId, input.value);
          experimentMessage.textContent = response.message;
          await loadExperimentPage();
        } catch (error) {
          experimentMessage.textContent = error.message || "Unable to update the deadline.";
        }
      });
    });

    Array.prototype.forEach.call(document.querySelectorAll(".experiment-delete-btn"), function (button) {
      button.addEventListener("click", async function () {
        const experimentId = button.getAttribute("data-id");
        const experiment = cachedExperiments.find(function (item) {
          return item.id === experimentId;
        });

        if (!experiment) {
          return;
        }

        const confirmed = window.confirm("Delete " + experiment.subject + " Experiment " + experiment.experimentNo + "?");
        if (!confirmed) {
          return;
        }

        try {
          const response = await deleteExperiment(experimentId);
          experimentMessage.textContent = response.message;
          await loadExperimentPage();
        } catch (error) {
          experimentMessage.textContent = error.message || "Unable to delete experiment.";
        }
      });
    });
  }

  async function loadExperimentPage() {
    const overview = await fetchAdminOverview();
    cachedExperiments = overview.experiments;
    cachedSubjects = overview.subjects || [];
    renderExperimentSubjectSelect();
    renderExperiments(overview.experiments);
  }

  experimentForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    experimentMessage.textContent = "";

    const payload = {
      subject: adminSubjectSelect.value.trim(),
      experimentNo: adminExperimentNoInput.value.trim(),
      title: adminTitleInput.value.trim(),
      deadline: adminDeadlineInput.value,
      instructions: adminInstructionsInput.value.trim()
    };

    if (!payload.subject || !payload.experimentNo || !payload.title || !payload.deadline) {
      experimentMessage.textContent = "Please choose a subject and fill experiment number, title, and deadline.";
      return;
    }

    try {
      const response = await createExperiment(payload);
      experimentMessage.textContent = "Experiment saved: " + response.experiment.title;
      experimentForm.reset();
      await loadExperimentPage();
    } catch (error) {
      experimentMessage.textContent = error.message || "Unable to save experiment.";
    }
  });

  window.AdminShell.init({
    pageKey: "experiments",
    onReady: async function () {
      await loadExperimentPage();
      if (adminBanner) {
        adminBanner.textContent = "";
      }
    }
  });
})();
