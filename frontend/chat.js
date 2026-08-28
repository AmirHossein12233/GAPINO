/* =========================================================
   GAPINO - chat.js
   نسخه کامل
   ========================================================= */

"use strict";


/* =========================================================
   CONFIG
   ========================================================= */

const API_BASE =
    window.location.port === "8000"
        ? window.location.origin
        : `http://${window.location.hostname || "127.0.0.1"}:8000`;

const WS_BASE =
    API_BASE.startsWith("https://")
        ? API_BASE.replace(
            "https://",
            "wss://"
        )
        : API_BASE.replace(
            "http://",
            "ws://"
        );


const currentUserId =
    localStorage.getItem("user_id") ||
    localStorage.getItem("userId") ||
    "";


let currentUser = null;
let selectedUser = null;

let users = [];
let messages = [];

let unreadCounts = {};

let socket = null;
let socketConnected = false;

let typingTimer = null;
let reconnectTimer = null;

let usersRefreshTimer = null;

let currentEditingMessageId = null;

let profileAvatarData = "";

let messageSearchText = "";


/* =========================================================
   VOICE
   ========================================================= */

let voiceRecorder = null;
let voiceStream = null;
let voiceChunks = [];

let voiceRecording = false;
let voiceStartTime = 0;
let voiceTimer = null;

let voiceButton = null;
let voiceStatusElement = null;


/* =========================================================
   NOTIFICATION / SOUND
   ========================================================= */

let gapinoAudioContext = null;

let gapinoNotificationPermissionRequested =
    false;

let gapinoSoundUnlocked = false;


/* =========================================================
   GENERAL HELPERS
   ========================================================= */

function $(selector) {

    return document.querySelector(
        selector
    );
}


function $$(selector) {

    return Array.from(
        document.querySelectorAll(
            selector
        )
    );
}


function escapeHTML(value) {

    const div =
        document.createElement(
            "div"
        );

    div.textContent =
        value ?? "";

    return div.innerHTML;
}


function formatFileSize(bytes) {

    const size =
        Number(
            bytes || 0
        );

    if (
        size < 1024
    ) {

        return `${size} B`;
    }

    if (
        size < 1024 * 1024
    ) {

        return `${(
            size / 1024
        ).toFixed(1)} KB`;
    }

    return `${(
        size /
        (1024 * 1024)
    ).toFixed(1)} MB`;
}


function formatTime(value) {

    if (!value) {
        return "";
    }

    if (
        typeof value === "string" &&
        /^\d{1,2}:\d{2}$/.test(
            value
        )
    ) {

        return value;
    }

    try {

        const date =
            new Date(
                value
            );

        if (
            Number.isNaN(
                date.getTime()
            )
        ) {

            return "";
        }

        return date.toLocaleTimeString(
            "fa-IR",
            {
                hour:
                    "2-digit",

                minute:
                    "2-digit"
            }
        );

    } catch {

        return "";
    }
}


function getDateKey(value) {

    if (!value) {
        return "";
    }

    try {

        const date =
            new Date(
                value
            );

        if (
            Number.isNaN(
                date.getTime()
            )
        ) {

            return "";
        }

        return date
            .toISOString()
            .slice(
                0,
                10
            );

    } catch {

        return "";
    }
}


function getInitial(name) {

    const text =
        String(
            name || "ک"
        ).trim();

    return text
        ? text.charAt(0)
        : "ک";
}


function currentTime() {

    return new Date()
        .toLocaleTimeString(
            "fa-IR",
            {
                hour:
                    "2-digit",

                minute:
                    "2-digit"
            }
        );
}


function cryptoRandomId() {

    if (
        window.crypto &&
        typeof window.crypto.randomUUID ===
            "function"
    ) {

        return window.crypto.randomUUID();
    }

    return (
        Date.now().toString(36) +
        Math.random()
            .toString(36)
            .substring(2)
    );
}


function showToast(
    message,
    type = ""
) {

    let toast =
        $("#gapinoToast");

    if (!toast) {

        toast =
            document.createElement(
                "div"
            );

        toast.id =
            "gapinoToast";

        toast.className =
            "gapino-toast";

        document.body.appendChild(
            toast
        );
    }

    toast.textContent =
        message;

    toast.className =
        `gapino-toast show ${type}`;

    clearTimeout(
        toast._timer
    );

    toast._timer =
        setTimeout(
            () => {

                toast.classList.remove(
                    "show"
                );

            },
            2500
        );
}


function normalizeAvatar(url) {

    if (!url) {
        return "";
    }

    const value =
        String(
            url
        );

    if (
        value.startsWith(
            "http://"
        ) ||
        value.startsWith(
            "https://"
        ) ||
        value.startsWith(
            "data:"
        )
    ) {

        return value;
    }

    if (
        value.startsWith("/")
    ) {

        return `${API_BASE}${value}`;
    }

    return value;
}


function getFileURL(
    fileUrl
) {

    if (!fileUrl) {
        return "";
    }

    const value =
        String(
            fileUrl
        );

    if (
        value.startsWith(
            "http://"
        ) ||
        value.startsWith(
            "https://"
        ) ||
        value.startsWith(
            "data:"
        )
    ) {

        return value;
    }

    if (
        value.startsWith("/")
    ) {

        return `${API_BASE}${value}`;
    }

    return `${API_BASE}/${value}`;
}


/* =========================================================
   FILE TYPE HELPERS
   ========================================================= */

function isImageFile(
    message
) {

    const type =
        String(
            message?.file_type ||
            ""
        )
        .toLowerCase();

    if (
        type.startsWith(
            "image/"
        )
    ) {

        return true;
    }

    const name =
        String(
            message?.file_name ||
            message?.text ||
            ""
        )
        .toLowerCase();

    return /\.(jpg|jpeg|png|gif|webp|bmp|svg)$/i.test(
        name
    );
}


function isAudioFile(
    message
) {

    const type =
        String(
            message?.file_type ||
            ""
        )
        .toLowerCase()
        .split(";")[0]
        .trim();

    if (
        type.startsWith(
            "audio/"
        )
    ) {

        return true;
    }

    const name =
        String(
            message?.file_name ||
            message?.text ||
            ""
        )
        .toLowerCase();

    return /\.(webm|ogg|oga|mp3|wav|m4a|aac|flac|opus|amr|3gp|3gpp|mp4)$/i.test(
        name
    );
}


function isAudioUploadFile(
    file
) {

    if (!file) {
        return false;
    }

    const type =
        String(
            file.type ||
            ""
        )
        .toLowerCase()
        .split(";")[0]
        .trim();

    if (
        type.startsWith(
            "audio/"
        )
    ) {

        return true;
    }

    const name =
        String(
            file.name ||
            ""
        )
        .toLowerCase();

    return /\.(webm|ogg|oga|mp3|wav|m4a|aac|flac|opus|amr|3gp|3gpp|mp4)$/i.test(
        name
    );
}


function isVideoFile(
    message
) {

    const type =
        String(
            message?.file_type ||
            ""
        )
        .toLowerCase();

    if (
        type.startsWith(
            "video/"
        )
    ) {

        return true;
    }

    const name =
        String(
            message?.file_name ||
            message?.text ||
            ""
        )
        .toLowerCase();

    return /\.(mp4|webm|mov|mkv|avi|3gp|m4v)$/i.test(
        name
    );
}


function isOwnMessage(
    message
) {

    return (
        String(
            message?.sender_id
        )
        ===
        String(
            currentUserId
        )
    );
}


/* =========================================================
   ELEMENTS
   ========================================================= */

function getUsersList() {

    return (
        $("#usersList") ||
        $(".users-list")
    );
}


function getMessagesContainer() {

    return (
        $("#messages") ||
        $(".messages")
    );
}


function getMessageInput() {

    return (
        $("#messageInput") ||
        $(".message-input")
    );
}


function getMessageForm() {

    return (
        $("#messageForm") ||
        $(".message-form")
    );
}


function getAttachmentInput() {

    return (
        $("#fileInput") ||
        $("#attachmentInput") ||
        $('input[type="file"]')
    );
}


function getAttachmentButton() {

    return (
        $("#attachmentBtn") ||
        $(".attachment-btn")
    );
}


function getSendButton() {

    return (
        $("#sendMessageBtn") ||
        $(".send-message-btn")
    );
}


/* =========================================================
   CONNECTION STATUS
   ========================================================= */

function setConnectionStatus(
    connected
) {

    socketConnected =
        connected;

    const element =
        $("#connectionStatus") ||
        $(".connection-status");

    if (!element) {
        return;
    }

    if (connected) {

        element.textContent =
            "متصل";

        element.classList.add(
            "connected"
        );

    } else {

        element.textContent =
            "در حال اتصال...";

        element.classList.remove(
            "connected"
        );
    }
}


/* =========================================================
   CURRENT USER
   ========================================================= */

async function loadCurrentUser() {

    if (!currentUserId) {

        showToast(
            "شناسه کاربر پیدا نشد",
            "error"
        );

        return;
    }

    try {

        const response =
            await fetch(
                `${API_BASE}/users/${encodeURIComponent(
                    currentUserId
                )}?time=${Date.now()}`,
                {
                    method:
                        "GET",

                    cache:
                        "no-store"
                }
            );

        const data =
            await response.json();

        if (
            !response.ok ||
            !data.success
        ) {

            throw new Error(
                data.message ||
                "خطا در دریافت کاربر"
            );
        }

        currentUser =
            data.user;

        localStorage.setItem(
            "current_user",
            JSON.stringify(
                currentUser
            )
        );

        renderCurrentUser();

        fillEditProfileForm();

    } catch (error) {

        console.error(
            "[GAPINO] loadCurrentUser:",
            error
        );

        showToast(
            "دریافت اطلاعات کاربر انجام نشد",
            "error"
        );
    }
}


function renderCurrentUser() {

    if (!currentUser) {
        return;
    }

    const name =
        currentUser.full_name ||
        currentUser.name ||
        currentUser.username ||
        "کاربر";

    const username =
        currentUser.username ||
        "";

    const avatar =
        normalizeAvatar(
            currentUser.avatar
        );

    [
        "#currentUserName",
        ".current-user-name"
    ].forEach(
        selector => {

            $$(selector).forEach(
                element => {

                    element.textContent =
                        name;
                }
            );
        }
    );

    [
        "#currentUserUsername",
        ".current-user-username"
    ].forEach(
        selector => {

            $$(selector).forEach(
                element => {

                    element.textContent =
                        username
                            ? `@${username}`
                            : "";
                }
            );
        }
    );

    [
        "#currentUserAvatar",
        ".current-user-avatar"
    ].forEach(
        selector => {

            $$(selector).forEach(
                element => {

                    renderAvatarElement(
                        element,
                        avatar,
                        name
                    );
                }
            );
        }
    );
}


function renderAvatarElement(
    element,
    avatar,
    name
) {

    if (!element) {
        return;
    }

    if (avatar) {

        element.innerHTML = `
            <img
                src="${escapeHTML(
                    avatar
                )}"
                alt="${escapeHTML(
                    name
                )}"
            >
        `;

    } else {

        element.innerHTML =
            escapeHTML(
                getInitial(
                    name
                )
            );
    }
}


/* =========================================================
   USERS
   ========================================================= */

