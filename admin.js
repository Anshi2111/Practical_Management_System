/* Admin overview page behavior. */
(function () {
  const { fetchAdminOverview } = window.AppStore;

  const totalUsersStat = document.getElementById("totalUsersStat");
  const userBreakdownStat = document.getElementById("userBreakdownStat");
  const todaySubmissionsStat = document.getElementById("todaySubmissionsStat");
  const weekMonthStat = document.getElementById("weekMonthStat");
  const pendingApprovalsStat = document.getElementById("pendingApprovalsStat");
  const lateSubmissionsStat = document.getElementById("lateSubmissionsStat");
  const experimentCountStat = document.getElementById("experimentCountStat");
  const activeStreakStat = document.getElementById("activeStreakStat");

  function renderStats(overview) {
    totalUsersStat.textContent = overview.stats.totalUsers;
    userBreakdownStat.textContent = overview.stats.totalStudents + " students | " + overview.stats.totalFaculty + " faculty";
    todaySubmissionsStat.textContent = overview.stats.totalSubmissions;
    weekMonthStat.textContent = "Today: " + overview.stats.submissionsToday + " | Month: " + overview.stats.submissionsMonth;
    pendingApprovalsStat.textContent = overview.stats.pendingApprovals;
    lateSubmissionsStat.textContent = "Late submissions: " + overview.stats.lateSubmissions;
    experimentCountStat.textContent = overview.experiments.length;
    activeStreakStat.textContent = "Active users: " + overview.stats.activeStreakUsers;
  }

  window.AdminShell.init({
    pageKey: "overview",
    onReady: async function () {
      const overview = await fetchAdminOverview();
      renderStats(overview);
    }
  });
})();
