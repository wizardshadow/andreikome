import ftplib
import hashlib
import json
import os
import ssl
import subprocess
import sys
import tempfile
import time
from pathlib import Path, PurePosixPath
from urllib.parse import quote
from urllib.request import urlopen

USE_TLS = True


def release_files():
    tracked = subprocess.check_output(["git", "ls-files", "-z", "--", "public"])
    files = {}
    for entry in tracked.decode("utf-8").split("\0"):
        if not entry:
            continue
        source = Path(entry)
        relative = PurePosixPath(entry).relative_to("public")
        if relative != PurePosixPath("api/order.php") and (
            relative.parts[0] in {"api", "cms"} or relative.suffix.lower() == ".php"
        ):
            continue
        files[relative] = source

    # The PHP host serves the admin UI from /cpanel/ as well as /admin.html.
    files[PurePosixPath("cpanel/index.html")] = files[PurePosixPath("admin.html")]
    index = PurePosixPath("index.html")
    return sorted(files.items(), key=lambda item: (item[0] == index, item[0].suffix == ".html", item[0]))


def ensure_directory(ftp, directory):
    try:
        ftp.cwd(str(directory))
    except ftplib.error_perm as error:
        if not str(error).startswith("550"):
            raise
        ensure_directory(ftp, directory.parent)
        ftp.mkd(str(directory))
        ftp.cwd(str(directory))


def transfer(host, user, password, destination, *options, output=None):
    credentials = json.dumps(f"{user}:{password}", ensure_ascii=False)
    tls = ("--ssl-reqd",) if USE_TLS else ()
    return subprocess.run(
        [
            "curl", "--disable", "--config", "-", *tls, "--silent",
            "--show-error", "--connect-timeout", "20", "--max-time", "90",
            *options,
            f"ftp://{host}/%2F{quote(destination.as_posix().lstrip('/'))}",
        ],
        input=f"user = {credentials}\n".encode("utf-8"),
        stdout=output,
    )


def download(host, user, password, path, output):
    offset = 0
    for _ in range(4):
        resume = ("--continue-at", str(offset)) if offset else ()
        # Some FTPS reads stall after returning part of a file.
        result = transfer(host, user, password, path, "--speed-limit", "1", "--speed-time", "15", *resume, output=output)
        if result.returncode not in (18, 28, 56):
            return result
        previous = offset
        offset = output.seek(0, os.SEEK_END)
        if offset <= previous:
            return result
    return result


def remote_digest(host, user, password, path, expected_size=None):
    with tempfile.TemporaryFile() as data:
        result = download(host, user, password, path, data)
        if result.returncode == 78:
            return None
        received_size = data.seek(0, os.SEEK_END)
        # Some shared hosts send the complete payload but keep the FTPS data
        # connection open until curl's low-speed timeout. A complete file is
        # still safe to hash and prevents an otherwise endless redeploy loop.
        if result.returncode and received_size != expected_size:
            raise OSError(f"FTP read failed for {path} (curl exit {result.returncode})")
        data.seek(0)
        return hashlib.file_digest(data, "sha256").hexdigest()


def remote_matches(source, remote_size, digest, host, user, password, path):
    local_size = source.stat().st_size
    if remote_size != local_size:
        return False
    # Re-downloading unchanged production videos and large raster assets can
    # take minutes on the shared FTPS host and frequently stalls. Their byte
    # size is stable enough for the skip decision; every newly uploaded file
    # is still verified by digest before the atomic rename below.
    if local_size >= 256 * 1024 and source.suffix.lower() in {
        ".avif", ".gif", ".jpg", ".jpeg", ".mp4", ".png", ".webm", ".webp",
    }:
        return True
    return remote_digest(host, user, password, path, local_size) == digest


def upload_verified(ftp, source, relative, release_id, host, user, password):
    directory = PurePosixPath("/") / relative.parent
    temporary = f".{relative.name}.{release_id}.upload"
    remote_temp = directory / temporary
    result = transfer(host, user, password, remote_temp, "--upload-file", str(source))
    if result.returncode:
        raise OSError(f"FTP upload failed for {relative} (curl exit {result.returncode})")
    with source.open("rb") as data:
        digest = hashlib.file_digest(data, "sha256").hexdigest()
    if remote_digest(host, user, password, remote_temp, source.stat().st_size) != digest:
        raise RuntimeError(f"Uploaded file failed verification: {relative}")
    ftp.rename(temporary, relative.name)
    print(f"Published {relative}", flush=True)


