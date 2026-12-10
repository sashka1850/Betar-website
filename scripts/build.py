import os
from html import escape
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]


def render_block(page, name, content):
    opening = f"<!-- shared:{name} -->"
    closing = f"<!-- /shared:{name} -->"
    before, block = page.split(opening, 1)
    _, after = block.split(closing, 1)
    return f"{before}{opening}\n{content.strip()}\n{closing}{after}"


for filename in ("index.html", "catalog.html"):
    path = ROOT / "dist" / filename
    page = path.read_text(encoding="utf-8")
    for name in ("favicon", "header", "header-icons", "price-dialog", "footer"):
        content = (ROOT / "templates" / f"{name}.html").read_text(encoding="utf-8")
        content = content.replace("{{home}}", "" if filename == "index.html" else "./index.html")
        page = render_block(page, name, content)
    path.write_text(page, encoding="utf-8")


# GitHub Pages links to the HTTPS host without embedding sign-in or credentials.
test_origin = os.getenv("CATALOG_TEST_ORIGIN", "").strip()
test_page = (ROOT / "templates" / "catalog-test.html").read_text(encoding="utf-8")
if test_origin:
    url = urlsplit(test_origin)
    if url.scheme != "https" or not url.hostname or url.username or test_origin != f"https://{url.netloc}":
        raise ValueError("CATALOG_TEST_ORIGIN must be an HTTPS origin without a trailing slash")
    host = escape(test_origin, quote=True)
    links = (
        f'<p><a href="{host}/catalog.html">Открыть тестовый каталог</a></p>'
        f'<p><a href="{host}/admin/">Войти в админку через Яндекс ID</a></p>'
    )
else:
    links = "<p>Адрес тестового сервера пока не подключён.</p>"
(ROOT / "dist" / "catalog-test.html").write_text(
    test_page.replace("<!-- catalog-test-status -->", links), encoding="utf-8"
)
