const loginBtn = document.getElementById("loginBtn");
const registerBtn = document.getElementById("registerBtn");
const message = document.getElementById("message");


// ===============================
// ورود
// ===============================

if (loginBtn) {

    loginBtn.addEventListener("click", () => {

        const username = document
            .getElementById("username")
            .value
            .trim();

        const password = document
            .getElementById("password")
            .value
            .trim();


        if (!username || !password) {

            message.textContent =
                "نام کاربری و رمز عبور را وارد کنید.";

            return;
        }


        message.textContent = "در حال ورود...";


        setTimeout(() => {

            message.textContent =
                "فعلاً حالت آزمایشی فعال است.";

        }, 500);

    });

}


// ===============================
// رفتن به صفحه ثبت‌نام
// ===============================

if (registerBtn) {

    registerBtn.addEventListener("click", () => {

        window.location.href = "register.html";

    });

}