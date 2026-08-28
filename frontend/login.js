"use strict";

const API_BASE = window.location.origin;

const loginForm = document.getElementById("loginForm");
const usernameInput = document.getElementById("username");
const fullNameInput = document.getElementById("fullName");
const loginButton = document.getElementById("loginButton");
const loginMessage = document.getElementById("loginMessage");

function showMessage(message, type = "") {
    loginMessage.textContent = message;
    loginMessage.className = `login-message ${type}`;
}

function generateUserId() {
    return (
        Date.now().toString() +
        Math.random()
            .toString(36)
            .substring(2, 8)
    );
}

async function loginUser(event) {
    event.preventDefault();

    const username = usernameInput.value.trim();
    const fullName = fullNameInput.value.trim();

    if (!username) {
        showMessage("نام کاربری را وارد کنید", "error");
        return;
    }

    if (!fullName) {
        showMessage("نام نمایشی را وارد کنید", "error");
        return;
    }

    loginButton.disabled = true;
    loginButton.textContent = "در حال ورود...";

    showMessage("");

    try {
        const usersResponse = await fetch(
            `${API_BASE}/users`
        );

        let users = [];

        if (usersResponse.ok) {
            const usersData = await usersResponse.json();

            if (Array.isArray(usersData)) {
                users = usersData;
            } else if (Array.isArray(usersData.users)) {
                users = usersData.users;
            }
        }

        const existingUser = users.find(
            (user) =>
                String(user.username || "").toLowerCase() ===
                username.toLowerCase()
        );

        let userId;
        let userStatus = "آنلاین";
        let avatar = "";

        if (existingUser) {
            userId =
                existingUser.id ??
                existingUser.user_id;

            userStatus =
                existingUser.status ||
                "آنلاین";

            avatar =
                existingUser.avatar ||
                "";
        } else {
            userId = generateUserId();
        }

        const userData = {
            id: String(userId),
            user_id: String(userId),
            username,
            full_name: fullName,
            name: fullName,
            status: userStatus,
            avatar
        };

        const response = await fetch(
            `${API_BASE}/users`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(userData)
            }
        );

        if (!response.ok) {
            throw new Error(
                `HTTP ${response.status}`
            );
        }

        const data = await response.json();

        const savedUser =
            data.user || userData;

        localStorage.setItem(
            "user_id",
            String(
                savedUser.id ??
                savedUser.user_id
            )
        );

        localStorage.setItem(
            "username",
            savedUser.username || username
        );

        localStorage.setItem(
            "full_name",
            savedUser.full_name ||
            savedUser.name ||
            fullName
        );

        localStorage.setItem(
            "user_status",
            savedUser.status ||
            "آنلاین"
        );

        if (savedUser.avatar) {
            localStorage.setItem(
                "avatar",
                savedUser.avatar
            );
        }

        showMessage(
            "ورود موفق بود؛ در حال ورود به GAPINO...",
            "success"
        );

        setTimeout(() => {
            window.location.href = "/chat.html";
        }, 400);

    } catch (error) {
        console.error(
            "Login error:",
            error
        );

        showMessage(
            "اتصال به سرور انجام نشد",
            "error"
        );

        loginButton.disabled = false;
        loginButton.textContent = "ورود به GAPINO";
    }
}

loginForm.addEventListener(
    "submit",
    loginUser
);