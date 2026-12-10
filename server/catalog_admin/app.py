"""Catalog editor and published catalog for the test host."""
import hashlib
import io
import json
import os
import re
import secrets
import sqlite3
from contextlib import contextmanager, closing
from datetime import timedelta
from pathlib import Path
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

from flask import (
    Flask, abort, flash, redirect, render_template, request, send_from_directory, session,
    Response,
)
from PIL import Image, ImageOps

HERE = Path(__file__).resolve().parent
DIST = HERE.parents[1] / "dist"


def containers(catalog):
    for section in catalog["sections"]:
        yield section
        yield from section["groups"]


def card_photos(card):
    if "images" in card:
        return card["images"]
    return [card["image"]] if card.get("image") else []


def photo_url(image, preview=False):
    if image.startswith("upload:"):
        return ("/admin/photo/" if preview else "/catalog-photo/") + image[7:]
    return "/" + image


def public_photos(catalog):
    return {
        image
        for section in catalog["sections"] if not section["hidden"]
        for group in [section, *section["groups"]]
        for card in group["cards"] if not card["hidden"]
        for image in card_photos(card)
    }


def create_app():
    origin = os.environ["CATALOG_ORIGIN"]
    parsed = urlsplit(origin)
    if origin != f"{parsed.scheme}://{parsed.netloc}" or not parsed.hostname or parsed.username:
        raise ValueError("CATALOG_ORIGIN must be an origin without a trailing slash")
    if parsed.scheme != "https" and not (
        parsed.scheme == "http" and parsed.hostname in {"localhost", "127.0.0.1"}
    ):
        raise ValueError("CATALOG_ORIGIN must use HTTPS outside localhost")
    secret = os.environ["CATALOG_SESSION_SECRET"]
    if len(secret) < 32:
        raise ValueError("CATALOG_SESSION_SECRET must have at least 32 characters")
    client_id = os.environ["CATALOG_YANDEX_CLIENT_ID"]
    client_secret = os.environ["CATALOG_YANDEX_CLIENT_SECRET"]
    callback = origin + "/admin/auth/yandex/callback"
    price_endpoint = os.getenv("CATALOG_PRICE_ENDPOINT", "").strip()
    if price_endpoint and not re.fullmatch(r"https://script\.google\.com/macros/s/[a-zA-Z0-9_-]+/exec", price_endpoint):
        raise ValueError("CATALOG_PRICE_ENDPOINT must be an Apps Script /exec URL")
    state_path = Path(os.environ["CATALOG_DATA_DIR"])
    state_path.mkdir(parents=True, exist_ok=True)
    db_path = state_path / "catalog.sqlite3"
    app = Flask(__name__, static_folder=None)
    app.config.update(
        SECRET_KEY=secret, SESSION_COOKIE_NAME="catalog_yandex_session",
        SESSION_COOKIE_SECURE=parsed.scheme == "https", SESSION_COOKIE_SAMESITE="Lax",
        PERMANENT_SESSION_LIFETIME=timedelta(hours=8), MAX_CONTENT_LENGTH=30 * 1024 * 1024,
    )

    @contextmanager
    def database(write=False):
        with closing(sqlite3.connect(db_path, timeout=15)) as db, db:
            if write:
                db.execute("BEGIN IMMEDIATE")
            yield db

    seed = (HERE / "seed.json").read_text(encoding="utf-8")
    with database(write=True) as db:
        db.execute("""CREATE TABLE IF NOT EXISTS catalog (
            id INTEGER PRIMARY KEY, draft TEXT NOT NULL, published TEXT NOT NULL,
            previous TEXT, revision INTEGER NOT NULL
        )""")
        db.execute("CREATE TABLE IF NOT EXISTS images (id TEXT PRIMARY KEY, data BLOB NOT NULL)")
        db.execute("INSERT OR IGNORE INTO catalog VALUES (1, ?, ?, NULL, 0)", (seed, seed))

    def allowed(email):
        emails = os.environ.get("CATALOG_ADMIN_EMAILS", "").split(",")
        return bool(email) and email in {entry.strip().lower() for entry in emails}

    def yandex_json(url, *, data=None, token=None):
        headers = {"Authorization": f"OAuth {token}"} if token else {}
        outgoing = Request(url, urlencode(data).encode() if data else None, headers)
        with urlopen(outgoing, timeout=10) as response:
            return json.load(response)

    @app.after_request
    def response_headers(response):
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        if request.path.startswith("/admin"):
            response.headers["Cache-Control"] = "no-store"
            response.headers["X-Robots-Tag"] = "noindex"
            response.headers["Referrer-Policy"] = "no-referrer"
        if os.getenv("CATALOG_NOINDEX", "true") == "true" and response.mimetype == "text/html":
            response.headers["X-Robots-Tag"] = "noindex"
        return response

    @app.before_request
    def admin_access():
        if not request.path.startswith("/admin/"):
            return
        if request.endpoint in {"login", "yandex_login", "yandex_callback"}:
            return
        if not allowed(session.get("email")):
            session.clear()
            return redirect("/admin/login") if request.method == "GET" else abort(403)
        if request.method == "POST":
            csrf = session.get("csrf")
            if not csrf or not secrets.compare_digest(csrf.encode(), request.form.get("csrf", "").encode()):
                abort(403)

    @app.get("/admin/login")
    def login():
        return render_template("login.html")

    @app.get("/admin/auth/yandex")
    def yandex_login():
        from base64 import urlsafe_b64encode

        session.clear()
        verifier = secrets.token_urlsafe(48)
        session.update(oauth=secrets.token_urlsafe(32), verifier=verifier)
        challenge = urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
        query = urlencode({
            "client_id": client_id, "redirect_uri": callback, "response_type": "code",
            "scope": "login:email", "state": session["oauth"],
            "code_challenge": challenge, "code_challenge_method": "S256", "force_confirm": "yes",
        })
        return redirect("https://oauth.yandex.ru/authorize?" + query)

    @app.get("/admin/auth/yandex/callback")
    def yandex_callback():
        state = session.pop("oauth", "")
        verifier = session.pop("verifier", "")
        code = request.args.get("code")
        if not state or not verifier or not code or not secrets.compare_digest(state.encode(), request.args.get("state", "").encode()):
            abort(400, "Не удалось подтвердить сессию входа. Откройте /admin/ и повторите вход.")
        try:
            token = yandex_json("https://oauth.yandex.ru/token", data={
                "code": code, "client_id": client_id, "client_secret": client_secret,
                "redirect_uri": callback, "grant_type": "authorization_code", "code_verifier": verifier,
            })
            user = yandex_json("https://login.yandex.ru/info?format=json", token=token["access_token"])
        except (OSError, ValueError, KeyError):
            abort(502, "Не удалось подтвердить вход через Яндекс ID.")
        email = (user.get("default_email") or "").strip().lower()
        if not allowed(email):
            abort(403, "Этот аккаунт не имеет доступа к админке.")
        session.clear()
        session.permanent = True
        session.update(email=email, csrf=secrets.token_urlsafe(32))
        return redirect("/admin/")

    def snapshot(column):
        with database() as db:
            row = db.execute("SELECT draft, published, previous, revision FROM catalog").fetchone()
        return json.loads(row[column]) if row[column] else None, row[3], bool(row[2])

    @app.get("/admin/")
    def editor():
        draft, revision, rollback = snapshot(0)
        return render_template("editor.html", catalog=draft, revision=revision, rollback=rollback,
                               csrf=session["csrf"], email=session["email"],
                               card_photos=card_photos, photo_url=lambda image: photo_url(image, True))

    @app.post("/admin/logout")
    def logout():
        session.clear()
        return redirect("/admin/login")

    def configure_price_form(page, preview=False):
        endpoint = "" if preview else price_endpoint
        return re.sub(r'data-endpoint="[^"]*"', f'data-endpoint="{endpoint}"', page)

    def render_catalog(draft, preview=False):
        source = (DIST / "catalog.html").read_text(encoding="utf-8")
        before, tail = source.split("<!-- catalog:begin -->", 1)
        _, after = tail.split("<!-- catalog:end -->", 1)
        content = render_template(
            "catalog_content.html", catalog=draft, preview=preview,
            card_photos=card_photos, photo_url=lambda image: photo_url(image, preview),
        )
        page = re.sub(r'(href|src)="\./', r'\1="/', before + content + after)
        return configure_price_form(page, preview)

    @app.get("/admin/preview")
    def preview():
        return render_catalog(snapshot(0)[0], preview=True)

    @app.get("/catalog.html")
    def catalog_page():
        return render_catalog(snapshot(1)[0]), 200, {"Cache-Control": "no-cache"}

    @app.get("/admin/photo/<key>")
    @app.get("/catalog-photo/<key>")
    def photo(key):
        if not re.fullmatch(r"[a-f0-9]{64}", key):
            abort(404)
        with database() as db:
            if request.path.startswith("/catalog-photo/"):
                published = json.loads(db.execute("SELECT published FROM catalog").fetchone()[0])
                if "upload:" + key not in public_photos(published):
                    abort(404)
            row = db.execute("SELECT data FROM images WHERE id=?", (key,)).fetchone()
        if not row:
            abort(404)
        return Response(row[0], mimetype="image/webp", headers={"Cache-Control": "no-store"})

    @app.get("/")
    @app.get("/<path:filename>")
    def static(filename="index.html"):
        if filename in {"index.html", "water.html"}:
            return configure_price_form((DIST / filename).read_text(encoding="utf-8"))
        return send_from_directory(DIST, filename)

    @app.post("/admin/change")
    def change():
        try:
            with database(write=True) as db:
                raw, revision = db.execute("SELECT draft, revision FROM catalog").fetchone()
                if request.form.get("revision") != str(revision):
                    raise ValueError("Черновик изменился. Откройте форму заново.")
                catalog = json.loads(raw)
                action = request.form.get("action")
                if action == "publish":
                    render_catalog(catalog)
                    db.execute("UPDATE catalog SET previous=published, published=draft, revision=revision+1")
                elif action == "rollback":
                    db.execute("UPDATE catalog SET published=previous, previous=published, revision=revision+1 WHERE previous IS NOT NULL")
                else:
                    mutate(catalog, request.form, request.files.getlist("image"), db)
                    db.execute("UPDATE catalog SET draft=?, revision=revision+1",
                               (json.dumps(catalog, ensure_ascii=False),))
        except ValueError as error:
            flash(str(error), "error")
        else:
            flash({"publish": "Каталог опубликован.", "rollback": "Предыдущая версия восстановлена."}
                  .get(action, "Черновик сохранён."))
        return redirect("/admin/")

    return app


