"""Бэкенд для КТ 5: вход, refresh-токен, защищённый /auth/me.

Access-токен живёт ACCESS_TTL секунд (по умолчанию 20), чтобы обновление было видно сразу.
Refresh-токен живёт 7 дней и одноразовый: при обновлении выдаётся новая пара, старый refresh гасится.
Запуск: uvicorn main:app --port 8000
"""
import os
import secrets
import time

import jwt
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

SECRET = os.environ.get("JWT_SECRET") or secrets.token_hex(32)
ACCESS_TTL = int(os.environ.get("ACCESS_TTL", "20"))
REFRESH_TTL = 7 * 24 * 3600
USERS = {"student": {"id": 1, "name": "Сергей Лебедев", "password": "react2026"}}
ISSUED_REFRESH: set[str] = set()

app = FastAPI(title="Session demo")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.environ.get(
        "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173"
    ).split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


class LoginIn(BaseModel):
    username: str
    password: str


class RefreshIn(BaseModel):
    refresh_token: str


class TokenPair(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class UserOut(BaseModel):
    id: int
    name: str
    username: str


def make_pair(username: str) -> TokenPair:
    now = int(time.time())
    access = jwt.encode({"sub": username, "type": "access", "iat": now, "exp": now + ACCESS_TTL}, SECRET, "HS256")
    jti = secrets.token_hex(8)
    refresh = jwt.encode({"sub": username, "type": "refresh", "jti": jti, "exp": now + REFRESH_TTL}, SECRET, "HS256")
    ISSUED_REFRESH.add(jti)
    return TokenPair(access_token=access, refresh_token=refresh)


def decode(token: str, kind: str) -> dict:
    try:
        data = jwt.decode(token, SECRET, algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "invalid token")
    if data.get("type") != kind:
        raise HTTPException(401, "wrong token type")
    return data


bearer = HTTPBearer(auto_error=False)


def current_user(cred: HTTPAuthorizationCredentials | None = Depends(bearer)) -> UserOut:
    if cred is None:
        raise HTTPException(401, "no token")
    username = decode(cred.credentials, "access")["sub"]
    u = USERS[username]
    return UserOut(id=u["id"], name=u["name"], username=username)


@app.post("/auth/login", response_model=TokenPair)
def login(body: LoginIn):
    u = USERS.get(body.username)
    if not u or not secrets.compare_digest(u["password"], body.password):
        raise HTTPException(401, "wrong username or password")
    return make_pair(body.username)


@app.post("/auth/refresh", response_model=TokenPair)
def refresh(body: RefreshIn):
    data = decode(body.refresh_token, "refresh")
    if data["jti"] not in ISSUED_REFRESH:
        raise HTTPException(401, "refresh token revoked")
    ISSUED_REFRESH.discard(data["jti"])
    return make_pair(data["sub"])


@app.post("/auth/logout", status_code=204)
def logout(body: RefreshIn):
    try:
        ISSUED_REFRESH.discard(decode(body.refresh_token, "refresh")["jti"])
    except HTTPException:
        pass


@app.get("/auth/me", response_model=UserOut)
def me(user: UserOut = Depends(current_user)):
    return user


@app.get("/secret-notes")
def notes(user: UserOut = Depends(current_user)):
    return [{"id": 1, "text": f"Заметка для {user.name}"}, {"id": 2, "text": f"Серверное время {int(time.time())}"}]