async function loadUsers() {

    const container =
        getUsersList();

    if (container) {

        container.innerHTML = `
            <div class="loading-users">
                در حال دریافت کاربران...
            </div>
        `;
    }

    try {

        const response =
            await fetch(
                `${API_BASE}/users?time=${Date.now()}`,
                {
                    method:
                        "GET",

                    cache:
                        "no-store"
                }
            );

        const data =
            await response.json();

        if (
            !response.ok ||
            !data.success
        ) {

            throw new Error(
                data.message ||
                "خطا"
            );
        }

        users =
            Array.isArray(
                data.users
            )
                ? data.users
                : [];

        renderUsers();

    } catch (error) {

        console.error(
            "[GAPINO] loadUsers:",
            error
        );

        if (container) {

            container.innerHTML = `
                <div class="empty-users">
                    دریافت کاربران انجام نشد
                </div>
            `;
        }
    }
}


function renderUsers(
    filter = null
) {

    const container =
        getUsersList();

    if (!container) {
        return;
    }

    const searchInput =
        $("#searchInput") ||
        $(".search-input");

    const search =
        String(
            filter !== null
                ? filter
                : searchInput?.value ||
                  ""
        )
        .trim()
        .toLowerCase();

    const filteredUsers =
        users.filter(
            user => {

                if (
                    String(
                        user.id
                    )
                    ===
                    String(
                        currentUserId
                    )
                ) {

                    return false;
                }

                if (!search) {
                    return true;
                }

                const name =
                    String(
                        user.full_name ||
                        user.name ||
                        ""
                    )
                    .toLowerCase();

                const username =
                    String(
                        user.username ||
                        ""
                    )
                    .toLowerCase();

                return (
                    name.includes(
                        search
                    ) ||
                    username.includes(
                        search
                    )
                );
            }
        );

    if (
        !filteredUsers.length
    ) {

        container.innerHTML = `
            <div class="empty-users">
                کاربری پیدا نشد
            </div>
        `;

        return;
    }

    container.innerHTML =
        filteredUsers
            .map(
                user => {

                    const name =
                        user.full_name ||
                        user.name ||
                        user.username ||
                        "کاربر";

                    const avatar =
                        normalizeAvatar(
                            user.avatar
                        );

                    const status =
                        user.status ||
                        "آفلاین";

                    const unread =
                        getUnreadCount(
                            user.id
                        );

                    const active =
                        selectedUser &&
                        String(
                            selectedUser.id
                        )
                        ===
                        String(
                            user.id
                        )
                            ? "active"
                            : "";

                    return `
                        <div
                            class="user-item ${active}"
                            data-user-id="${escapeHTML(
                                user.id
                            )}"
                        >

                            <div
                                class="user-item-avatar"
                            >

                                ${
                                    avatar
                                        ? `
                                            <img
                                                src="${escapeHTML(
                                                    avatar
                                                )}"
                                                alt="${escapeHTML(
                                                    name
                                                )}"
                                            >
                                        `
                                        : escapeHTML(
                                            getInitial(
                                                name
                                            )
                                        )
                                }

                            </div>


                            <div
                                class="user-item-info"
                            >

                                <div
                                    class="user-item-name-row"
                                >

                                    <div
                                        class="user-item-name"
                                    >
                                        ${escapeHTML(
                                            name
                                        )}
                                    </div>

                                    ${
                                        unread > 0
                                            ? `
                                                <span
                                                    class="unread-badge"
                                                >
                                                    ${
                                                        unread > 99
                                                            ? "99+"
                                                            : unread
                                                    }
                                                </span>
                                            `
                                            : ""
                                    }

                                </div>


                                <div
                                    class="user-item-status"
                                >
                                    ${escapeHTML(
                                        status
                                    )}
                                </div>

                            </div>

                        </div>
                    `;
                }
            )
            .join("");


    $$(".user-item").forEach(
        item => {

            item.addEventListener(
                "click",
                async () => {

                    const id =
                        item.dataset.userId;

                    const user =
                        users.find(
                            current =>
                                String(
                                    current.id
                                )
                                ===
                                String(
                                    id
                                )
                        );

                    if (user) {

                        await openChat(
                            user
                        );
                    }
                }
            );
        }
    );
}


/* =========================================================
   USER SEARCH
   ========================================================= */

function setupUserSearch() {

    const input =
        $("#searchInput") ||
        $(".search-input");

    if (!input) {
        return;
    }

    input.addEventListener(
        "input",
        () => {

            renderUsers(
                input.value
            );
        }
    );

    input.addEventListener(
        "keydown",
        event => {

            if (
                event.key ===
                "Escape"
            ) {

                input.value =
                    "";

                renderUsers(
                    ""
                );

                input.blur();
            }
        }
    );
}


/* =========================================================
   UNREAD COUNTS
   ========================================================= */

async function loadUnreadCounts() {

    if (!currentUserId) {
        return;
    }

    try {

        const response =
            await fetch(
                `${API_BASE}/unread-counts/${encodeURIComponent(
                    currentUserId
                )}?time=${Date.now()}`,
                {
                    method:
                        "GET",

                    cache:
                        "no-store"
                }
            );

        const data =
            await response.json();

        if (
            !response.ok ||
            !data.success
        ) {

            throw new Error(
                data.message ||
                "خطا در دریافت شمارنده"
            );
        }

        unreadCounts =
            data.counts &&
            typeof data.counts ===
                "object"
                ? data.counts
                : {};

        renderUsers();

    } catch (error) {

        console.error(
            "[GAPINO] loadUnreadCounts:",
            error
        );
    }
}


function getUnreadCount(
    userId
) {

    return Number(
        unreadCounts[
            String(
                userId
            )
        ] || 0
    );
}


function incrementUnreadCount(
    userId
) {

    const id =
        String(
            userId
        );

    unreadCounts[id] =
        getUnreadCount(
            id
        ) + 1;

    renderUsers();
}


function clearUnreadCount(
    userId
) {

    const id =
        String(
            userId
        );

    unreadCounts[id] =
        0;

    renderUsers();
}


/* =========================================================
   OPEN CHAT
   ========================================================= */

async function openChat(
    user
) {

    if (!user) {
        return;
    }

    selectedUser =
        user;

    clearUnreadCount(
        user.id
    );

    messageSearchText =
        "";

    const search =
        $("#messageSearchInput") ||
        $(".message-search-input");

    if (search) {

        search.value =
            "";
    }

    renderUsers();

    renderChatHeader();

    await loadMessages();

    await markCurrentChatAsRead();

    const app =
        $(".app");

    if (app) {

        app.classList.add(
            "mobile-chat-open"
        );
    }

    scrollMessagesToBottom();
}


function renderChatHeader() {

    if (!selectedUser) {
        return;
    }

    const name =
        selectedUser.full_name ||
        selectedUser.name ||
        selectedUser.username ||
        "کاربر";

    const username =
        selectedUser.username ||
        "";

    const avatar =
        normalizeAvatar(
            selectedUser.avatar
        );

    [
        "#chatUserName",
        ".chat-user-name"
    ].forEach(
        selector => {

            $$(selector).forEach(
                element => {

                    element.textContent =
                        name;
                }
            );
        }
    );

    [
        "#chatUserUsername",
        ".chat-user-username"
    ].forEach(
        selector => {

            $$(selector).forEach(
                element => {

                    element.textContent =
                        username
                            ? `@${username}`
                            : "";
                }
            );
        }
    );

    [
        "#chatUserAvatar",
        ".chat-user-avatar"
    ].forEach(
        selector => {

            $$(selector).forEach(
                element => {

                    renderAvatarElement(
                        element,
                        avatar,
                        name
                    );
                }
            );
        }
    );
}


/* =========================================================
   BACK BUTTON
   ========================================================= */

function setupBackButton() {

    const button =
        $("#backToUsers") ||
        $(".back-to-users");

    if (!button) {
        return;
    }

    button.addEventListener(
        "click",
        () => {

            const app =
                $(".app");

            if (app) {

                app.classList.remove(
                    "mobile-chat-open"
                );
            }
        }
    );
}


/* =========================================================
   MESSAGES
   ========================================================= */

async function loadMessages() {

    if (!selectedUser) {
        return;
    }

    try {

        const response =
            await fetch(
                `${API_BASE}/messages/${encodeURIComponent(
                    selectedUser.id
                )}?time=${Date.now()}`,
                {
                    method:
                        "GET",

                    cache:
                        "no-store"
                }
            );

        const data =
            await response.json();

        if (
            !response.ok ||
            !data.success
        ) {

            throw new Error(
                data.message ||
                "خطا در دریافت پیام‌ها"
            );
        }

        messages =
            Array.isArray(
                data.messages
            )
                ? data.messages
                : [];

        renderMessages();

    } catch (error) {

        console.error(
            "[GAPINO] loadMessages:",
            error
        );

        showToast(
            "دریافت پیام‌ها انجام نشد",
            "error"
        );
    }
}


async function markCurrentChatAsRead() {

    if (!selectedUser) {
        return;
    }

    const unreadMessages =
        messages.filter(
            message => {

                return (
                    String(
                        message.receiver_id
                    )
                    ===
                    String(
                        currentUserId
                    )
                    &&
                    String(
                        message.sender_id
                    )
                    ===
                    String(
                        selectedUser.id
                    )
                    &&
                    !message.read
                );
            }
        );

    for (
        const message
        of unreadMessages
    ) {

        markMessageAsRead(
            message.id
        );

        message.read =
            true;
    }

    clearUnreadCount(
        selectedUser.id
    );

    renderMessages();
}


/* =========================================================
   MESSAGE SEARCH
   ========================================================= */

function setupMessageSearch() {

    const input =
        $("#messageSearchInput") ||
        $(".message-search-input");

    if (!input) {
        return;
    }

    input.addEventListener(
        "input",
        () => {

            messageSearchText =
                String(
                    input.value ||
                    ""
                )
                .trim()
                .toLowerCase();

            renderMessages();
        }
    );

    input.addEventListener(
        "keydown",
        event => {

            if (
                event.key ===
                "Escape"
            ) {

                input.value =
                    "";

                messageSearchText =
                    "";

                renderMessages();

                input.blur();
            }

            if (
                event.key ===
                "Enter"
            ) {

                event.preventDefault();

                focusFirstSearchResult();
            }
        }
    );
}


function messageMatchesSearch(
    message
) {

    if (!messageSearchText) {

        return true;
    }

    const text =
        String(
            message.text ||
            message.file_name ||
            ""
        )
        .toLowerCase();

    return text.includes(
        messageSearchText
    );
}


function getFilteredMessages() {

    return messages.filter(
        message =>
            messageMatchesSearch(
                message
            )
    );
}


function focusFirstSearchResult() {

    const container =
        getMessagesContainer();

    if (!container) {
        return;
    }

    const first =
        container.querySelector(
            ".message.search-result"
        );

    if (!first) {

        showToast(
            "پیامی پیدا نشد"
        );

        return;
    }

    first.scrollIntoView({
        behavior:
            "smooth",

        block:
            "center"
    });

    first.classList.add(
        "search-result-focus"
    );

    setTimeout(
        () => {

            first.classList.remove(
                "search-result-focus"
            );

        },
        1200
    );
}


/* =========================================================
   RENDER MESSAGES
   ========================================================= */