def locate(items, key):
    for index, item in enumerate(items):
        if str(item["id"]) == key:
            return index, item
    raise ValueError("Запись не найдена.")


def move(items, index, direction):
    if direction not in {"up", "down"}:
        raise ValueError("Выберите направление перемещения.")
    target = index + (-1 if direction == "up" else 1)
    if 0 <= target < len(items):
        items[index], items[target] = items[target], items[index]


def image_upload(upload, db):
    try:
        with Image.open(upload.stream, formats=["JPEG", "PNG", "WEBP"]) as image:
            if image.width * image.height > 16_000_000:
                raise ValueError("Фото должно быть не больше 16 мегапикселей.")
            image = ImageOps.exif_transpose(image)
            image.thumbnail((1600, 1600))
            output = io.BytesIO()
            image.convert("RGBA" if "A" in image.getbands() else "RGB").save(output, "WEBP", quality=85)
    except (OSError, Image.DecompressionBombError):
        raise ValueError("Загрузите корректное фото JPEG, PNG или WebP.") from None
    data = output.getvalue()
    key = hashlib.sha256(data).hexdigest()
    db.execute("INSERT OR IGNORE INTO images VALUES (?, ?)", (key, data))
    return "upload:" + key


def mutate(catalog, form, uploads, db):
    sections = catalog["sections"]
    action = form.get("action")
    title = form.get("title", "").strip()
    if action in {"add_section", "edit_section", "add_group", "edit_group", "save_card"}:
        if not title or len(title) > 160:
            raise ValueError("Введите название длиной до 160 символов.")
    if action == "add_section":
        sections.append(dict(id="section-" + secrets.token_hex(8), title=title, hidden=False, cards=[], groups=[]))
        return
    if action in {"delete_card", "move_card", "save_card"}:
        change_card(catalog, form, uploads, db)
        return
    section_index, section = locate(sections, form.get("section"))
    if action == "edit_section":
        section.update(title=title, hidden="hidden" in form)
    elif action == "move_section":
        move(sections, section_index, form.get("direction"))
    elif action == "delete_section":
        cards = [*section["cards"], *(card for group in section["groups"] for card in group["cards"])]
        if cards:
            _, target = locate(list(containers(catalog)), form.get("destination"))
            if any(target is item for item in [section, *section["groups"]]):
                raise ValueError("Выберите место в другом разделе.")
            target["cards"].extend(cards)
        sections.pop(section_index)
    elif action == "add_group":
        section["groups"].append(dict(id="group-" + secrets.token_hex(8), title=title, cards=[]))
    elif action in {"edit_group", "move_group", "delete_group"}:
        groups = section["groups"]
        index, group = locate(groups, form.get("group"))
        if action == "edit_group":
            group["title"] = title
        elif action == "move_group":
            move(groups, index, form.get("direction"))
        else:
            section["cards"].extend(group["cards"])
            groups.pop(index)
    else:
        raise ValueError("Неизвестное действие.")


