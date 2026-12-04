
const loginTab = document.getElementById("loginTab");
const registerTab = document.getElementById("registerTab");

const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");

const message = document.getElementById("message");
const profile = document.getElementById("profile");

const profileName = document.getElementById("profileName");
const profileEmail = document.getElementById("profileEmail");

const logoutBtn = document.getElementById("logoutBtn");

// Switch between login and registration.
loginTab.addEventListener("click", function() {
    loginForm.classList.remove("hidden");
    registerForm.classList.add("hidden");

    loginTab.classList.add("active");
    registerTab.classList.remove("active");

    message.textContent = "";
});

registerTab.addEventListener("click", function() {
    registerForm.classList.remove("hidden");
    loginForm.classList.add("hidden");

    registerTab.classList.add("active");
    loginTab.classList.remove("active");

    message.textContent = "";
});

// Send form details to the backend.
async function sendRequest(url, data) {
    const response = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(data)
    });

    const result = await response.json();

    if (!response.ok) {
        throw new Error(result.message);
    }

    return result;
}

// Register a new account.
registerForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    message.textContent = "Creating your account...";

    try {
        const result = await sendRequest("/api/register", {
            name: document.getElementById("registerName").value,
            email: document.getElementById("registerEmail").value,
            password: document.getElementById("registerPassword").value
        });

        message.textContent = result.message;
        registerForm.reset();

        await checkLogin();

    } catch (error) {
        message.textContent = error.message;
    }
});

// Log in to an existing account.
loginForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    message.textContent = "Checking your details...";

    try {
        const result = await sendRequest("/api/login", {
            email: document.getElementById("loginEmail").value,
            password: document.getElementById("loginPassword").value
        });

        message.textContent = result.message;
        loginForm.reset();

        await checkLogin();

    } catch (error) {
        message.textContent = error.message;
    }
});

// Display the logged-in user's details.
async function checkLogin() {
    try {
        const response = await fetch("/api/me");

        if (!response.ok) {
            return;
        }

        const user = await response.json();

        loginForm.classList.add("hidden");
        registerForm.classList.add("hidden");

        document.querySelector(".tabs").classList.add("hidden");
        profile.classList.remove("hidden");

        profileName.textContent = user.name;
        profileEmail.textContent = user.email;

    } catch (error) {
        console.log("Could not check login status.");
    }
}

// Log out.
logoutBtn.addEventListener("click", async function() {
    try {
        const response = await fetch("/api/logout", {
            method: "POST"
        });

        if (response.ok) {
            window.location.reload();
        }
    } catch (error) {
        message.textContent = "Could not log out. Please try again.";
    }
});

// Check login status when the page opens.
checkLogin();