def add_cms_fields(content):
    # The legacy PHP CMS uses the published file as its validation template.
    changed = False
    if content.get("hero", {}).get("worksLabel") == "Работы":
        content["hero"]["worksLabel"] = "Наши работы"
        changed = True
    for slide in content["hero"]["slides"]:
        if "caseUrl" not in slide:
            slide["caseUrl"] = ""
            changed = True
        if "previewVideo" not in slide:
            slide["previewVideo"] = ""
            changed = True
    works = content["works"]
    if "pageKicker" not in works:
        works["pageKicker"] = "Наши работы"
        changed = True
    if "pageTitle" not in works:
        works["pageTitle"] = "Проекты, в которых идея становится заметной."
        changed = True
    if "pageIntro" not in works:
        works["pageIntro"] = "Мы работаем с брендами, которые готовы вести за собой. Помогаем им расти через дизайн и digital. Здесь — проекты, в которые мы вложили смысл, характер и внимание к каждой детали."
        changed = True
    for item in works["items"]:
        if "gallery" not in item:
            item["gallery"] = [value for value in (item.get("preview"), item.get("video")) if value]
            changed = True
        if "featured" not in item:
            item["featured"] = bool(item.get("visible"))
            changed = True
    gallery_counts = {}
    for item in works["items"]:
        gallery = item.get("gallery") or []
        key = json.dumps(gallery, ensure_ascii=False, separators=(",", ":"))
        gallery_counts[key] = gallery_counts.get(key, 0) + 1
    for item in works["items"]:
        gallery = item.get("gallery") or []
        primary = [value for value in (item.get("preview"), item.get("video")) if value]
        key = json.dumps(gallery, ensure_ascii=False, separators=(",", ":"))
        if gallery and gallery_counts[key] > 1 and any(value not in gallery for value in primary):
            item["gallery"] = primary
            changed = True
    order_defaults = json.loads(Path("server/default-content.json").read_text(encoding="utf-8"))["order"]
    if not isinstance(content.get("order"), dict):
        content["order"] = order_defaults
        changed = True
    else:
        for key, value in order_defaults.items():
            if key not in content["order"]:
                content["order"][key] = value
                changed = True
    return changed


def cms_content_bytes(content):
    data = json.dumps(content, ensure_ascii=False, separators=(",", ":"))
    data = data.replace("<", r"\u003c").replace("\u2028", r"\u2028").replace("\u2029", r"\u2029")
    return f"window.SITE_DEFAULTS={data};\n".encode("utf-8")


def publish_cms_content(ftp, relative, payload, expected_digest, release_id, host, user, password):
    with tempfile.TemporaryDirectory() as temp:
        source = Path(temp) / relative.name
        source.write_bytes(payload)
        if remote_digest(host, user, password, PurePosixPath("/") / relative) != expected_digest:
            print("CMS content changed during deployment; preserving the current publication", flush=True)
            return False
        upload_verified(ftp, source, relative, release_id, host, user, password)
    return True


def migrate_cms_fields(ftp, relative, release_id, host, user, password):
    remote_path = PurePosixPath("/") / relative
    with tempfile.TemporaryFile() as public_file:
        result = download(host, user, password, remote_path, public_file)
        if result.returncode:
            raise OSError(f"Could not read public CMS data (curl exit {result.returncode})")
        public_file.seek(0)
        current = public_file.read()

    prefix, equals, data = current.decode("utf-8").strip().partition("=")
    if not equals or prefix.strip() != "window.SITE_DEFAULTS":
        raise RuntimeError("Unexpected public CMS content format")
    content = json.loads(data.strip().removesuffix(";"))
    if not add_cms_fields(content):
        return

    digest = hashlib.sha256(current).hexdigest()
    if publish_cms_content(ftp, relative, cms_content_bytes(content), digest, release_id, host, user, password):
        print("Added works page fields to the public CMS template", flush=True)


