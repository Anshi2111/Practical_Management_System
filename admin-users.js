/* Admin user management page behavior. */
(function () {
  const { fetchAdminOverview, deleteManagedUser } = window.AppStore;

  const adminUsersBody = document.getElementById("adminUsersBody");
  const adminBanner = document.getElementById("adminBanner");

  let cachedUsers = [];

  function renderUsers(users) {
    adminUsersBody.innerHTML = users.map(function (user) {
      const subjectText = user.role === "faculty"
        ? (user.assignedSubjects.length > 0 ? user.assignedSubjects.join(", ") : "No subjects assigned")
        : (user.role === "student" ? "Own submissions only" : "All subjects");
      const actionCell = user.role === "admin"
        ? "<span class=\"mini-note-text\">Protected</span>"
        : "<button type=\"button\" class=\"danger-btn admin-user-delete-btn\" data-id=\"" + user.id + "\">Delete Account</button>";

      return [
        "<tr>",
        "<td>" + user.displayName + "</td>",
        "<td>" + user.username + "</td>",
        "<td><span class=\"role-pill\">" + user.role + "</span></td>",
        "<td>" + (user.status || "Active") + "</td>",
        "<td>" + subjectText + "</td>",
        "<td>" + actionCell + "</td>",
        "</tr>"
      ].join("");
    }).join("");

    Array.prototype.forEach.call(document.querySelectorAll(".admin-user-delete-btn"), function (button) {
      button.addEventListener("click", async function () {
        const userId = Number(button.getAttribute("data-id"));
        const user = cachedUsers.find(function (item) {
          return Number(item.id) === userId;
        });

        if (!user) {
          return;
        }

        const confirmed = window.confirm("Delete account for " + user.displayName + " permanently?");
        if (!confirmed) {
          return;
        }

        try {
          const response = await deleteManagedUser(userId);
          adminBanner.textContent = response.message;
          await loadUserPage();
        } catch (error) {
          adminBanner.textContent = error.message || "Unable to delete account.";
        }
      });
    });
  }

  async function loadUserPage() {
    const overview = await fetchAdminOverview();
    cachedUsers = overview.users;
    renderUsers(overview.users);
  }

  window.AdminShell.init({
    pageKey: "users",
    onReady: async function () {
      await loadUserPage();
    }
  });
})();