function renderMessages() {

    const container =
        getMessagesContainer();

    if (!container) {
        return;
    }

    if (!selectedUser) {

        container.innerHTML = `
            <div class="empty-chat">

                <div class="empty-chat-icon">
                    💬
                </div>

                <h2>
                    به GAPINO خوش آمدید
                </h2>

                <p>
                    برای شروع گفتگو یک کاربر را انتخاب کنید.
                </p>

            </div>
        `;

        return;
    }

    const filteredMessages =
        getFilteredMessages();

    if (
        !filteredMessages.length
    ) {

        if (messageSearchText) {

            container.innerHTML = `
                <div class="empty-chat">

                    <div class="empty-chat-icon">
                        🔎
                    </div>

                    <h2>
                        پیامی پیدا نشد
                    </h2>

                    <p>
                        برای «${escapeHTML(
                            messageSearchText
                        )}»
                        نتیجه‌ای وجود ندارد.
                    </p>

                </div>
            `;

            return;
        }

        container.innerHTML = `
            <div class="empty-chat">

                <div class="empty-chat-icon">
                    💬
                </div>

                <h2>
                    هنوز پیامی وجود ندارد
                </h2>

                <p>
                    اولین پیام را ارسال کنید.
                </p>

            </div>
        `;

        return;
    }

    let lastDate = "";

    const html = [];

    filteredMessages.forEach(
        message => {

            const dateKey =
                getDateKey(
                    message.created_at
                );

            if (
                dateKey !==
                    lastDate &&
                !messageSearchText
            ) {

                html.push(
                    createDateSeparator(
                        message.created_at
                    )
                );

                lastDate =
                    dateKey;
            }

            html.push(
                createMessageHTML(
                    message
                )
            );
        }
    );

    container.innerHTML =
        html.join("");

    setupRenderedMessageEvents();

    if (messageSearchText) {

        markSearchResults();
    }

    scrollMessagesToBottom();
}


function createDateSeparator(
    value
) {

    let text = "";

    try {

        const date =
            new Date(
                value
            );

        if (
            !Number.isNaN(
                date.getTime()
            )
        ) {

            text =
                date.toLocaleDateString(
                    "fa-IR",
                    {
                        year:
                            "numeric",

                        month:
                            "long",

                        day:
                            "numeric"
                    }
                );
        }

    } catch {

        text = "";
    }

    if (!text) {
        return "";
    }

    return `
        <div class="message-date">
            ${escapeHTML(
                text
            )}
        </div>
    `;
}


/* =========================================================
   SEARCH HIGHLIGHT
   ========================================================= */

function markSearchResults() {

    const container =
        getMessagesContainer();

    if (!container) {
        return;
    }

    container
        .querySelectorAll(
            ".message"
        )
        .forEach(
            element => {

                element.classList.add(
                    "search-result"
                );

                const id =
                    element.dataset
                        .messageId;

                const message =
                    messages.find(
                        item =>
                            String(
                                item.id
                            )
                            ===
                            String(
                                id
                            )
                    );

                if (!message) {
                    return;
                }

                highlightMessageText(
                    element,
                    messageSearchText
                );
            }
        );
}


function highlightMessageText(
    element,
    search
) {

    if (!search) {
        return;
    }

    const textElement =
        element.querySelector(
            ".message-text"
        );

    if (!textElement) {
        return;
    }

    const original =
        textElement.textContent;

    const lower =
        original.toLowerCase();

    const index =
        lower.indexOf(
            search
        );

    if (index === -1) {
        return;
    }

    const before =
        escapeHTML(
            original.slice(
                0,
                index
            )
        );

    const match =
        escapeHTML(
            original.slice(
                index,
                index +
                    search.length
            )
        );

    const after =
        escapeHTML(
            original.slice(
                index +
                    search.length
            )
        );

    textElement.innerHTML = `
        ${before}

        <mark
            class="gapino-search-highlight"
        >
            ${match}
        </mark>

        ${after}
    `;
}


/* =========================================================
   MESSAGE HTML
   ========================================================= */

function createMessageHTML(
    message
) {

    const own =
        isOwnMessage(
            message
        );

    const messageClass =
        own
            ? "message-sent"
            : "message-received";

    const id =
        String(
            message.id ||
            ""
        );

    const time =
        formatTime(
            message.time ||
            message.created_at
        );

    let content = "";

    if (
        message.message_type ===
        "file"
    ) {

        content =
            createFileMessageHTML(
                message
            );

    } else {

        content = `
            <div class="message-text">

                ${escapeHTML(
                    message.text ||
                    ""
                )}

                ${
                    message.edited
                        ? `
                            <span
                                style="
                                    opacity:.65;
                                    font-size:9px;
                                "
                            >
                                (ویرایش شد)
                            </span>
                        `
                        : ""
                }

            </div>
        `;
    }

    let ticks = "";

    if (own) {

        if (
            message.read
        ) {

            ticks = `
                <span
                    class="message-ticks read"
                    title="خوانده شد"
                >
                    ✓✓
                </span>
            `;

        } else if (
            message.delivered
        ) {

            ticks = `
                <span
                    class="message-ticks"
                    title="دریافت شد"
                >
                    ✓✓
                </span>
            `;

        } else {

            ticks = `
                <span
                    class="message-ticks"
                    title="ارسال شد"
                >
                    ✓
                </span>
            `;
        }
    }

    return `
        <div
            class="message ${messageClass}"
            data-message-id="${escapeHTML(
                id
            )}"
        >

            <div
                class="message-bubble"
                data-message-id="${escapeHTML(
                    id
                )}"
            >

                ${content}

                <div class="message-meta">

                    <span
                        class="message-time"
                    >
                        ${escapeHTML(
                            time
                        )}
                    </span>

                    ${ticks}

                </div>

            </div>

        </div>
    `;
}


/* =========================================================
   FILE MESSAGE
   ========================================================= */

function createFileMessageHTML(
    message
) {

    if (
        isAudioFile(
            message
        )
    ) {

        return createAudioMessageHTML(
            message
        );
    }

    const url =
        getFileURL(
            message.file_url
        );

    const fileName =
        message.file_name ||
        message.text ||
        "فایل";

    const fileSize =
        formatFileSize(
            message.file_size
        );


    if (
        isImageFile(
            message
        ) &&
        url
    ) {

        return `
            <div
                class="message-file-image"
                data-image-url="${escapeHTML(
                    url
                )}"
                data-file-name="${escapeHTML(
                    fileName
                )}"
            >

                <img
                    src="${escapeHTML(
                        url
                    )}"
                    alt="${escapeHTML(
                        fileName
                    )}"
                    loading="lazy"
                >

            </div>

            <div
                class="message-file-name"
            >
                ${escapeHTML(
                    fileName
                )}
            </div>

            ${
                fileSize !==
                "0 B"
                    ? `
                        <div
                            style="
                                margin-top:3px;
                                opacity:.65;
                                font-size:9px;
                            "
                        >
                            ${escapeHTML(
                                fileSize
                            )}
                        </div>
                    `
                    : ""
            }
        `;
    }


    if (
        isVideoFile(
            message
        ) &&
        url
    ) {

        return `
            <div
                class="gapino-video-message"
            >

                <video
                    controls
                    preload="metadata"
                    src="${escapeHTML(
                        url
                    )}"
                ></video>

                <div
                    class="message-file-name"
                >
                    ${escapeHTML(
                        fileName
                    )}
                </div>

            </div>
        `;
    }


    if (url) {

        return `
            <a
                class="message-file-link"
                href="${escapeHTML(
                    url
                )}"
                target="_blank"
                rel="noopener noreferrer"
            >

                📎

                ${escapeHTML(
                    fileName
                )}

                ${
                    fileSize !==
                    "0 B"
                        ? `
                            <span
                                style="
                                    opacity:.6;
                                    font-size:9px;
                                "
                            >
                                (${escapeHTML(
                                    fileSize
                                )})
                            </span>
                        `
                        : ""
                }

            </a>
        `;
    }


    return `
        <div
            class="message-file-name"
        >
            📎
            ${escapeHTML(
                fileName
            )}
        </div>
    `;
}


/* =========================================================
   AUDIO
   ========================================================= */

function createAudioMessageHTML(
    message
) {

    const url =
        getFileURL(
            message.file_url
        );

    if (!url) {

        return `
            <div
                class="gapino-audio-message"
            >

                <div
                    class="gapino-audio-title"
                >
                    🎤 ویس
                </div>

                <div
                    class="gapino-audio-unavailable"
                >
                    فایل صوتی موجود نیست
                </div>

            </div>
        `;
    }


    return `
        <div
            class="gapino-audio-message"
        >

            <div
                class="gapino-audio-title"
            >
                🎤 پیام صوتی
            </div>

            <audio
                class="gapino-audio-player"
                controls
                preload="metadata"
                src="${escapeHTML(
                    url
                )}"
            ></audio>

            ${
                message.file_size
                    ? `
                        <div
                            class="gapino-audio-size"
                        >
                            ${escapeHTML(
                                formatFileSize(
                                    message.file_size
                                )
                            )}
                        </div>
                    `
                    : ""
            }

        </div>
    `;
}


/* =========================================================
   MESSAGE EVENTS
   ========================================================= */

function setupRenderedMessageEvents() {

    setupMessageContextMenu();

    setupImageClickDelegation();
}


function setupImageClickDelegation() {

    const container =
        getMessagesContainer();

    if (!container) {
        return;
    }

    if (
        container.dataset
            .imageClickReady ===
        "true"
    ) {

        return;
    }

    container.dataset
        .imageClickReady =
        "true";

    container.addEventListener(
        "click",
        event => {

            const imageBox =
                event.target.closest(
                    ".message-file-image"
                );

            if (!imageBox) {
                return;
            }

            event.preventDefault();

            event.stopPropagation();

            const url =
                imageBox.dataset
                    .imageUrl;

            const name =
                imageBox.dataset
                    .fileName ||
                "تصویر";

            if (url) {

                openImagePreview(
                    url,
                    name
                );
            }
        }
    );
}


/* =========================================================
   IMAGE PREVIEW
   ========================================================= */

function openImagePreview(
    imageUrl,
    fileName = ""
) {

    closeImagePreview();

    const modal =
        document.createElement(
            "div"
        );

    modal.id =
        "gapinoImagePreview";

    modal.className =
        "gapino-image-preview";

    modal.innerHTML = `
        <div
            class="gapino-image-preview-backdrop"
            data-close-preview="true"
        ></div>

        <div
            class="gapino-image-preview-content"
        >

            <button
                type="button"
                class="gapino-image-preview-close"
                data-close-preview="true"
                aria-label="بستن"
            >
                ×
            </button>

            <img
                class="gapino-image-preview-image"
                src="${escapeHTML(
                    imageUrl
                )}"
                alt="${escapeHTML(
                    fileName
                )}"
            >

            ${
                fileName
                    ? `
                        <div
                            class="gapino-image-preview-name"
                        >
                            ${escapeHTML(
                                fileName
                            )}
                        </div>
                    `
                    : ""
            }

        </div>
    `;

    document.body.appendChild(
        modal
    );

    requestAnimationFrame(
        () => {

            modal.classList.add(
                "active"
            );
        }
    );

    modal
        .querySelectorAll(
            "[data-close-preview='true']"
        )
        .forEach(
            element => {

                element.addEventListener(
                    "click",
                    closeImagePreview
                );
            }
        );

    document.addEventListener(
        "keydown",
        imagePreviewEscapeHandler
    );

    document.body.style.overflow =
        "hidden";
}


