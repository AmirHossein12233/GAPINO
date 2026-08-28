from fastapi import (
    FastAPI,
    WebSocket,
    WebSocketDisconnect,
    UploadFile,
    File,
    Form,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from pathlib import Path
from datetime import datetime, timezone
from typing import Optional
import json
import uuid
import mimetypes


# =========================================================
# GAPINO
# =========================================================

app = FastAPI(
    title="GAPINO"
)


# =========================================================
# CORS
# =========================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# =========================================================
# PATHS
# =========================================================

BASE_DIR = (
    Path(__file__)
    .resolve()
    .parent
    .parent
)

FRONTEND_DIR = (
    BASE_DIR
    / "frontend"
)

DATA_DIR = (
    BASE_DIR
    / "data"
)

UPLOAD_DIR = (
    DATA_DIR
    / "uploads"
)

USERS_FILE = (
    DATA_DIR
    / "users.json"
)

MESSAGES_FILE = (
    DATA_DIR
    / "messages.json"
)


DATA_DIR.mkdir(
    parents=True,
    exist_ok=True,
)

UPLOAD_DIR.mkdir(
    parents=True,
    exist_ok=True,
)


# =========================================================
# FILE SETTINGS
# =========================================================

MAX_FILE_SIZE = (
    10 * 1024 * 1024
)


ALLOWED_EXTENSIONS = {

    # تصاویر
    ".jpg",
    ".jpeg",
    ".png",
    ".gif",
    ".webp",
    ".bmp",
    ".svg",

    # صوت
    ".mp3",
    ".wav",
    ".ogg",
    ".oga",
    ".webm",
    ".m4a",
    ".aac",
    ".flac",
    ".opus",
    ".amr",
    ".3gp",
    ".3gpp",

    # ویدیو
    ".mp4",
    ".mov",
    ".mkv",
    ".avi",
    ".m4v",

    # اسناد
    ".pdf",
    ".txt",
    ".doc",
    ".docx",

    # فشرده
    ".zip",
}


ALLOWED_AUDIO_TYPES = {

    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "audio/x-wav",
    "audio/wave",
    "audio/ogg",
    "audio/webm",
    "audio/mp4",
    "audio/x-m4a",
    "audio/aac",
    "audio/flac",
    "audio/opus",
    "audio/amr",
    "audio/3gpp",
}


# =========================================================
# JSON
# =========================================================

def ensure_json_file(
    path: Path,
    default,
):

    if not path.exists():

        path.write_text(
            json.dumps(
                default,
                ensure_ascii=False,
                indent=2,
            ),
            encoding="utf-8",
        )


def read_json(
    path: Path,
    default,
):

    try:

        if not path.exists():

            return default

        text = (
            path
            .read_text(
                encoding="utf-8"
            )
            .strip()
        )

        if not text:

            return default

        return json.loads(
            text
        )

    except Exception as error:

        print(
            f"[JSON READ ERROR] "
            f"{path}: {error}"
        )

        return default


def write_json(
    path: Path,
    data,
):

    try:

        path.write_text(
            json.dumps(
                data,
                ensure_ascii=False,
                indent=2,
            ),
            encoding="utf-8",
        )

        return True

    except Exception as error:

        print(
            f"[JSON WRITE ERROR] "
            f"{path}: {error}"
        )

        return False


ensure_json_file(
    USERS_FILE,
    [],
)

ensure_json_file(
    MESSAGES_FILE,
    [],
)


users = read_json(
    USERS_FILE,
    [],
)

messages = read_json(
    MESSAGES_FILE,
    [],
)


# =========================================================
# TIME
# =========================================================

def utc_now():

    return datetime.now(
        timezone.utc
    ).isoformat()


def current_time():

    return datetime.now().strftime(
        "%H:%M"
    )


# =========================================================
# USERS
# =========================================================

def find_user(
    user_id: str,
):

    user_id = str(
        user_id
    )

    for user in users:

        current_id = str(
            user.get("id")
            or user.get("user_id")
            or ""
        )

        if current_id == user_id:

            return user

    return None


def normalize_user(
    user: dict,
):

    if not isinstance(
        user,
        dict,
    ):

        return None

    user_id = (
        user.get("id")
        or user.get("user_id")
    )

    if user_id is None:

        return None

    user_id = str(
        user_id
    )

    name = (
        user.get("full_name")
        or user.get("name")
        or user.get("username")
        or "کاربر"
    )

    return {

        "id":
            user_id,

        "user_id":
            user_id,

        "username":
            str(
                user.get(
                    "username",
                    "",
                )
            ),

        "full_name":
            str(
                name
            ),

        "name":
            str(
                name
            ),

        "status":
            str(
                user.get(
                    "status",
                    "آفلاین",
                )
            ),

        "avatar":
            str(
                user.get(
                    "avatar",
                    "",
                )
            ),
    }


# =========================================================
# CONNECTION MANAGER
# =========================================================

class ConnectionManager:

    def __init__(self):

        self.active_connections = {}


    async def connect(
        self,
        user_id: str,
        websocket: WebSocket,
    ):

        user_id = str(
            user_id
        )

        await websocket.accept()

        old_socket = (
            self.active_connections.get(
                user_id
            )
        )

        if old_socket is not None:

            try:

                await old_socket.close()

            except Exception:

                pass

        self.active_connections[
            user_id
        ] = websocket

        print(
            f"[ONLINE] {user_id}"
        )


    def disconnect(
        self,
        user_id: str,
        websocket: Optional[
            WebSocket
        ] = None,
    ):

        user_id = str(
            user_id
        )

        current_socket = (
            self.active_connections.get(
                user_id
            )
        )

        if (
            websocket is None
            or current_socket is websocket
        ):

            self.active_connections.pop(
                user_id,
                None,
            )

        print(
            f"[OFFLINE] {user_id}"
        )


    def is_online(
        self,
        user_id: str,
    ):

        return (
            str(user_id)
            in self.active_connections
        )


    async def send_to_user(
        self,
        user_id: str,
        data: dict,
    ):

        user_id = str(
            user_id
        )

        websocket = (
            self.active_connections.get(
                user_id
            )
        )

        if websocket is None:

            return False

        try:

            await websocket.send_json(
                data
            )

            return True

        except Exception as error:

            print(
                f"[SEND ERROR] "
                f"user={user_id}: {error}"
            )

            self.disconnect(
                user_id,
                websocket,
            )

            return False


manager = ConnectionManager()


# =========================================================
# USER STATUS
# =========================================================

def set_user_status(
    user_id: str,
    status: str,
):

    global users

    users = read_json(
        USERS_FILE,
        [],
    )

    user = find_user(
        user_id
    )

    if user is None:

        return False

    user["id"] = str(
        user_id
    )

    user["user_id"] = str(
        user_id
    )

    user["status"] = (
        status
    )

    return write_json(
        USERS_FILE,
        users,
    )


# =========================================================
# ROOT
# =========================================================

@app.get("/")
async def root():

    file = (
        FRONTEND_DIR
        / "index.html"
    )

    if file.exists():

        return FileResponse(
            file
        )

    return {
        "success":
            True,

        "message":
            "GAPINO server is running",
    }


# =========================================================
# HEALTH
# =========================================================

@app.get("/health")
async def health():

    return {
        "success":
            True,

        "message":
            "GAPINO server is running",
    }


# =========================================================
# LOGIN
# =========================================================

@app.get("/login.html")
async def login_page():

    file = (
        FRONTEND_DIR
        / "login.html"
    )

    if file.exists():

        return FileResponse(
            file
        )

    return JSONResponse(
        {
            "success":
                False,

            "message":
                "login.html not found",
        },
        status_code=404,
    )


# =========================================================
# CHAT
# =========================================================

@app.get("/chat.html")
async def chat_page():

    file = (
        FRONTEND_DIR
        / "chat.html"
    )

    if file.exists():

        return FileResponse(
            file
        )

    return JSONResponse(
        {
            "success":
                False,

            "message":
                "chat.html not found",
        },
        status_code=404,
    )


# =========================================================
# FRONTEND FILES
# =========================================================

@app.get(
    "/frontend/{file_path:path}"
)
async def frontend_file(
    file_path: str,
):

    file = (
        FRONTEND_DIR
        / file_path
    )

    if (
        file.exists()
        and file.is_file()
    ):

        return FileResponse(
            file
        )

    return JSONResponse(
        {
            "success":
                False,

            "message":
                "File not found",
        },
        status_code=404,
    )


# =========================================================
# UPLOADS
# =========================================================

@app.get(
    "/uploads/{file_name}"
)
async def uploaded_file(
    file_name: str,
):

    safe_name = Path(
        file_name
    ).name

    file = (
        UPLOAD_DIR
        / safe_name
    )

    if (
        not file.exists()
        or not file.is_file()
    ):

        return JSONResponse(
            {
                "success":
                    False,

                "message":
                    "File not found",
            },
            status_code=404,
        )

    media_type, _ = (
        mimetypes.guess_type(
            str(file)
        )
    )

    return FileResponse(
        file,
        media_type=(
            media_type
            or
            "application/octet-stream"
        ),
    )


# =========================================================
# GET USERS
# =========================================================

@app.get("/users")
async def get_users():

    global users

    users = read_json(
        USERS_FILE,
        [],
    )

    result = []

    for user in users:

        normalized = (
            normalize_user(
                user
            )
        )

        if normalized is None:

            continue

        if manager.is_online(
            normalized["id"]
        ):

            normalized["status"] = (
                "آنلاین"
            )

        result.append(
            normalized
        )

    return {
        "success":
            True,

        "users":
            result,
    }


# =========================================================
# CREATE USER
# =========================================================

@app.post("/users")
async def create_user(
    user_data: dict,
):

    global users

    users = read_json(
        USERS_FILE,
        [],
    )

    user_id = str(
        user_data.get("id")
        or user_data.get("user_id")
        or ""
    ).strip()

    username = str(
        user_data.get(
            "username",
            "",
        )
    ).strip()

    full_name = str(
        user_data.get(
            "full_name"
        )
        or user_data.get(
            "name"
        )
        or username
    ).strip()

    if not user_id:

        return JSONResponse(
            {
                "success":
                    False,

                "message":
                    "user_id is required",
            },
            status_code=400,
        )

    if not username:

        return JSONResponse(
            {
                "success":
                    False,

                "message":
                    "username is required",
            },
            status_code=400,
        )

    existing = find_user(
        user_id
    )

    if existing is None:

        saved_user = {

            "id":
                user_id,

            "user_id":
                user_id,

            "username":
                username,

            "full_name":
                (
                    full_name
                    or username
                ),

            "name":
                (
                    full_name
                    or username
                ),

            "status":
                user_data.get(
                    "status",
                    "آنلاین",
                ),

            "avatar":
                user_data.get(
                    "avatar",
                    "",
                ),

            "created_at":
                utc_now(),
        }

        users.append(
            saved_user
        )

    else:

        existing["id"] = (
            user_id
        )

        existing["user_id"] = (
            user_id
        )

        existing["username"] = (
            username
        )

        existing["full_name"] = (
            full_name
            or username
        )

        existing["name"] = (
            full_name
            or username
        )

        if "status" in user_data:

            existing["status"] = (
                user_data.get(
                    "status"
                )
                or "آنلاین"
            )

        if "avatar" in user_data:

            existing["avatar"] = (
                user_data.get(
                    "avatar"
                )
                or ""
            )

        saved_user = (
            existing
        )

    write_json(
        USERS_FILE,
        users,
    )

    return {
        "success":
            True,

        "user":
            normalize_user(
                saved_user
            ),
    }


# =========================================================
# GET USER
# =========================================================

@app.get(
    "/users/{user_id}"
)
async def get_user(
    user_id: str,
):

    global users

    users = read_json(
        USERS_FILE,
        [],
    )

    user = find_user(
        user_id
    )

    if user is None:

        return JSONResponse(
            {
                "success":
                    False,

                "message":
                    "User not found",
            },
            status_code=404,
        )

    normalized = normalize_user(
        user
    )

    if manager.is_online(
        user_id
    ):

        normalized["status"] = (
            "آنلاین"
        )

    return {
        "success":
            True,

        "user":
            normalized,
    }


# =========================================================
# UPDATE USER
# =========================================================

@app.put(
    "/users/{user_id}"
)
async def update_user(
    user_id: str,
    update: dict,
):

    global users

    users = read_json(
        USERS_FILE,
        [],
    )

    user = find_user(
        user_id
    )

    if user is None:

        return JSONResponse(
            {
                "success":
                    False,

                "message":
                    "User not found",
            },
            status_code=404,
        )

    if "username" in update:

        user["username"] = str(
            update["username"]
        ).strip()

    if "full_name" in update:

        user["full_name"] = str(
            update["full_name"]
        ).strip()

    if "name" in update:

        user["name"] = str(
            update["name"]
        ).strip()

    if "status" in update:

        user["status"] = str(
            update["status"]
        )

    if "avatar" in update:

        user["avatar"] = (
            update["avatar"]
            or ""
        )

    user["id"] = str(
        user_id
    )

    user["user_id"] = str(
        user_id
    )

    write_json(
        USERS_FILE,
        users,
    )

    return {
        "success":
            True,

        "user":
            normalize_user(
                user
            ),
    }


# =========================================================
# GET MESSAGES
# =========================================================

@app.get(
    "/messages/{user_id}"
)
async def get_messages(
    user_id: str,
):

    global messages

    messages = read_json(
        MESSAGES_FILE,
        [],
    )

    user_id = str(
        user_id
    )

    result = [

        message

        for message in messages

        if (
            str(
                message.get(
                    "sender_id",
                    "",
                )
            )
            == user_id

            or

            str(
                message.get(
                    "receiver_id",
                    "",
                )
            )
            == user_id
        )
    ]

    result.sort(
        key=lambda item:
            item.get(
                "created_at",
                "",
            )
    )

    return {
        "success":
            True,

        "messages":
            result,
    }


# =========================================================
# UNREAD COUNTS
# =========================================================

@app.get(
    "/unread-counts/{user_id}"
)
async def get_unread_counts(
    user_id: str,
):

    global messages

    user_id = str(
        user_id
    )

    messages = read_json(
        MESSAGES_FILE,
        [],
    )

    counts = {}

    for message in messages:

        receiver_id = str(
            message.get(
                "receiver_id",
                "",
            )
        )

        sender_id = str(
            message.get(
                "sender_id",
                "",
            )
        )

        if receiver_id != user_id:

            continue

        if message.get(
            "read",
            False,
        ):

            continue

        if not sender_id:

            continue

        counts[sender_id] = (
            counts.get(
                sender_id,
                0,
            )
            + 1
        )

    return {
        "success":
            True,

        "counts":
            counts,
    }


# =========================================================
# CREATE TEXT MESSAGE
# =========================================================

@app.post("/messages")
async def create_message(
    message: dict,
):

    global messages

    messages = read_json(
        MESSAGES_FILE,
        [],
    )

    sender_id = str(
        message.get(
            "sender_id",
            "",
        )
    ).strip()

    receiver_id = str(
        message.get(
            "receiver_id",
            "",
        )
    ).strip()

    text = str(
        message.get(
            "text",
            "",
        )
    ).strip()

    if (
        not sender_id
        or not receiver_id
        or not text
    ):

        return JSONResponse(
            {
                "success":
                    False,

                "message":
                    "Invalid message",
            },
            status_code=400,
        )

    message_id = str(
        message.get(
            "id",
            uuid.uuid4(),
        )
    )

    existing = next(
        (
            item

            for item in messages

            if str(
                item.get("id")
            )
            == message_id
        ),
        None,
    )

    if existing is not None:

        return {
            "success":
                True,

            "message":
                existing,
        }

    new_message = {

        "id":
            message_id,

        "sender_id":
            sender_id,

        "receiver_id":
            receiver_id,

        "text":
            text,

        "message_type":
            "text",

        "time":
            message.get(
                "time",
                current_time(),
            ),

        "created_at":
            message.get(
                "created_at",
                utc_now(),
            ),

        "delivered":
            False,

        "read":
            False,
    }

    delivered = (
        await manager.send_to_user(
            receiver_id,
            {
                "type":
                    "message",

                "message":
                    {
                        **new_message,
                        "delivered":
                            True,
                    },
            },
        )
    )

    new_message[
        "delivered"
    ] = delivered

    messages.append(
        new_message
    )

    write_json(
        MESSAGES_FILE,
        messages,
    )

    await manager.send_to_user(
        sender_id,
        {
            "type":
                "message_sent",

            "message":
                new_message,
        },
    )

    return {
        "success":
            True,

        "message":
            new_message,
    }


# =========================================================
# EDIT MESSAGE
# =========================================================

@app.put(
    "/messages/{message_id}"
)
async def edit_message(
    message_id: str,
    data: dict,
):

    global messages

    messages = read_json(
        MESSAGES_FILE,
        [],
    )

    user_id = str(
        data.get(
            "user_id",
            "",
        )
    ).strip()

    new_text = str(
        data.get(
            "text",
            "",
        )
    ).strip()

    if (
        not user_id
        or not new_text
    ):

        return JSONResponse(
            {
                "success":
                    False,

                "message":
                    "Invalid edit data",
            },
            status_code=400,
        )

    target = next(
        (
            item

            for item in messages

            if str(
                item.get("id")
            )
            == str(message_id)
        ),
        None,
    )

    if target is None:

        return JSONResponse(
            {
                "success":
                    False,

                "message":
                    "Message not found",
            },
            status_code=404,
        )

    if str(
        target.get(
            "sender_id",
            "",
        )
    ) != user_id:

        return JSONResponse(
            {
                "success":
                    False,

                "message":
                    "You can only edit your own messages",
            },
            status_code=403,
        )

    if target.get(
        "message_type",
        "text",
    ) != "text":

        return JSONResponse(
            {
                "success":
                    False,

                "message":
                    "Only text messages can be edited",
            },
            status_code=400,
        )

    target["text"] = (
        new_text
    )

    target["edited"] = True

    target["edited_at"] = (
        utc_now()
    )

    write_json(
        MESSAGES_FILE,
        messages,
    )

    event = {

        "type":
            "message_edited",

        "message":
            target,
    }

    await manager.send_to_user(
        target[
            "sender_id"
        ],
        event,
    )

    await manager.send_to_user(
        target[
            "receiver_id"
        ],
        event,
    )

    return {
        "success":
            True,

        "message":
            target,
    }


# =========================================================
# DELETE MESSAGE
# =========================================================

@app.delete(
    "/messages/{message_id}"
)
async def delete_message(
    message_id: str,
    user_id: str,
):

    global messages

    messages = read_json(
        MESSAGES_FILE,
        [],
    )

    user_id = str(
        user_id
    ).strip()

    target = next(
        (
            item

            for item in messages

            if str(
                item.get("id")
            )
            == str(message_id)
        ),
        None,
    )

    if target is None:

        return JSONResponse(
            {
                "success":
                    False,

                "message":
                    "Message not found",
            },
            status_code=404,
        )

    if str(
        target.get(
            "sender_id",
            "",
        )
    ) != user_id:

        return JSONResponse(
            {
                "success":
                    False,

                "message":
                    "You can only delete your own messages",
            },
            status_code=403,
        )

    messages = [

        item

        for item in messages

        if str(
            item.get("id")
        )
        != str(message_id)
    ]

    write_json(
        MESSAGES_FILE,
        messages,
    )

    event = {

        "type":
            "message_deleted",

        "message_id":
            str(message_id),
    }

    await manager.send_to_user(
        target[
            "sender_id"
        ],
        event,
    )

    await manager.send_to_user(
        target[
            "receiver_id"
        ],
        event,
    )

    return {
        "success":
            True,

        "message_id":
            str(message_id),
    }


# =========================================================
# UPLOAD FILE
# =========================================================

@app.post("/upload")
async def upload_file(
    file: UploadFile = File(...),
    sender_id: str = Form(...),
    receiver_id: str = Form(...),
):

    global messages

    sender_id = str(
        sender_id
    ).strip()

    receiver_id = str(
        receiver_id
    ).strip()

    if (
        not sender_id
        or not receiver_id
        or not file.filename
    ):

        return JSONResponse(
            {
                "success":
                    False,

                "message":
                    "اطلاعات فایل ناقص است",
            },
            status_code=400,
        )

    original_name = Path(
        file.filename
    ).name

    if not original_name:

        return JSONResponse(
            {
                "success":
                    False,

                "message":
                    "نام فایل نامعتبر است",
            },
            status_code=400,
        )

    extension = Path(
        original_name
    ).suffix.lower()

    content_type = (
        str(
            file.content_type
            or ""
        )
        .lower()
        .split(";")[0]
        .strip()
    )

    guessed_type = (
        mimetypes.guess_type(
            original_name
        )[0]
        or ""
    ).lower()

    extension_allowed = (
        extension
        in ALLOWED_EXTENSIONS
    )

    audio_type_allowed = (
        content_type.startswith(
            "audio/"
        )
        or
        guessed_type.startswith(
            "audio/"
        )
        or
        content_type
        in ALLOWED_AUDIO_TYPES
    )

    if (
        not extension_allowed
        and not audio_type_allowed
    ):

        return JSONResponse(
            {
                "success":
                    False,

                "message":
                    "این نوع فایل مجاز نیست",
            },
            status_code=400,
        )

    stored_name = (
        f"{uuid.uuid4().hex}"
        f"{extension}"
    )

    destination = (
        UPLOAD_DIR
        / stored_name
    )

    total = 0

    try:

        with destination.open(
            "wb"
        ) as output:

            while True:

                chunk = (
                    await file.read(
                        1024 * 1024
                    )
                )

                if not chunk:

                    break

                total += len(
                    chunk
                )

                if (
                    total
                    >
                    MAX_FILE_SIZE
                ):

                    try:

                        destination.unlink(
                            missing_ok=True
                        )

                    except Exception:

                        pass

                    return JSONResponse(
                        {
                            "success":
                                False,

                            "message":
                                "حداکثر حجم فایل ۱۰ مگابایت است",
                        },
                        status_code=413,
                    )

                output.write(
                    chunk
                )

    except Exception as error:

        try:

            destination.unlink(
                missing_ok=True
            )

        except Exception:

            pass

        print(
            f"[UPLOAD ERROR] "
            f"{error}"
        )

        return JSONResponse(
            {
                "success":
                    False,

                "message":
                    "آپلود فایل انجام نشد",
            },
            status_code=500,
        )

    final_content_type = (
        content_type
        or guessed_type
        or "application/octet-stream"
    )

    message = {

        "id":
            str(
                uuid.uuid4()
            ),

        "sender_id":
            sender_id,

        "receiver_id":
            receiver_id,

        "text":
            original_name,

        "message_type":
            "file",

        "file_name":
            original_name,

        "file_type":
            final_content_type,

        "file_size":
            total,

        "file_url":
            f"/uploads/{stored_name}",

        "time":
            current_time(),

        "created_at":
            utc_now(),

        "delivered":
            False,

        "read":
            False,
    }

    messages = read_json(
        MESSAGES_FILE,
        [],
    )

    messages.append(
        message
    )

    write_json(
        MESSAGES_FILE,
        messages,
    )

    delivered = (
        await manager.send_to_user(
            receiver_id,
            {
                "type":
                    "file",

                "message":
                    {
                        **message,
                        "delivered":
                            True,
                    },
            },
        )
    )

    message["delivered"] = (
        delivered
    )

    messages = read_json(
        MESSAGES_FILE,
        [],
    )

    for item in messages:

        if (
            str(
                item.get("id")
            )
            ==
            str(
                message["id"]
            )
        ):

            item["delivered"] = (
                delivered
            )

            break

    write_json(
        MESSAGES_FILE,
        messages,
    )

    await manager.send_to_user(
        sender_id,
        {
            "type":
                "message_sent",

            "message":
                message,
        },
    )

    return {
        "success":
            True,

        "message":
            message,
    }


# =========================================================
# WEBSOCKET
# =========================================================

@app.websocket(
    "/ws/{user_id}"
)
async def websocket_endpoint(
    websocket: WebSocket,
    user_id: str,
):

    user_id = str(
        user_id
    )

    await manager.connect(
        user_id,
        websocket,
    )

    set_user_status(
        user_id,
        "آنلاین",
    )

    for other_id in list(
        manager.active_connections.keys()
    ):

        if (
            str(other_id)
            == user_id
        ):

            continue

        await manager.send_to_user(
            other_id,
            {
                "type":
                    "online",

                "user_id":
                    user_id,

                "status":
                    "آنلاین",
            },
        )

    try:

        while True:

            data = (
                await websocket.receive_json()
            )

            if not isinstance(
                data,
                dict,
            ):

                continue

            event_type = data.get(
                "type",
                "",
            )

            # =================================================
            # MESSAGE
            # =================================================

            if event_type == "message":

                incoming = data.get(
                    "message",
                    {},
                )

                if not isinstance(
                    incoming,
                    dict,
                ):

                    continue

                sender_id = str(
                    incoming.get(
                        "sender_id",
                        user_id,
                    )
                )

                receiver_id = str(
                    incoming.get(
                        "receiver_id",
                        "",
                    )
                )

                text = str(
                    incoming.get(
                        "text",
                        "",
                    )
                ).strip()

                if (
                    not receiver_id
                    or not text
                ):

                    continue

                message_id = str(
                    incoming.get(
                        "id",
                        uuid.uuid4(),
                    )
                )

                messages = read_json(
                    MESSAGES_FILE,
                    [],
                )

                if any(
                    str(
                        item.get("id")
                    )
                    ==
                    message_id

                    for item in messages
                ):

                    continue

                new_message = {

                    "id":
                        message_id,

                    "sender_id":
                        sender_id,

                    "receiver_id":
                        receiver_id,

                    "text":
                        text,

                    "message_type":
                        "text",

                    "time":
                        incoming.get(
                            "time",
                            current_time(),
                        ),

                    "created_at":
                        incoming.get(
                            "created_at",
                            utc_now(),
                        ),

                    "delivered":
                        False,

                    "read":
                        False,
                }

                delivered = (
                    await manager.send_to_user(
                        receiver_id,
                        {
                            "type":
                                "message",

                            "message":
                                {
                                    **new_message,
                                    "delivered":
                                        True,
                                },
                        },
                    )
                )

                new_message[
                    "delivered"
                ] = delivered

                messages.append(
                    new_message
                )

                write_json(
                    MESSAGES_FILE,
                    messages,
                )

                await manager.send_to_user(
                    sender_id,
                    {
                        "type":
                            "message_sent",

                        "message":
                            new_message,
                    },
                )

            # =================================================
            # TYPING
            # =================================================

            elif event_type == "typing":

                receiver_id = str(
                    data.get(
                        "receiver_id",
                        "",
                    )
                )

                if receiver_id:

                    await manager.send_to_user(
                        receiver_id,
                        {
                            "type":
                                "typing",

                            "sender_id":
                                user_id,

                            "receiver_id":
                                receiver_id,

                            "is_typing":
                                bool(
                                    data.get(
                                        "is_typing",
                                        False,
                                    )
                                ),
                        },
                    )

            # =================================================
            # READ
            # =================================================

            elif event_type == "read":

                message_id = str(
                    data.get(
                        "message_id",
                        "",
                    )
                )

                if not message_id:

                    continue

                messages = read_json(
                    MESSAGES_FILE,
                    [],
                )

                target = next(
                    (
                        item

                        for item in messages

                        if str(
                            item.get(
                                "id"
                            )
                        )
                        ==
                        message_id
                    ),
                    None,
                )

                if target is None:

                    continue

                if str(
                    target.get(
                        "receiver_id",
                        "",
                    )
                ) != user_id:

                    continue

                target["read"] = True

                write_json(
                    MESSAGES_FILE,
                    messages,
                )

                await manager.send_to_user(
                    target[
                        "sender_id"
                    ],
                    {
                        "type":
                            "read",

                        "message_id":
                            message_id,
                    },
                )

                # به خود کاربر هم اطلاع می‌دهیم
                await manager.send_to_user(
                    user_id,
                    {
                        "type":
                            "read_confirmed",

                        "message_id":
                            message_id,
                    },
                )

            # =================================================
            # ONLINE
            # =================================================

            elif event_type == "online":

                status = str(
                    data.get(
                        "status",
                        "آنلاین",
                    )
                )

                set_user_status(
                    user_id,
                    status,
                )

                for other_id in list(
                    manager.active_connections.keys()
                ):

                    if (
                        str(other_id)
                        ==
                        user_id
                    ):

                        continue

                    await manager.send_to_user(
                        other_id,
                        {
                            "type":
                                "online",

                            "user_id":
                                user_id,

                            "status":
                                status,
                        },
                    )

            # =================================================
            # OFFLINE
            # =================================================

            elif event_type == "offline":

                set_user_status(
                    user_id,
                    "آفلاین",
                )

                for other_id in list(
                    manager.active_connections.keys()
                ):

                    if (
                        str(other_id)
                        ==
                        user_id
                    ):

                        continue

                    await manager.send_to_user(
                        other_id,
                        {
                            "type":
                                "online",

                            "user_id":
                                user_id,

                            "status":
                                "آفلاین",
                        },
                    )

            # =================================================
            # PING
            # =================================================

            elif event_type == "ping":

                await websocket.send_json(
                    {
                        "type":
                            "pong"
                    }
                )

    except WebSocketDisconnect:

        manager.disconnect(
            user_id,
            websocket,
        )

        if not manager.is_online(
            user_id
        ):

            set_user_status(
                user_id,
                "آفلاین",
            )

            for other_id in list(
                manager.active_connections.keys()
            ):

                if (
                    str(other_id)
                    ==
                    user_id
                ):

                    continue

                await manager.send_to_user(
                    other_id,
                    {
                        "type":
                            "online",

                        "user_id":
                            user_id,

                        "status":
                            "آفلاین",
                    },
                )

    except Exception as error:

        print(
            f"[WEBSOCKET ERROR] "
            f"user={user_id}: {error}"
        )

        manager.disconnect(
            user_id,
            websocket,
        )


# =========================================================
# DIRECT RUN
# =========================================================

if __name__ == "__main__":

    import uvicorn

    uvicorn.run(
        "backend.main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
    )