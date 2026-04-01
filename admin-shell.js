/* Shared admin page shell: auth, drawer navigation, password modal, and logout. */
(function () {
  const { fetchSession, logoutUser, wirePasswordModal } = window.AppStore;

  function redirectToLogin() {
    window.location.href = "login.html";
  }

  function setDrawerOpen(adminDrawerOverlay, adminMenuBtn, isOpen) {
    if (!adminDrawerOverlay || !adminMenuBtn) {
      return;
    }

    adminDrawerOverlay.classList.toggle("show", isOpen);
    adminDrawerOverlay.setAttribute("aria-hidden", isOpen ? "false" : "true");
    adminMenuBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
    document.body.style.overflow = isOpen ? "hidden" : "";
  }

  function init(options) {
    const pageKey = options && options.pageKey ? options.pageKey : "overview";
    const onReady = options && typeof options.onReady === "function" ? options.onReady : null;

    const adminIdentity = document.getElementById("adminIdentity");
    const adminMenuBtn = document.getElementById("adminMenuBtn");
    const adminChangePasswordBtn = document.getElementById("adminChangePasswordBtn");
    const adminLogoutBtn = document.getElementById("adminLogoutBtn");
    const adminBanner = document.getElementById("adminBanner");
    const adminPasswordModal = document.getElementById("adminPasswordModal");
    const closeAdminPasswordModalBtn = document.getElementById("closeAdminPasswordModalBtn");
    const adminPasswordForm = document.getElementById("adminPasswordForm");
    const adminCurrentPasswordInput = document.getElementById("adminCurrentPasswordInput");
    const adminNewPasswordInput = document.getElementById("adminNewPasswordInput");
    const adminConfirmPasswordInput = document.getElementById("adminConfirmPasswordInput");
    const adminPasswordMessage = document.getElementById("adminPasswordMessage");
    const adminDrawerOverlay = document.getElementById("adminDrawerOverlay");
    const closeAdminDrawerBtn = document.getElementById("closeAdminDrawerBtn");
    const adminDrawerLinks = document.querySelectorAll(".admin-drawer-link");

    Array.prototype.forEach.call(adminDrawerLinks, function (link) {
      link.classList.toggle("active", link.getAttribute("data-page") === pageKey);
      link.addEventListener("click", function () {
        setDrawerOpen(adminDrawerOverlay, adminMenuBtn, false);
      });
    });

    if (adminMenuBtn) {
      adminMenuBtn.addEventListener("click", function () {
        const isOpen = adminDrawerOverlay && adminDrawerOverlay.classList.contains("show");
        setDrawerOpen(adminDrawerOverlay, adminMenuBtn, !isOpen);
      });
    }

    if (closeAdminDrawerBtn) {
      closeAdminDrawerBtn.addEventListener("click", function () {
        setDrawerOpen(adminDrawerOverlay, adminMenuBtn, false);
      });
    }

    if (adminDrawerOverlay) {
      adminDrawerOverlay.addEventListener("click", function (event) {
        if (event.target === adminDrawerOverlay) {
          setDrawerOpen(adminDrawerOverlay, adminMenuBtn, false);
        }
      });
    }

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && adminDrawerOverlay && adminDrawerOverlay.classList.contains("show")) {
        setDrawerOpen(adminDrawerOverlay, adminMenuBtn, false);
      }
    });

    wirePasswordModal({
      openButton: adminChangePasswordBtn,
      closeButton: closeAdminPasswordModalBtn,
      modal: adminPasswordModal,
      form: adminPasswordForm,
      currentPasswordInput: adminCurrentPasswordInput,
      newPasswordInput: adminNewPasswordInput,
      confirmPasswordInput: adminConfirmPasswordInput,
      messageElement: adminPasswordMessage,
      afterSuccess: function (response) {
        if (adminBanner) {
          adminBanner.textContent = response.message;
        }
      }
    });

    if (adminLogoutBtn) {
      adminLogoutBtn.addEventListener("click", async function () {
        try {
          await logoutUser();
        } finally {
          redirectToLogin();
        }
      });
    }

    fetchSession()
      .then(function (payload) {
        if (!payload.user || payload.user.role !== "admin") {
          redirectToLogin();
          return;
        }

        if (adminIdentity) {
          adminIdentity.textContent = payload.user.displayName + " (" + payload.user.username + ")";
        }

        if (onReady) {
          return onReady(payload.user);
        }
      })
      .catch(function () {
        redirectToLogin();
      });
  }

  window.AdminShell = {
    init: init
  };
})();