function imagePreviewEscapeHandler(
    event
) {

    if (
        event.key ===
        "Escape"
    ) {

        closeImagePreview();
    }
}


function closeImagePreview() {

    const modal =
        $("#gapinoImagePreview");

    if (modal) {

        modal.classList.remove(
            "active"
        );

        setTimeout(
            () => {

                modal.remove();

            },
            180
        );
    }

    document.removeEventListener(
        "keydown",
        imagePreviewEscapeHandler
    );

    document.body.style.overflow =
        "";
}


/* =========================================================
   MESSAGE CONTEXT MENU
   ========================================================= */

function setupMessageContextMenu() {

    const container =
        getMessagesContainer();

    if (!container) {
        return;
    }

    container
        .querySelectorAll(
            ".message-bubble"
        )
        .forEach(
            bubble => {

                if (
                    bubble.dataset
                        .contextReady ===
                    "true"
                ) {

                    return;
                }

                bubble.dataset
                    .contextReady =
                    "true";

                bubble.addEventListener(
                    "contextmenu",
                    event => {

                        event.preventDefault();

                        const id =
                            bubble.dataset
                                .messageId;

                        const message =
                            messages.find(
                                item =>
                                    String(
                                        item.id
                                    )
                                    ===
                                    String(
                                        id
                                    )
                            );

                        if (!message) {
                            return;
                        }

                        showMessageActionMenu(
                            event.clientX,
                            event.clientY,
                            message
                        );
                    }
                );
            }
        );
}


function showMessageActionMenu(
    x,
    y,
    message
) {

    closeMessageActionMenu();

    const menu =
        document.createElement(
            "div"
        );

    menu.id =
        "gapinoMessageActionMenu";

    menu.className =
        "message-action-menu";

    let buttons = "";

    if (
        isOwnMessage(
            message
        )
    ) {

        if (
            message.message_type !==
            "file"
        ) {

            buttons += `
                <button
                    type="button"
                    data-action="edit"
                >
                    ✏️ ویرایش پیام
                </button>
            `;
        }

        buttons += `
            <button
                type="button"
                data-action="delete"
            >
                🗑 حذف پیام
            </button>
        `;
    }


    if (
        message.message_type ===
            "file" &&
        isImageFile(
            message
        )
    ) {

        buttons += `
            <button
                type="button"
                data-action="preview"
            >
                🖼 مشاهده تصویر
            </button>
        `;
    }


    if (!buttons) {
        return;
    }


    menu.innerHTML =
        buttons;

    document.body.appendChild(
        menu
    );


    let left = x;
    let top = y;

    const rect =
        menu.getBoundingClientRect();


    if (
        left +
            rect.width >
        window.innerWidth -
            10
    ) {

        left =
            window.innerWidth -
            rect.width -
            10;
    }


    if (
        top +
            rect.height >
        window.innerHeight -
            10
    ) {

        top =
            window.innerHeight -
            rect.height -
            10;
    }


    menu.style.left =
        `${Math.max(
            10,
            left
        )}px`;

    menu.style.top =
        `${Math.max(
            10,
            top
        )}px`;


    menu
        .querySelectorAll(
            "button"
        )
        .forEach(
            button => {

                button.addEventListener(
                    "click",
                    () => {

                        const action =
                            button.dataset
                                .action;

                        closeMessageActionMenu();

                        if (
                            action ===
                            "edit"
                        ) {

                            startEditMessage(
                                message
                            );
                        }

                        if (
                            action ===
                            "delete"
                        ) {

                            deleteMessage(
                                message
                            );
                        }

                        if (
                            action ===
                            "preview"
                        ) {

                            openImagePreview(
                                getFileURL(
                                    message.file_url
                                ),
                                message.file_name
                            );
                        }
                    }
                );
            }
        );
}


function closeMessageActionMenu() {

    const menu =
        $("#gapinoMessageActionMenu");

    if (menu) {

        menu.remove();
    }
}


/* =========================================================
   MESSAGE FORM
   ========================================================= */

function setupMessageForm() {

    const form =
        getMessageForm();

    if (!form) {
        return;
    }

    if (
        form.dataset
            .messageFormReady ===
        "true"
    ) {

        return;
    }

    form.dataset
        .messageFormReady =
        "true";

    form.addEventListener(
        "submit",
        async event => {

            event.preventDefault();

            await sendMessage();
        }
    );
}


async function sendMessage() {

    if (!selectedUser) {

        showToast(
            "ابتدا یک کاربر را انتخاب کنید",
            "error"
        );

        return;
    }

    const input =
        getMessageInput();

    if (!input) {
        return;
    }

    const text =
        input.value.trim();

    if (!text) {
        return;
    }


    if (
        currentEditingMessageId
    ) {

        await saveEditedMessage(
            currentEditingMessageId,
            text
        );

        return;
    }


    const message = {

        id:
            cryptoRandomId(),

        sender_id:
            String(
                currentUserId
            ),

        receiver_id:
            String(
                selectedUser.id
            ),

        text:
            text,

        message_type:
            "text",

        time:
            currentTime(),

        created_at:
            new Date()
                .toISOString(),

        delivered:
            false,

        read:
            false
    };


    input.value =
        "";

    autoResizeTextarea(
        input
    );


    try {

        if (
            socket &&
            socketConnected
        ) {

            socket.send(
                JSON.stringify({
                    type:
                        "message",

                    message:
                        message
                })
            );

        } else {

            await sendMessageHTTP(
                message
            );
        }

        stopTyping();

    } catch (error) {

        console.error(
            "[GAPINO] sendMessage:",
            error
        );

        showToast(
            "ارسال پیام انجام نشد",
            "error"
        );
    }
}


async function sendMessageHTTP(
    message
) {

    const response =
        await fetch(
            `${API_BASE}/messages`,
            {
                method:
                    "POST",

                headers: {
                    "Content-Type":
                        "application/json"
                },

                body:
                    JSON.stringify(
                        message
                    )
            }
        );

    const data =
        await response.json();

    if (
        !response.ok ||
        !data.success
    ) {

        throw new Error(
            data.message ||
            "ارسال پیام ناموفق بود"
        );
    }

    upsertMessage(
        data.message
    );

    renderMessages();
}


/* =========================================================
   MESSAGE INPUT
   ========================================================= */

function setupMessageInput() {

    const input =
        getMessageInput();

    if (!input) {
        return;
    }

    if (
        input.dataset
            .inputReady ===
        "true"
    ) {

        return;
    }

    input.dataset
        .inputReady =
        "true";


    input.addEventListener(
        "input",
        () => {

            autoResizeTextarea(
                input
            );

            if (
                selectedUser &&
                socket &&
                socketConnected
            ) {

                sendTyping(
                    true
                );

                clearTimeout(
                    typingTimer
                );

                typingTimer =
                    setTimeout(
                        () => {

                            sendTyping(
                                false
                            );

                        },
                        1000
                    );
            }
        }
    );


    input.addEventListener(
        "keydown",
        event => {

            if (
                event.key ===
                    "Enter" &&
                !event.shiftKey
            ) {

                event.preventDefault();

                sendMessage();
            }
        }
    );
}


function autoResizeTextarea(
    input
) {

    input.style.height =
        "auto";

    input.style.height =
        `${Math.min(
            input.scrollHeight,
            120
        )}px`;
}


/* =========================================================
   TYPING
   ========================================================= */

function sendTyping(
    isTyping
) {

    if (
        !selectedUser ||
        !socket ||
        !socketConnected
    ) {

        return;
    }

    try {

        socket.send(
            JSON.stringify({
                type:
                    "typing",

                receiver_id:
                    String(
                        selectedUser.id
                    ),

                is_typing:
                    Boolean(
                        isTyping
                    )
            })
        );

    } catch (error) {

        console.error(
            "[GAPINO] typing:",
            error
        );
    }
}


function stopTyping() {

    clearTimeout(
        typingTimer
    );

    typingTimer =
        null;

    sendTyping(
        false
    );
}


function showTypingIndicator(
    show
) {

    const indicator =
        $("#typingIndicator") ||
        $(".typing-indicator");

    if (!indicator) {
        return;
    }

    indicator.classList.toggle(
        "active",
        Boolean(
            show
        )
    );
}


/* =========================================================
   ATTACHMENT
   ========================================================= */

function setupAttachment() {

    const button =
        getAttachmentButton();

    const input =
        getAttachmentInput();

    if (!button || !input) {

        console.warn(
            "[GAPINO] Attachment controls not found"
        );

        return;
    }


    /*
       هیچ accept محدودکننده‌ای نداشته باشیم.
    */

    input.removeAttribute(
        "accept"
    );


    if (
        button.dataset
            .attachmentReady ===
        "true"
    ) {

        return;
    }


    button.dataset
        .attachmentReady =
        "true";


    button.addEventListener(
        "click",
        event => {

            event.preventDefault();

            input.click();
        }
    );


    input.addEventListener(
        "change",
        async () => {

            const file =
                input.files?.[0];

            if (!file) {
                return;
            }

            await uploadFile(
                file
            );

            input.value =
                "";
        }
    );
}


async function uploadFile(
    file
) {

    if (!selectedUser) {

        showToast(
            "ابتدا یک کاربر را انتخاب کنید",
            "error"
        );

        return;
    }

    if (!file) {
        return;
    }

    const maxSize =
        10 * 1024 * 1024;

    if (
        file.size >
        maxSize
    ) {

        showToast(
            "حداکثر حجم فایل ۱۰ مگابایت است",
            "error"
        );

        return;
    }


    const audioFile =
        isAudioUploadFile(
            file
        );


    const formData =
        new FormData();


    formData.append(
        "file",
        file,
        file.name
    );


    formData.append(
        "sender_id",
        String(
            currentUserId
        )
    );


    formData.append(
        "receiver_id",
        String(
            selectedUser.id
        )
    );


    try {

        showToast(
            audioFile
                ? "در حال ارسال ویس..."
                : "در حال ارسال فایل..."
        );


        const response =
            await fetch(
                `${API_BASE}/upload`,
                {
                    method:
                        "POST",

                    body:
                        formData
                }
            );


        const data =
            await response.json();


        if (
            !response.ok ||
            !data.success
        ) {

            throw new Error(
                data.message ||
                "آپلود ناموفق بود"
            );
        }


        upsertMessage(
            data.message
        );


        renderMessages();


        showToast(
            audioFile
                ? "ویس ارسال شد"
                : "فایل ارسال شد",
            "success"
        );

    } catch (error) {

        console.error(
            "[GAPINO] uploadFile:",
            error
        );

        showToast(
            error.message ||
            "ارسال فایل انجام نشد",
            "error"
        );
    }
}


/* =========================================================
   VOICE
   ========================================================= */