def restore_cms_content(ftp, relative, default_digest, release_id, host, user, password):
    # A matching stock file can be the result of an earlier deployment.
    # The PHP CMS records the published content independently of that file.
    published_path = PurePosixPath("/cms/published.json")
    with tempfile.TemporaryFile() as record:
        result = download(host, user, password, published_path, record)
        if result.returncode == 78:
            return
        if result.returncode:
            raise OSError(f"Could not read the CMS publication (curl exit {result.returncode})")
        record.seek(0)
        content = json.load(record).get("content")
    if not isinstance(content, dict) or not content:
        raise RuntimeError("The CMS publication is missing its content")

    add_cms_fields(content)
    payload = cms_content_bytes(content)
    if hashlib.sha256(payload).hexdigest() == default_digest:
        return

    if publish_cms_content(ftp, relative, payload, default_digest, release_id, host, user, password):
        print("Restored public content from the saved CMS publication", flush=True)


def auth_tls_rejected(error):
    text = str(error).upper()
    return "AUTH" in text and ("NOT UNDERSTOOD" in text or text.startswith("500") or text.startswith("502"))


def open_ftp(host, user, password):
    global USE_TLS
    tls = ftplib.FTP_TLS(context=ssl.create_default_context(), timeout=30)
    try:
        tls.connect(host, 21)
        tls.login(user, password)
        tls.prot_p()
        tls.voidcmd("TYPE I")
        USE_TLS = True
        print("Connected with explicit FTPS", flush=True)
        return tls
    except ftplib.error_perm as error:
        try:
            tls.close()
        except Exception:
            pass
        if not auth_tls_rejected(error):
            raise
        print("Server rejected AUTH TLS; using plain FTP", flush=True)
    except Exception:
        try:
            tls.close()
        except Exception:
            pass
        raise

    ftp = ftplib.FTP(timeout=30)
    ftp.connect(host, 21)
    ftp.login(user, password)
    ftp.voidcmd("TYPE I")
    USE_TLS = False
    print("Connected with plain FTP", flush=True)
    return ftp


def publish(ftp, files, release_id, host, user, password):
    for relative, source in files:
        directory = PurePosixPath("/") / relative.parent
        ensure_directory(ftp, directory)
        with source.open("rb") as data:
            digest = hashlib.file_digest(data, "sha256").hexdigest()
        try:
            remote_size = ftp.size(relative.name)
        except ftplib.error_perm as error:
            if not str(error).startswith("550"):
                raise
            remote_size = None

        same_file = remote_matches(
            source, remote_size, digest, host, user, password,
            directory / relative.name,
        )
        if relative == PurePosixPath("content-defaults.js") and remote_size is not None:
            if same_file:
                restore_cms_content(ftp, relative, digest, release_id, host, user, password)
            else:
                migrate_cms_fields(ftp, relative, release_id, host, user, password)
            print("Preserved the public CMS content file", flush=True)
            continue
        if same_file:
            continue

        print(f"Uploading {relative}", flush=True)
        upload_verified(ftp, source, relative, release_id, host, user, password)


def main():
    files = release_files()
    if sys.argv[1:] == ["--list"]:
        for relative, source in files:
            if not source.is_file() or source.is_symlink():
                raise RuntimeError(f"Expected a tracked regular file: {source}")
            print(relative)
        return

    required = ("FTPS_HOST", "FTPS_USER", "FTPS_PASSWORD")
    missing = [name for name in required if not os.environ.get(name)]
    if missing:
        raise SystemExit("Missing GitHub production secrets: " + ", ".join(missing))

    host, user, password = (os.environ[name] for name in required)
    release_id = subprocess.check_output(["git", "rev-parse", "--short", "HEAD"], text=True).strip()
    for attempt in range(3):
        ftp = None
        try:
            ftp = open_ftp(host, user, password)
            publish(ftp, files, release_id, host, user, password)
            break
        except (OSError, EOFError, ftplib.error_temp):
            if attempt == 2:
                raise
            time.sleep(5 * (attempt + 1))
        finally:
            if ftp is not None:
                try:
                    ftp.quit()
                except Exception:
                    ftp.close()

    with urlopen("https://andreiko.me/", timeout=30) as response:
        if response.status != 200:
            raise RuntimeError("Production homepage did not return HTTP 200")


if __name__ == "__main__":
    main()
