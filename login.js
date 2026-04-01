/* Unified login and account creation page behavior. */
(function () {
  const { fetchSession, loginUser, registerUser } = window.AppStore;

  const loginForm = document.getElementById("loginForm");
  const registerForm = document.getElementById("registerForm");
  const showLoginBtn = document.getElementById("showLoginBtn");
  const showRegisterBtn = document.getElementById("showRegisterBtn");
  const switchToRegisterBtn = document.getElementById("switchToRegisterBtn");
  const switchToLoginBtn = document.getElementById("switchToLoginBtn");
  const authHeading = document.getElementById("authHeading");
  const authSubheading = document.getElementById("authSubheading");
  const authDescription = document.getElementById("authDescription");
  const loginRoleSelect = document.getElementById("loginRoleSelect");
  const loginUsernameInput = document.getElementById("loginUsernameInput");
  const loginPasswordInput = document.getElementById("loginPasswordInput");
  const registerRoleSelect = document.getElementById("registerRoleSelect");
  const registerDisplayNameInput = document.getElementById("registerDisplayNameInput");
  const registerUsernameInput = document.getElementById("registerUsernameInput");
  const registerPasswordInput = document.getElementById("registerPasswordInput");
  const loginMessage = document.getElementById("loginMessage");
  const registerMessage = document.getElementById("registerMessage");

  function redirectForRole(role) {
    if (role === "admin") {
      window.location.href = "admin.html";
      return;
    }

    if (role === "faculty") {
      window.location.href = "teacher.html";
      return;
    }

    window.location.href = "student.html";
  }

  function setMode(mode) {
    const isLoginMode = mode !== "register";

    loginForm.classList.toggle("hidden", !isLoginMode);
    registerForm.classList.toggle("hidden", isLoginMode);
    showLoginBtn.classList.toggle("active", isLoginMode);
    showRegisterBtn.classList.toggle("active", !isLoginMode);
    showLoginBtn.setAttribute("aria-selected", isLoginMode ? "true" : "false");
    showRegisterBtn.setAttribute("aria-selected", !isLoginMode ? "true" : "false");

    if (isLoginMode) {
      authHeading.textContent = "Welcome back!";
      authSubheading.textContent = "Login to your account";
      authDescription.textContent = "Choose your role and sign in to the dashboard that matches your account.";
      loginMessage.textContent = "";
      loginUsernameInput.focus();
      return;
    }

    authHeading.textContent = "Create your account";
    authSubheading.textContent = "Student and faculty signup";
    authDescription.textContent = "Create a new student or faculty account here. Admin access stays on the same sign-in page.";
    registerMessage.textContent = "";
    registerDisplayNameInput.focus();
  }

  async function restoreSession() {
    try {
      const payload = await fetchSession();
      if (payload.user) {
        redirectForRole(payload.user.role);
      }
    } catch (_error) {}
  }

  loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    loginMessage.textContent = "";

    const role = loginRoleSelect.value;
    const username = loginUsernameInput.value.trim();
    const password = loginPasswordInput.value.trim();

    if (!role || !username || !password) {
      loginMessage.textContent = "Please enter role, username, and password.";
      return;
    }

    try {
      const response = await loginUser({
        role: role,
        username: username,
        password: password
      });
      redirectForRole(response.user.role);
    } catch (error) {
      loginMessage.textContent = error.message || "Unable to log in.";
    }
  });

  registerForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    registerMessage.textContent = "";

    const role = registerRoleSelect.value;
    const displayName = registerDisplayNameInput.value.trim();
    const username = registerUsernameInput.value.trim();
    const password = registerPasswordInput.value.trim();

    if (!role || !displayName || !username || !password) {
      registerMessage.textContent = "Please complete role, name, username, and password.";
      return;
    }

    try {
      const response = await registerUser({
        role: role,
        displayName: displayName,
        username: username,
        password: password
      });
      redirectForRole(response.user.role);
    } catch (error) {
      registerMessage.textContent = error.message || "Unable to create account.";
    }
  });

  showLoginBtn.addEventListener("click", function () {
    setMode("login");
  });

  showRegisterBtn.addEventListener("click", function () {
    setMode("register");
  });

  switchToRegisterBtn.addEventListener("click", function () {
    setMode("register");
  });

  switchToLoginBtn.addEventListener("click", function () {
    setMode("login");
  });

  setMode("login");
  restoreSession();
})();