function setupVoiceChat() {

    voiceButton =
        $("#gapinoVoiceButton");

    voiceStatusElement =
        $("#gapinoVoiceStatus");

    if (
        !voiceButton ||
        !voiceStatusElement
    ) {

        return;
    }


    if (
        voiceButton.dataset
            .voiceReady ===
        "true"
    ) {

        return;
    }


    voiceButton.dataset
        .voiceReady =
        "true";


    voiceButton.addEventListener(
        "click",
        toggleVoiceRecording
    );


    resetVoiceUI();
}


function getSupportedAudioMimeType() {

    if (
        typeof MediaRecorder ===
        "undefined"
    ) {

        return "";
    }


    if (
        typeof MediaRecorder.isTypeSupported !==
        "function"
    ) {

        return "";
    }


    const types = [

        "audio/webm;codecs=opus",

        "audio/webm",

        "audio/ogg;codecs=opus",

        "audio/ogg",

        "audio/mp4"
    ];


    for (
        const type of types
    ) {

        try {

            if (
                MediaRecorder.isTypeSupported(
                    type
                )
            ) {

                return type;
            }

        } catch {
            // ادامه
        }
    }


    return "";
}


async function toggleVoiceRecording() {

    if (
        voiceRecording
    ) {

        stopVoiceRecording();

    } else {

        await startVoiceRecording();
    }
}


async function startVoiceRecording() {

    if (!selectedUser) {

        showToast(
            "ابتدا یک کاربر را انتخاب کنید",
            "error"
        );

        return;
    }


    if (
        typeof MediaRecorder ===
        "undefined"
    ) {

        showToast(
            "مرورگر شما از ضبط ویس پشتیبانی نمی‌کند",
            "error"
        );

        return;
    }


    if (
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
    ) {

        showToast(
            "دسترسی به میکروفن در این مرورگر ممکن نیست",
            "error"
        );

        return;
    }


    try {

        voiceStream =
            await navigator
                .mediaDevices
                .getUserMedia({
                    audio: {
                        echoCancellation:
                            true,

                        noiseSuppression:
                            true,

                        autoGainControl:
                            true
                    }
                });


        voiceChunks =
            [];


        const mimeType =
            getSupportedAudioMimeType();


        if (mimeType) {

            voiceRecorder =
                new MediaRecorder(
                    voiceStream,
                    {
                        mimeType:
                            mimeType
                    }
                );

        } else {

            voiceRecorder =
                new MediaRecorder(
                    voiceStream
                );
        }


        voiceRecorder.addEventListener(
            "dataavailable",
            event => {

                if (
                    event.data &&
                    event.data.size > 0
                ) {

                    voiceChunks.push(
                        event.data
                    );
                }
            }
        );


        voiceRecorder.addEventListener(
            "stop",
            handleVoiceRecordingStopped
        );


        voiceRecorder.addEventListener(
            "error",
            event => {

                console.error(
                    "[GAPINO] Voice recorder error:",
                    event
                );

                cleanupVoiceRecorder();

                showToast(
                    "ضبط ویس با خطا مواجه شد",
                    "error"
                );
            }
        );


        voiceRecorder.start(
            200
        );


        voiceRecording =
            true;

        voiceStartTime =
            Date.now();


        updateVoiceUI();


        clearInterval(
            voiceTimer
        );


        voiceTimer =
            setInterval(
                updateVoiceDuration,
                500
            );


        showToast(
            "ضبط ویس شروع شد",
            "success"
        );

    } catch (error) {

        console.error(
            "[GAPINO] Microphone error:",
            error
        );

        cleanupVoiceRecorder();


        if (
            error.name ===
            "NotAllowedError"
        ) {

            showToast(
                "اجازه استفاده از میکروفن داده نشد",
                "error"
            );

        } else if (
            error.name ===
            "NotFoundError"
        ) {

            showToast(
                "میکروفن پیدا نشد",
                "error"
            );

        } else {

            showToast(
                "امکان دسترسی به میکروفن وجود ندارد",
                "error"
            );
        }
    }
}


function stopVoiceRecording() {

    if (
        !voiceRecorder ||
        !voiceRecording
    ) {

        return;
    }


    voiceRecording =
        false;


    clearInterval(
        voiceTimer
    );


    voiceTimer =
        null;


    try {

        voiceRecorder.stop();

    } catch (error) {

        console.error(
            "[GAPINO] Stop voice:",
            error
        );

        cleanupVoiceRecorder();
    }


    updateVoiceUI();
}


async function handleVoiceRecordingStopped() {

    const recorder =
        voiceRecorder;

    const chunks =
        [
            ...voiceChunks
        ];

    const mimeType =
        recorder?.mimeType ||
        "audio/webm";


    cleanupVoiceStreamOnly();


    if (!chunks.length) {

        cleanupVoiceRecorder();

        showToast(
            "صدایی ضبط نشد",
            "error"
        );

        return;
    }


    const blob =
        new Blob(
            chunks,
            {
                type:
                    mimeType
            }
        );


    cleanupVoiceRecorder();


    if (
        blob.size < 1000
    ) {

        showToast(
            "ویس خیلی کوتاه است",
            "error"
        );

        return;
    }


    await uploadVoice(
        blob
    );
}


async function uploadVoice(
    blob
) {

    if (!selectedUser) {

        showToast(
            "ابتدا یک کاربر را انتخاب کنید",
            "error"
        );

        return;
    }


    const maxSize =
        10 * 1024 * 1024;


    if (
        blob.size >
        maxSize
    ) {

        showToast(
            "حجم ویس بیشتر از ۱۰ مگابایت است",
            "error"
        );

        return;
    }


    const type =
        String(
            blob.type ||
            "audio/webm"
        ).toLowerCase();


    let extension =
        "webm";


    if (
        type.includes(
            "ogg"
        )
    ) {

        extension =
            "ogg";

    } else if (
        type.includes(
            "mp4"
        )
    ) {

        extension =
            "m4a";

    } else if (
        type.includes(
            "wav"
        )
    ) {

        extension =
            "wav";

    } else if (
        type.includes(
            "mpeg"
        )
    ) {

        extension =
            "mp3";
    }


    const fileName =
        `voice_${Date.now()}.${extension}`;


    const file =
        new File(
            [blob],
            fileName,
            {
                type:
                    blob.type ||
                    "audio/webm"
            }
        );


    await uploadFile(
        file
    );
}


function updateVoiceUI() {

    if (
        !voiceButton ||
        !voiceStatusElement
    ) {

        return;
    }


    if (
        voiceRecording
    ) {

        voiceButton.textContent =
            "⏹️";

        voiceButton.classList.add(
            "recording"
        );

        voiceButton.title =
            "توقف ضبط";


        voiceStatusElement.textContent =
            "در حال ضبط 00:00";

        voiceStatusElement.classList.add(
            "recording"
        );

        voiceStatusElement.classList.remove(
            "uploading"
        );

    } else {

        voiceButton.textContent =
            "🎤";

        voiceButton.classList.remove(
            "recording"
        );

        voiceButton.title =
            "ضبط ویس";


        voiceStatusElement.textContent =
            "ویس";

        voiceStatusElement.classList.remove(
            "recording"
        );
    }
}


function updateVoiceDuration() {

    if (
        !voiceRecording ||
        !voiceStatusElement
    ) {

        return;
    }


    const elapsed =
        Math.floor(
            (
                Date.now() -
                voiceStartTime
            ) / 1000
        );


    const minutes =
        Math.floor(
            elapsed / 60
        );


    const seconds =
        elapsed % 60;


    const mm =
        String(
            minutes
        ).padStart(
            2,
            "0"
        );


    const ss =
        String(
            seconds
        ).padStart(
            2,
            "0"
        );


    voiceStatusElement.textContent =
        `در حال ضبط ${mm}:${ss}`;
}


function cleanupVoiceStreamOnly() {

    if (
        voiceStream
    ) {

        voiceStream
            .getTracks()
            .forEach(
                track => {

                    try {

                        track.stop();

                    } catch {
                        // nothing
                    }
                }
            );

        voiceStream =
            null;
    }
}


function cleanupVoiceRecorder() {

    cleanupVoiceStreamOnly();


    voiceRecorder =
        null;

    voiceChunks =
        [];

    voiceRecording =
        false;


    clearInterval(
        voiceTimer
    );

    voiceTimer =
        null;


    if (
        voiceButton
    ) {

        voiceButton.disabled =
            false;
    }


    resetVoiceUI();
}


function resetVoiceUI() {

    if (
        voiceButton
    ) {

        voiceButton.disabled =
            false;

        voiceButton.textContent =
            "🎤";

        voiceButton.classList.remove(
            "recording"
        );

        voiceButton.title =
            "ضبط ویس";
    }


    if (
        voiceStatusElement
    ) {

        voiceStatusElement.textContent =
            "ویس";

        voiceStatusElement.classList.remove(
            "recording",
            "uploading"
        );
    }
}


function stopVoiceBeforeUnload() {

    if (
        voiceRecorder &&
        voiceRecording
    ) {

        try {

            voiceRecorder.stop();

        } catch {
            // nothing
        }
    }

    cleanupVoiceStreamOnly();
}


/* =========================================================
   EDIT MESSAGE
   ========================================================= */

function startEditMessage(
    message
) {

    if (
        !message ||
        !isOwnMessage(
            message
        ) ||
        message.message_type !==
            "text"
    ) {

        return;
    }


    const input =
        getMessageInput();

    if (!input) {
        return;
    }


    currentEditingMessageId =
        String(
            message.id
        );


    input.value =
        message.text ||
        "";


    input.focus();


    autoResizeTextarea(
        input
    );


    showToast(
        "پیام را ویرایش کنید و Enter بزنید"
    );
}


async function saveEditedMessage(
    messageId,
    text
) {

    try {

        const response =
            await fetch(
                `${API_BASE}/messages/${encodeURIComponent(
                    messageId
                )}`,
                {
                    method:
                        "PUT",

                    headers: {
                        "Content-Type":
                            "application/json"
                    },

                    body:
                        JSON.stringify({
                            user_id:
                                String(
                                    currentUserId
                                ),

                            text:
                                text
                        })
                }
            );


        const data =
            await response.json();


        if (
            !response.ok ||
            !data.success
        ) {

            throw new Error(
                data.message ||
                "ویرایش ناموفق بود"
            );
        }


        upsertMessage(
            data.message
        );


        currentEditingMessageId =
            null;


        const input =
            getMessageInput();


        if (input) {

            input.value =
                "";

            autoResizeTextarea(
                input
            );
        }


        renderMessages();


        showToast(
            "پیام ویرایش شد",
            "success"
        );

    } catch (error) {

        console.error(
            "[GAPINO] edit:",
            error
        );

        showToast(
            error.message ||
            "ویرایش پیام انجام نشد",
            "error"
        );
    }
}


/* =========================================================
   DELETE
   ========================================================= */

async function deleteMessage(
    message
) {

    if (
        !message ||
        !isOwnMessage(
            message
        )
    ) {

        return;
    }


    const confirmed =
        window.confirm(
            "آیا از حذف این پیام مطمئن هستید؟"
        );


    if (!confirmed) {
        return;
    }


    try {

        const url =
            `${API_BASE}/messages/${encodeURIComponent(
                message.id
            )}` +
            `?user_id=${encodeURIComponent(
                currentUserId
            )}`;


        const response =
            await fetch(
                url,
                {
                    method:
                        "DELETE"
                }
            );


        const data =
            await response.json();


        if (
            !response.ok ||
            !data.success
        ) {

            throw new Error(
                data.message ||
                "حذف ناموفق بود"
            );
        }


        messages =
            messages.filter(
                item =>
                    String(
                        item.id
                    )
                    !==
                    String(
                        message.id
                    )
            );


        renderMessages();


        showToast(
            "پیام حذف شد",
            "success"
        );

    } catch (error) {

        console.error(
            "[GAPINO] delete:",
            error
        );

        showToast(
            error.message ||
            "حذف پیام انجام نشد",
            "error"
        );
    }
}