def change_card(catalog, form, uploads, db):
    action = form["action"]
    current = form.get("card")
    all_containers = list(containers(catalog))
    if current:
        _, source = locate(all_containers, form.get("source"))
        index, card = locate(source["cards"], current)
        if action == "delete_card":
            source["cards"].pop(index)
            return
        if action == "move_card":
            move(source["cards"], index, form.get("direction"))
            return
    else:
        if action != "save_card":
            raise ValueError("Карточка не выбрана.")
        card = dict(id=catalog["next_id"], image="", offer=False)
        catalog["next_id"] += 1
        source = None
    _, target = locate(all_containers, form.get("destination"))
    description, specs = (form.get(field, "").strip() for field in ("description", "specs"))
    if max(len(description), len(specs)) > 4000:
        raise ValueError("Описание и характеристики должны содержать до 4000 символов каждое.")
    removed = set(form.getlist("remove_image"))
    images = [image for image in card_photos(card) if image not in removed]
    uploads = [upload for upload in uploads if upload.filename]
    if len(images) + len(uploads) > 10:
        raise ValueError("В карточке может быть не больше 10 фото.")
    images.extend(image_upload(upload, db) for upload in uploads)
    card["images"] = list(dict.fromkeys(images))
    card["image"] = card["images"][0] if card["images"] else ""
    card.update(title=form["title"].strip(), description=description, specs=specs, hidden="hidden" in form)
    if source is not target:
        if source is not None:
            source["cards"].pop(index)
        target["cards"].append(card)