/* =========================================================
   PROFILE
   ========================================================= */

function setupButtons() {

    setupProfileButtons();

    setupOtherButtons();
}


function setupProfileButtons() {

    [
        "#profileButton",
        ".profile-button",
        "#currentUserProfileButton"
    ].forEach(
        selector => {

            $$(selector).forEach(
                button => {

                    if (
                        button.dataset
                            .profileReady ===
                        "true"
                    ) {

                        return;
                    }

                    button.dataset
                        .profileReady =
                        "true";

                    button.addEventListener(
                        "click",
                        event => {

                            event.preventDefault();

                            event.stopPropagation();

                            openProfileModal();
                        }
                    );
                }
            );
        }
    );


    [
        "#editProfileButton",
        "#openEditProfile",
        "[data-action='edit-profile']"
    ].forEach(
        selector => {

            $$(selector).forEach(
                button => {

                    if (
                        button.dataset
                            .editProfileReady ===
                        "true"
                    ) {

                        return;
                    }

                    button.dataset
                        .editProfileReady =
                        "true";

                    button.addEventListener(
                        "click",
                        event => {

                            event.preventDefault();

                            openEditProfileModal();
                        }
                    );
                }
            );
        }
    );
}


function setupOtherButtons() {

    [
        "#chatUserProfile",
        "#chatUserProfileButton"
    ].forEach(
        selector => {

            $$(selector).forEach(
                button => {

                    if (
                        button.dataset
                            .otherProfileReady ===
                        "true"
                    ) {

                        return;
                    }

                    button.dataset
                        .otherProfileReady =
                        "true";

                    button.addEventListener(
                        "click",
                        () => {

                            if (
                                selectedUser
                            ) {

                                openOtherUserProfile(
                                    selectedUser
                                );
                            }
                        }
                    );
                }
            );
        }
    );
}


function openProfileModal() {

    const modal =
        findModal([
            "#profileModal",
            "#profile-modal"
        ]);


    if (!modal) {

        showToast(
            "پنجره پروفایل پیدا نشد",
            "error"
        );

        return;
    }


    renderProfileModal();

    openModal(
        modal
    );
}


function renderProfileModal() {

    if (!currentUser) {
        return;
    }


    const name =
        currentUser.full_name ||
        currentUser.name ||
        currentUser.username ||
        "کاربر";


    const username =
        currentUser.username ||
        "";


    const status =
        currentUser.status ||
        "آفلاین";


    const avatar =
        normalizeAvatar(
            currentUser.avatar
        );


    const nameElement =
        $("#profileName");


    if (nameElement) {

        nameElement.textContent =
            name;
    }


    const usernameElement =
        $("#profileUsername");


    if (usernameElement) {

        usernameElement.textContent =
            username
                ? `@${username}`
                : "";
    }


    const avatarElement =
        $("#profileLargeAvatar");


    if (avatarElement) {

        renderAvatarElement(
            avatarElement,
            avatar,
            name
        );
    }


    const detailName =
        $("#profileDetailName");


    if (detailName) {

        detailName.textContent =
            name;
    }


    const detailUsername =
        $("#profileDetailUsername");


    if (detailUsername) {

        detailUsername.textContent =
            username
                ? `@${username}`
                : "";
    }


    const detailStatus =
        $("#profileDetailStatus");


    if (detailStatus) {

        detailStatus.textContent =
            status;
    }


    const profileUserId =
        $("#profileUserId");


    if (profileUserId) {

        profileUserId.textContent =
            currentUser.id ||
            currentUser.user_id ||
            "-";
    }
}


function openEditProfileModal() {

    if (!currentUser) {

        showToast(
            "اطلاعات کاربر آماده نیست",
            "error"
        );

        return;
    }


    fillEditProfileForm();


    const modal =
        findModal([
            "#editProfileModal",
            "#edit-profile-modal"
        ]);


    if (!modal) {

        showToast(
            "پنجره ویرایش پروفایل پیدا نشد",
            "error"
        );

        return;
    }


    openModal(
        modal
    );
}


function fillEditProfileForm() {

    if (!currentUser) {
        return;
    }


    const name =
        currentUser.full_name ||
        currentUser.name ||
        "";


    const username =
        currentUser.username ||
        "";


    const status =
        currentUser.status ||
        "آنلاین";


    const nameInput =
        $("#editFullName") ||
        $("#profileFullName") ||
        $("#fullName");


    if (nameInput) {

        nameInput.value =
            name;
    }


    const usernameInput =
        $("#editUsername") ||
        $("#profileUsernameInput") ||
        $("#username");


    if (usernameInput) {

        usernameInput.value =
            username;
    }


    const statusInput =
        $("#editStatus") ||
        $("#profileStatus") ||
        $("#status");


    if (statusInput) {

        statusInput.value =
            status;
    }


    profileAvatarData =
        currentUser.avatar ||
        "";


    updateEditAvatarPreview(
        profileAvatarData,
        name
    );
}


function setupProfileAvatarUpload() {

    const input =
        $("#profileAvatarInput") ||
        $("#editAvatar") ||
        $("#avatarInput");


    if (!input) {
        return;
    }


    if (
        input.dataset
            .avatarReady ===
        "true"
    ) {

        return;
    }


    input.dataset
        .avatarReady =
        "true";


    input.addEventListener(
        "change",
        () => {

            const file =
                input.files?.[0];


            if (!file) {
                return;
            }


            if (
                !file.type.startsWith(
                    "image/"
                )
            ) {

                showToast(
                    "لطفاً یک عکس انتخاب کنید",
                    "error"
                );

                input.value =
                    "";

                return;
            }


            if (
                file.size >
                5 * 1024 * 1024
            ) {

                showToast(
                    "حجم عکس نباید بیشتر از ۵ مگابایت باشد",
                    "error"
                );

                input.value =
                    "";

                return;
            }


            const reader =
                new FileReader();


            reader.onload =
                event => {

                    profileAvatarData =
                        event.target.result;

                    updateEditAvatarPreview(
                        profileAvatarData,
                        getEditNameValue()
                    );
                };


            reader.readAsDataURL(
                file
            );
        }
    );
}


function getEditNameValue() {

    const input =
        $("#editFullName") ||
        $("#profileFullName") ||
        $("#fullName");


    return (
        input?.value?.trim() ||
        currentUser?.full_name ||
        currentUser?.name ||
        "کاربر"
    );
}


function updateEditAvatarPreview(
    avatar,
    name
) {

    [
        "#editProfileAvatar",
        "#profileEditAvatar",
        ".edit-profile-avatar",
        "#profileLargeAvatar"
    ].forEach(
        selector => {

            $$(selector).forEach(
                element => {

                    renderAvatarElement(
                        element,
                        normalizeAvatar(
                            avatar
                        ),
                        name
                    );
                }
            );
        }
    );
}


function setupEditProfileForm() {

    const form =
        $("#editProfileForm");


    if (
        form &&
        form.dataset
            .profileFormReady !==
        "true"
    ) {

        form.dataset
            .profileFormReady =
            "true";


        form.addEventListener(
            "submit",
            async event => {

                event.preventDefault();

                await saveProfile();
            }
        );
    }


    [
        "#saveProfileButton",
        "#saveProfile",
        "[data-action='save-profile']"
    ].forEach(
        selector => {

            $$(selector).forEach(
                button => {

                    if (
                        button.dataset
                            .saveProfileReady ===
                        "true"
                    ) {

                        return;
                    }


                    button.dataset
                        .saveProfileReady =
                        "true";


                    button.addEventListener(
                        "click",
                        async event => {

                            event.preventDefault();

                            await saveProfile();
                        }
                    );
                }
            );
        }
    );
}


function getValue(
    selectors
) {

    for (
        const selector of selectors
    ) {

        const element =
            $(selector);


        if (element) {

            return String(
                element.value ||
                ""
            ).trim();
        }
    }


    return "";
}


async function saveProfile() {

    if (!currentUser) {
        return;
    }


    const fullName =
        getValue([
            "#editFullName",
            "#profileFullName",
            "#fullName"
        ]);


    const username =
        getValue([
            "#editUsername",
            "#profileUsernameInput",
            "#username"
        ]);


    const status =
        getValue([
            "#editStatus",
            "#profileStatus",
            "#status"
        ])
        ||
        "آنلاین";


    if (!fullName) {

        showToast(
            "نام را وارد کنید",
            "error"
        );

        return;
    }


    if (!username) {

        showToast(
            "نام کاربری را وارد کنید",
            "error"
        );

        return;
    }


    const update = {

        full_name:
            fullName,

        name:
            fullName,

        username:
            username,

        status:
            status,

        avatar:
            profileAvatarData ||
            currentUser.avatar ||
            ""
    };


    try {

        const response =
            await fetch(
                `${API_BASE}/users/${encodeURIComponent(
                    currentUserId
                )}`,
                {
                    method:
                        "PUT",

                    headers: {
                        "Content-Type":
                            "application/json"
                    },

                    body:
                        JSON.stringify(
                            update
                        )
                }
            );


        const data =
            await response.json();


        if (
            !response.ok ||
            !data.success
        ) {

            throw new Error(
                data.message ||
                "ذخیره پروفایل ناموفق بود"
            );
        }


        currentUser =
            data.user;


        localStorage.setItem(
            "current_user",
            JSON.stringify(
                currentUser
            )
        );


        renderCurrentUser();


        const index =
            users.findIndex(
                user =>
                    String(
                        user.id
                    )
                    ===
                    String(
                        currentUser.id
                    )
            );


        if (
            index !== -1
        ) {

            users[index] =
                currentUser;
        }


        renderUsers();


        closeAllModals();


        showToast(
            "پروفایل با موفقیت ذخیره شد",
            "success"
        );

    } catch (error) {

        console.error(
            "[GAPINO] saveProfile:",
            error
        );

        showToast(
            error.message ||
            "ذخیره پروفایل انجام نشد",
            "error"
        );
    }
}


function openOtherUserProfile(
    user
) {

    if (!user) {
        return;
    }


    const modal =
        findModal([
            "#otherUserProfileModal",
            "#other-profile-modal"
        ]);


    if (!modal) {
        return;
    }


    const name =
        user.full_name ||
        user.name ||
        user.username ||
        "کاربر";


    const username =
        user.username ||
        "";


    const status =
        user.status ||
        "آفلاین";


    const avatar =
        normalizeAvatar(
            user.avatar
        );


    const nameElement =
        $("#otherUserName");


    if (nameElement) {

        nameElement.textContent =
            name;
    }


    const usernameElement =
        $("#otherUserUsername");


    if (usernameElement) {

        usernameElement.textContent =
            username
                ? `@${username}`
                : "";
    }


    const statusElement =
        $("#otherUserStatus");


    if (statusElement) {

        statusElement.textContent =
            status;
    }


    const avatarElement =
        $("#otherUserAvatar");


    if (avatarElement) {

        renderAvatarElement(
            avatarElement,
            avatar,
            name
        );
    }


    const idElement =
        $("#otherUserId");


    if (idElement) {

        idElement.textContent =
            user.id ||
            user.user_id ||
            "-";
    }


    openModal(
        modal
    );
}


/* =========================================================
   MODALS
   ========================================================= */

function findModal(
    selectors
) {

    for (
        const selector of selectors
    ) {

        const element =
            $(selector);


        if (element) {
            return element;
        }
    }


    return null;
}


function openModal(
    modal
) {

    if (!modal) {
        return;
    }


    modal.classList.add(
        "active"
    );


    modal.style.display =
        "flex";
}


function closeModal(
    modal
) {

    if (!modal) {
        return;
    }


    modal.classList.remove(
        "active"
    );


    setTimeout(
        () => {

            if (
                !modal.classList.contains(
                    "active"
                )
            ) {

                modal.style.display =
                    "";
            }

        },
        200
    );
}


function closeAllModals() {

    $$(".modal.active").forEach(
        modal => {

            closeModal(
                modal
            );
        }
    );
}


function setupModalCloseButtons() {

    $$(".modal").forEach(
        modal => {

            if (
                modal.dataset
                    .modalReady ===
                "true"
            ) {

                return;
            }


            modal.dataset
                .modalReady =
                "true";


            modal.addEventListener(
                "click",
                event => {

                    if (
                        event.target ===
                        modal
                    ) {

                        closeModal(
                            modal
                        );
                    }
                }
            );
        }
    );


    $$(".modal-close").forEach(
        button => {

            if (
                button.dataset
                    .closeReady ===
                "true"
            ) {

                return;
            }


            button.dataset
                .closeReady =
                "true";


            button.addEventListener(
                "click",
                event => {

                    event.preventDefault();

                    closeModal(
                        button.closest(
                            ".modal"
                        )
                    );
                }
            );
        }
    );


    const cancelProfileEdit =
        $("#cancelProfileEdit");


    if (
        cancelProfileEdit &&
        cancelProfileEdit.dataset
            .cancelReady !==
        "true"
    ) {

        cancelProfileEdit.dataset
            .cancelReady =
            "true";


        cancelProfileEdit.addEventListener(
            "click",
            () => {

                closeModal(
                    $("#editProfileModal")
                );
            }
        );
    }


    document.addEventListener(
        "keydown",
        event => {

            if (
                event.key ===
                "Escape"
            ) {

                closeAllModals();

                closeMessageActionMenu();

                closeImagePreview();
            }
        }
    );
}


/* =========================================================
   NOTIFICATION SOUND
   ========================================================= */

function getGapinoAudioContext() {

    if (
        gapinoAudioContext
    ) {

        return gapinoAudioContext;
    }


    const AudioContextClass =
        window.AudioContext ||
        window.webkitAudioContext;


    if (!AudioContextClass) {

        return null;
    }


    try {

        gapinoAudioContext =
            new AudioContextClass();

    } catch (error) {

        console.warn(
            "[GAPINO] AudioContext error:",
            error
        );

        return null;
    }


    return gapinoAudioContext;
}


async function unlockGapinoSound() {

    const context =
        getGapinoAudioContext();


    if (!context) {
        return;
    }


    try {

        if (
            context.state ===
            "suspended"
        ) {

            await context.resume();
        }


        gapinoSoundUnlocked =
            true;

    } catch (error) {

        console.warn(
            "[GAPINO] Audio unlock failed:",
            error
        );
    }
}


async function playGapinoNotificationSound() {

    const context =
        getGapinoAudioContext();


    if (!context) {
        return;
    }


    try {

        if (
            context.state ===
            "suspended"
        ) {

            await context.resume();
        }


        const now =
            context.currentTime;


        /*
           زنگ اول
        */

        const oscillator1 =
            context.createOscillator();


        const gain1 =
            context.createGain();


        oscillator1.type =
            "sine";


        oscillator1.frequency.setValueAtTime(
            880,
            now
        );


        oscillator1.frequency.exponentialRampToValueAtTime(
            660,
            now + 0.12
        );


        gain1.gain.setValueAtTime(
            0,
            now
        );


        gain1.gain.linearRampToValueAtTime(
            0.18,
            now + 0.015
        );


        gain1.gain.exponentialRampToValueAtTime(
            0.001,
            now + 0.18
        );


        oscillator1.connect(
            gain1
        );


        gain1.connect(
            context.destination
        );


        oscillator1.start(
            now
        );


        oscillator1.stop(
            now + 0.20
        );


        /*
           زنگ دوم
        */

        const oscillator2 =
            context.createOscillator();


        const gain2 =
            context.createGain();


        oscillator2.type =
            "sine";


        oscillator2.frequency.setValueAtTime(
            660,
            now + 0.08
        );


        oscillator2.frequency.exponentialRampToValueAtTime(
            520,
            now + 0.22
        );


        gain2.gain.setValueAtTime(
            0,
            now + 0.08
        );


        gain2.gain.linearRampToValueAtTime(
            0.14,
            now + 0.095
        );


        gain2.gain.exponentialRampToValueAtTime(
            0.001,
            now + 0.25
        );


        oscillator2.connect(
            gain2
        );


        gain2.connect(
            context.destination
        );


        oscillator2.start(
            now + 0.08
        );


        oscillator2.stop(
            now + 0.28
        );


        gapinoSoundUnlocked =
            true;

    } catch (error) {

        console.warn(
            "[GAPINO] Notification sound failed:",
            error
        );
    }
}


/* =========================================================
   BROWSER NOTIFICATION PERMISSION
   ========================================================= */

async function requestGapinoNotificationPermission() {

    if (
        !("Notification" in window)
    ) {

        return;
    }


    if (
        gapinoNotificationPermissionRequested
    ) {

        return;
    }


    gapinoNotificationPermissionRequested =
        true;


    if (
        Notification.permission !==
        "default"
    ) {

        return;
    }


    try {

        await Notification.requestPermission();

    } catch (error) {

        console.warn(
            "[GAPINO] Notification permission:",
            error
        );
    }
}


/* =========================================================
   BROWSER NOTIFICATION
   ========================================================= */

function showBrowserNotification(
    message
) {

    if (
        !("Notification" in window)
    ) {

        return;
    }


    if (
        Notification.permission !==
        "granted"
    ) {

        return;
    }


    if (!message) {
        return;
    }


    const senderId =
        String(
            message.sender_id ||
            ""
        );


    const sender =
        users.find(
            user =>
                String(
                    user.id
                ) ===
                senderId
        );


    const senderName =
        sender?.full_name ||
        sender?.name ||
        sender?.username ||
        "کاربر";


    const text =
        getNotificationText(
            message
        );


    /*
       وقتی خود صفحه فعال و همان چت باز است،
       اعلان سیستم لازم نیست.
    */

    if (
        document.visibilityState ===
            "visible" &&
        selectedUser &&
        senderId ===
            String(
                selectedUser.id
            )
    ) {

        return;
    }


    try {

        const options = {

            body:
                text,

            tag:
                `gapino-${senderId}`,

            renotify:
                true
        };


        const avatar =
            normalizeAvatar(
                sender?.avatar
            );


        if (avatar) {

            options.icon =
                avatar;
        }


        const notification =
            new Notification(
                `GAPINO - ${senderName}`,
                options
            );


        notification.onclick =
            async () => {

                window.focus();


                if (sender) {

                    await openChat(
                        sender
                    );
                }


                notification.close();
            };


        setTimeout(
            () => {

                try {

                    notification.close();

                } catch {
                    // nothing
                }

            },
            6000
        );

    } catch (error) {

        console.warn(
            "[GAPINO] Browser notification failed:",
            error
        );
    }
}


/* =========================================================
   NOTIFICATION TEXT
   ========================================================= */

function getNotificationText(
    message
) {

    if (
        message.message_type ===
        "file"
    ) {

        if (
            isAudioFile(
                message
            )
        ) {

            return "🎤 پیام صوتی";
        }


        if (
            isImageFile(
                message
            )
        ) {

            return "🖼 تصویر جدید";
        }


        if (
            isVideoFile(
                message
            )
        ) {

            return "🎬 ویدیوی جدید";
        }


        return (
            `📎 ${
                message.file_name ||
                "فایل جدید"
            }`
        );
    }


    return String(
        message.text ||
        "پیام جدید"
    ).slice(
        0,
        100
    );
}


/* =========================================================
   INTERNAL NOTIFICATION
   ========================================================= */

function showMessageNotification(
    message
) {

    if (!message) {
        return;
    }


    if (
        String(
            message.sender_id
        )
        ===
        String(
            currentUserId
        )
    ) {

        return;
    }


    const sender =
        users.find(
            user =>
                String(
                    user.id
                ) ===
                String(
                    message.sender_id
                )
        );


    const senderName =
        sender?.full_name ||
        sender?.name ||
        sender?.username ||
        "کاربر";


    const text =
        getNotificationText(
            message
        );


    let notification =
        $("#messageNotification");


    if (!notification) {

        notification =
            document.createElement(
                "div"
            );

        notification.id =
            "messageNotification";

        notification.className =
            "message-notification";

        document.body.appendChild(
            notification
        );
    }


    notification.style.display =
        "block";


    notification.innerHTML = `
        <strong>
            ${escapeHTML(
                senderName
            )}
        </strong>

        <div
            style="
                margin-top:4px;
                opacity:.8;
            "
        >
            ${escapeHTML(
                text
            )}
        </div>
    `;


    notification.onclick =
        async () => {

            if (sender) {

                await openChat(
                    sender
                );
            }


            notification.style.display =
                "none";
        };


    clearTimeout(
        notification._timer
    );


    notification._timer =
        setTimeout(
            () => {

                notification.style.display =
                    "none";

            },
            5000
        );


    /*
       صدا
    */

    playGapinoNotificationSound();


    /*
       اعلان مرورگر
    */

    showBrowserNotification(
        message
    );
}


/* =========================================================
   NOTIFICATION AUDIO SETUP
   ========================================================= */

function setupNotificationAudio() {

    const unlock =
        () => {

            unlockGapinoSound();

            requestGapinoNotificationPermission();

        };


    document.addEventListener(
        "click",
        unlock,
        {
            once:
                true
        }
    );


    document.addEventListener(
        "keydown",
        unlock,
        {
            once:
                true
        }
    );


    document.addEventListener(
        "touchstart",
        unlock,
        {
            once:
                true,

            passive:
                true
        }
    );
}


/* =========================================================
   READ
   ========================================================= */

function markMessageAsRead(
    messageId
) {

    if (
        !messageId ||
        !socket ||
        !socketConnected
    ) {

        return;
    }


    try {

        socket.send(
            JSON.stringify({
                type:
                    "read",

                message_id:
                    String(
                        messageId
                    )
            })
        );

    } catch (error) {

        console.error(
            "[GAPINO] read:",
            error
        );
    }
}


function markVisibleMessagesAsRead() {

    if (!selectedUser) {
        return;
    }


    messages.forEach(
        message => {

            if (
                String(
                    message.receiver_id
                )
                ===
                String(
                    currentUserId
                )
                &&
                String(
                    message.sender_id
                )
                ===
                String(
                    selectedUser.id
                )
                &&
                !message.read
            ) {

                markMessageAsRead(
                    message.id
                );

                message.read =
                    true;
            }
        }
    );


    clearUnreadCount(
        selectedUser.id
    );
}


/* =========================================================
   SOCKET MESSAGE HANDLER
   ========================================================= */

function handleIncomingMessage(
    message
) {

    if (!message) {
        return;
    }


    upsertMessage(
        message
    );


    const senderId =
        String(
            message.sender_id ||
            ""
        );


    const receiverId =
        String(
            message.receiver_id ||
            ""
        );


    const isForCurrentUser =
        receiverId ===
        String(
            currentUserId
        );


    const isCurrentChat =
        selectedUser &&
        (
            senderId ===
                String(
                    selectedUser.id
                ) ||

            receiverId ===
                String(
                    selectedUser.id
                )
        );


    if (
        isForCurrentUser
    ) {

        if (
            selectedUser &&
            senderId ===
                String(
                    selectedUser.id
                )
        ) {

            /*
               پیام از همان چتی است که باز است.
            */

            markMessageAsRead(
                message.id
            );

            clearUnreadCount(
                senderId
            );

        } else {

            /*
               پیام مربوط به چت دیگری است.
            */

            incrementUnreadCount(
                senderId
            );
        }
    }


    if (
        isCurrentChat
    ) {

        renderMessages();
    }


    if (
        senderId !==
        String(
            currentUserId
        )
    ) {

        showMessageNotification(
            message
        );
    }
}


function handleMessageSent(
    message
) {

    if (!message) {
        return;
    }


    upsertMessage(
        message
    );


    if (
        selectedUser &&
        (
            String(
                message.receiver_id
            )
            ===
            String(
                selectedUser.id
            )

            ||

            String(
                message.sender_id
            )
            ===
            String(
                selectedUser.id
            )
        )
    ) {

        renderMessages();
    }
}


function handleMessageEdited(
    message
) {

    if (!message) {
        return;
    }


    upsertMessage(
        message
    );


    renderMessages();
}


function handleMessageDeleted(
    messageId
) {

    if (!messageId) {
        return;
    }


    messages =
        messages.filter(
            message =>
                String(
                    message.id
                )
                !==
                String(
                    messageId
                )
        );


    renderMessages();
}


function handleMessageRead(
    messageId
) {

    const message =
        messages.find(
            item =>
                String(
                    item.id
                )
                ===
                String(
                    messageId
                )
        );


    if (!message) {
        return;
    }


    message.read =
        true;


    renderMessages();
}


/* =========================================================
   UPSERT MESSAGE
   ========================================================= */

function upsertMessage(
    message
) {

    if (!message) {
        return;
    }


    const id =
        String(
            message.id
        );


    const index =
        messages.findIndex(
            item =>
                String(
                    item.id
                )
                ===
                id
        );


    if (
        index ===
        -1
    ) {

        messages.push(
            message
        );

    } else {

        messages[index] = {

            ...messages[index],

            ...message
        };
    }


    messages.sort(
        (a, b) =>
            String(
                a.created_at ||
                ""
            )
            .localeCompare(
                String(
                    b.created_at ||
                    ""
                )
            )
    );
}


/* =========================================================
   ONLINE
   ========================================================= */

function handleOnlineEvent(
    data
) {

    if (!data) {
        return;
    }


    const userId =
        String(
            data.user_id ||
            ""
        );


    const status =
        data.status ||
        "آفلاین";


    const user =
        users.find(
            item =>
                String(
                    item.id
                )
                ===
                userId
        );


    if (user) {

        user.status =
            status;
    }


    if (
        selectedUser &&
        String(
            selectedUser.id
        )
        ===
        userId
    ) {

        selectedUser.status =
            status;

        renderChatHeader();
    }


    renderUsers();
}


/* =========================================================
   TYPING EVENT
   ========================================================= */

function handleTypingEvent(
    data
) {

    if (!data) {
        return;
    }


    if (
        !selectedUser ||
        String(
            data.sender_id
        )
        !==
        String(
            selectedUser.id
        )
    ) {

        return;
    }


    showTypingIndicator(
        Boolean(
            data.is_typing
        )
    );
}


/* =========================================================
   SCROLL
   ========================================================= */

function scrollMessagesToBottom() {

    const container =
        getMessagesContainer();


    if (!container) {
        return;
    }


    requestAnimationFrame(
        () => {

            if (
                !messageSearchText
            ) {

                container.scrollTop =
                    container.scrollHeight;
            }
        }
    );
}


/* =========================================================
   SEND BUTTON
   ========================================================= */

function setupSendButton() {

    const button =
        getSendButton();


    if (!button) {
        return;
    }


    if (
        button.dataset
            .sendReady ===
        "true"
    ) {

        return;
    }


    button.dataset
        .sendReady =
        "true";


    /*
       چون submit فرم هم sendMessage را
       اجرا می‌کند، برای جلوگیری از دوبار
       ارسال شدن، این دکمه فقط submit فرم
       را انجام می‌دهد.
    */


    button.addEventListener(
        "click",
        event => {

            event.preventDefault();

            sendMessage();
        }
    );
}


/* =========================================================
   BEFORE UNLOAD
   ========================================================= */

function setupBeforeUnload() {

    if (
        window.__gapinoBeforeUnloadReady
    ) {

        return;
    }


    window.__gapinoBeforeUnloadReady =
        true;


    window.addEventListener(
        "beforeunload",
        () => {

            try {

                stopVoiceBeforeUnload();


                if (
                    socket &&
                    socket.readyState ===
                        WebSocket.OPEN
                ) {

                    socket.send(
                        JSON.stringify({
                            type:
                                "offline",

                            status:
                                "آفلاین"
                        })
                    );
                }

            } catch {
                // nothing
            }
        }
    );
}


/* =========================================================
   USERS REFRESH
   ========================================================= */

function startUsersRefresh() {

    if (
        usersRefreshTimer
    ) {

        clearInterval(
            usersRefreshTimer
        );
    }


    usersRefreshTimer =
        setInterval(
            async () => {

                await loadUsers();

                await loadUnreadCounts();

            },
            10000
        );
}


/* =========================================================
   WEBSOCKET
   ========================================================= */

function connectWebSocket() {

    if (!currentUserId) {
        return;
    }


    if (
        socket &&
        (
            socket.readyState ===
                WebSocket.OPEN ||

            socket.readyState ===
                WebSocket.CONNECTING
        )
    ) {

        return;
    }


    clearTimeout(
        reconnectTimer
    );


    setConnectionStatus(
        false
    );


    const wsUrl =
        `${WS_BASE}/ws/${encodeURIComponent(
            currentUserId
        )}`;


    console.log(
        "[GAPINO] Connecting WebSocket:",
        wsUrl
    );


    try {

        socket =
            new WebSocket(
                wsUrl
            );

    } catch (error) {

        console.error(
            "[GAPINO] WebSocket creation error:",
            error
        );

        scheduleReconnect();

        return;
    }


    socket.addEventListener(
        "open",
        () => {

            socketConnected =
                true;


            setConnectionStatus(
                true
            );


            console.log(
                "[GAPINO] WebSocket connected"
            );


            try {

                socket.send(
                    JSON.stringify({
                        type:
                            "online",

                        status:
                            "آنلاین"
                    })
                );

            } catch (error) {

                console.error(
                    "[GAPINO] Online event error:",
                    error
                );
            }
        }
    );


    socket.addEventListener(
        "message",
        event => {

            handleSocketMessage(
                event.data
            );
        }
    );


    socket.addEventListener(
        "close",
        event => {

            socketConnected =
                false;


            setConnectionStatus(
                false
            );


            console.warn(
                "[GAPINO] WebSocket closed:",
                event.code,
                event.reason
            );


            scheduleReconnect();
        }
    );


    socket.addEventListener(
        "error",
        error => {

            console.error(
                "[GAPINO] WebSocket error:",
                error
            );


            socketConnected =
                false;


            setConnectionStatus(
                false
            );
        }
    );
}


function scheduleReconnect() {

    clearTimeout(
        reconnectTimer
    );


    reconnectTimer =
        setTimeout(
            connectWebSocket,
            3000
        );
}


function handleSocketMessage(
    rawData
) {

    let data;


    try {

        data =
            typeof rawData ===
                "string"

                ? JSON.parse(
                    rawData
                )

                : rawData;

    } catch (error) {

        console.error(
            "[GAPINO] Invalid WebSocket JSON:",
            error
        );

        return;
    }


    if (
        !data ||
        !data.type
    ) {

        return;
    }


    switch (
        data.type
    ) {

        case "message":

        case "file":

            handleIncomingMessage(
                data.message
            );

            break;


        case "message_sent":

            handleMessageSent(
                data.message
            );

            break;


        case "message_edited":

            handleMessageEdited(
                data.message
            );

            break;


        case "message_deleted":

            handleMessageDeleted(
                data.message_id
            );

            break;


        case "read":

        case "read_confirmed":

            handleMessageRead(
                data.message_id
            );

            break;


        case "online":

            handleOnlineEvent(
                data
            );

            break;


        case "typing":

            handleTypingEvent(
                data
            );

            break;


        case "pong":

            break;


        default:

            console.log(
                "[GAPINO] Unknown event:",
                data.type
            );
    }
}


/* =========================================================
   MAIN INIT
   ========================================================= */

async function initChat() {

    console.log(
        "[GAPINO] Initializing chat..."
    );


    if (!currentUserId) {

        showToast(
            "ابتدا وارد حساب کاربری شوید",
            "error"
        );


        setTimeout(
            () => {

                window.location.href =
                    "/login.html";

            },
            1200
        );


        return;
    }


    setConnectionStatus(
        false
    );


    /*
       MESSAGE
    */

    setupMessageForm();

    setupMessageInput();


    /*
       FILE
    */

    setupAttachment();


    /*
       VOICE
    */

    setupVoiceChat();


    /*
       BUTTONS
    */

    setupButtons();

    setupSendButton();


    /*
       SEARCH
    */

    setupUserSearch();

    setupMessageSearch();


    /*
       MOBILE
    */

    setupBackButton();


    /*
       PROFILE
    */

    setupEditProfileForm();

    setupProfileAvatarUpload();

    setupModalCloseButtons();


    /*
       IMAGE
    */

    setupImageClickDelegation();


    /*
       NOTIFICATION SOUND
    */

    setupNotificationAudio();


    /*
       BEFORE UNLOAD
    */

    setupBeforeUnload();


    /*
       CURRENT USER
    */

    await loadCurrentUser();


    /*
       USERS
    */

    await loadUsers();


    /*
       UNREAD
    */

    await loadUnreadCounts();


    /*
       EMPTY CHAT
    */

    renderMessages();


    /*
       WEBSOCKET
    */

    connectWebSocket();


    /*
       REFRESH
    */

    startUsersRefresh();


    console.log(
        "[GAPINO] Chat initialized"
    );
}


/* =========================================================
   RUN
   ========================================================= */

if (
    document.readyState ===
    "loading"
) {

    document.addEventListener(
        "DOMContentLoaded",
        initChat
    );

} else {

    initChat();
}