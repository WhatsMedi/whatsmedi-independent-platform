#!/usr/bin/env python3
"""LOCAL DEVELOPMENT ONLY: route-aware static preview for the existing WhatsMedi site.

Maps extensionless clean routes to existing .html files and /index.html, without
creating fake page/API responses, serving directory listings, or reading hidden files.
Does NOT connect WACRM, Supabase, authentication or production infrastructure.
"""
import argparse
import io
import mimetypes
import posixpath
import re
import shutil
import tempfile
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path, PurePosixPath
from urllib.parse import unquote, urlsplit

LIVE_RELOAD = False

ALLOWED_EXT = {
    '.html', '.css', '.js', '.mjs', '.json', '.txt', '.xml', '.webmanifest',
    '.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.svg', '.ico',
    '.woff', '.woff2', '.ttf', '.otf', '.mp4', '.webm', '.pdf',
}
BLOCKED_NAMES = {'node_modules', '__pycache__', 'backups', '_backups', '.git', '.vercel',
                 'private', 'secrets', 'recovery', 'evidence'}

BRAND_HEAD = (
    '<meta name="theme-color" content="#10243A">'
    '<link rel="icon" type="image/png" sizes="32x32" href="/brand/favicon-32x32.png?v=20261013">'
    '<link rel="icon" type="image/png" sizes="16x16" href="/brand/favicon-16x16.png?v=20261013">'
    '<link rel="apple-touch-icon" sizes="180x180" href="/brand/apple-touch-icon-180x180.png?v=20261013">'
    '<link rel="manifest" href="/site.webmanifest?v=20261013">'
    '<script src="/wm-brand-registry.js?v=20261013"></script>'
)

def decorate_html(raw: str):
    """Add the one local-review shell and authentic WhatsMedi document head."""
    # Two legacy route aliases are intentionally redirect documents rather than
    # full pages. Give them a valid document head so branding stays consistent
    # during the redirect without turning either alias into a fake page.
    if '</head>' not in raw.lower():
        raw = re.sub(r'^\s*<!doctype[^>]*>', '', raw, count=1, flags=re.I)
        raw = '<!doctype html><html lang="en"><head>' + raw + '</head><body></body></html>'
    raw = re.sub(r'<link\b[^>]*\brel=["\'][^"\']*(?:icon|manifest)[^"\']*["\'][^>]*>', '', raw, flags=re.I)
    raw = re.sub(r'<meta\b[^>]*\bname=["\']theme-color["\'][^>]*>', '', raw, flags=re.I)
    raw = raw.replace('</head>', BRAND_HEAD + '</head>')
    # Centralize the presentation layer on every recovered route. Some pages
    # reference older copies of these same files; remove only those duplicate
    # links and add one current shared pair instead.
    raw = re.sub(r'<link\b[^>]*\bhref=["\'][^"\']*wm-master-home\.css[^"\']*["\'][^>]*>', '', raw, flags=re.I)
    raw = re.sub(r'<link\b[^>]*\bhref=["\'][^"\']*wm-unified\.css[^"\']*["\'][^>]*>', '', raw, flags=re.I)
    raw = raw.replace('</head>', '<link rel="stylesheet" href="/wm-master-home.css?v=universal7"><link rel="stylesheet" href="/wm-unified.css?v=universal7"></head>')
    # Older local visual passes inserted this bootstrap in <head>.
    # Remove every prior copy and append one final shell after page scripts.
    raw = re.sub(r'<script\b[^>]*\bsrc=["\'][^"\']*(?:i18n-dictionary|i18n|wm-i18n(?:-catalog)?)\.js[^"\']*["\'][^>]*>\s*</script>', '', raw, flags=re.I)
    raw = re.sub(r'<script\b[^>]*\bsrc=["\'][^"\']*wm-global-shell\.js[^"\']*["\'][^>]*>\s*</script>', '', raw, flags=re.I)
    shell = '<script src="/i18n-dictionary.js?v=20261016"></script><script src="/wm-i18n-catalog.js?v=20261016"></script><script src="/wm-i18n.js?v=20261016"></script><script src="/wm-global-shell.js?v=universal6"></script>'
    live_reload = ('<script>(function(){let t="";async function p(){try{const r=await fetch("/__wm_live_reload_token",{cache:"no-store"});const n=await r.text();if(t&&n!==t)location.reload();t=n}catch(e){}}p();setInterval(p,1000)})();</script>' if LIVE_RELOAD else '')
    if '</body>' in raw:
        return raw.replace('</body>', shell + live_reload + '</body>')
    # A few recovered legacy pages end in corrupted bytes. Bootstrap from
    # <head> before that unreadable tail rather than changing their evidence.
    return raw.replace('</head>', '<script defer src="/i18n-dictionary.js?v=20261016"></script><script defer src="/wm-i18n-catalog.js?v=20261016"></script><script defer src="/wm-i18n.js?v=20261016"></script><script defer src="/wm-global-shell.js?v=universal6"></script></head>') + shell + live_reload


def export_static(root: Path, output: Path) -> int:
    """Export the exact production document form used by the local preview.

    The route-aware preview deliberately decorates recovered HTML before it is
    served. Static hosting must receive that same decorated document, but must
    never receive the localhost-only live reload polling script. The exporter
    copies only public, allowed files and refuses to reuse an existing output
    directory so it cannot overwrite source or preservation material.
    """
    root = root.resolve()
    output = output.resolve()
    if output == root or root in output.parents:
        raise ValueError('export output must be outside the source root')
    if output.exists() and any(output.iterdir()):
        raise ValueError('export output must be a new or empty directory')
    output.mkdir(parents=True, exist_ok=True)

    copied = 0
    for source in root.rglob('*'):
        if not source.is_file():
            continue
        relative = source.relative_to(root)
        if any(part.startswith('.') or part.lower() in BLOCKED_NAMES for part in relative.parts):
            continue
        if source.suffix.lower() not in ALLOWED_EXT:
            continue
        destination = output / relative
        destination.parent.mkdir(parents=True, exist_ok=True)
        if source.suffix.lower() == '.html':
            destination.write_text(decorate_html(source.read_text(encoding='utf8')), encoding='utf8')
        else:
            shutil.copy2(source, destination)
        copied += 1
    return copied

def resolve_asset(root: Path, raw_url: str):
    """Return existing public asset, or None. Never fall back to homepage for missing routes."""
    raw_path = urlsplit(raw_url).path
    if '%2f' in raw_path.lower() or '%5c' in raw_path.lower():
        return None
    path = unquote(raw_path)
    if '\\' in path or '\x00' in path:
        return None
    components = PurePosixPath(path).parts
    if any(p in ('..', '.') or p.startswith('.') or p.lower() in BLOCKED_NAMES
           for p in components if p != '/'):
        return None
    clean = path.lstrip('/').rstrip('/')
    if clean.startswith('api/') or clean == 'api':
        return None  # Never fake or silently route backend requests to static HTML.
    candidates = ([root / 'index.html'] if not clean else
                  [root / (clean + '.html'), root / clean / 'index.html', root / clean])
    for file in candidates:
        file = file.resolve()
        try:
            file.relative_to(root)
        except ValueError:
            continue
        if file.is_file() and file.suffix.lower() in ALLOWED_EXT:
            if any(part.startswith('.') or part.lower() in BLOCKED_NAMES
                   for part in file.relative_to(root).parts):
                continue
            return file
    return None

class Handler(SimpleHTTPRequestHandler):
    root = None
    def send_head(self):
        if self.path.split('?', 1)[0] == '/__wm_live_reload_token':
            if not LIVE_RELOAD:
                self.send_error(404, 'Development reload unavailable')
                return None
            token = str(max((p.stat().st_mtime_ns for p in self.root.rglob('*') if p.is_file() and not any(part in BLOCKED_NAMES for part in p.relative_to(self.root).parts)), default=0)).encode('ascii')
            self.send_response(200)
            self.send_header('Content-Type', 'text/plain; charset=utf-8')
            self.send_header('Content-Length', str(len(token)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            return io.BytesIO(token)
        target = resolve_asset(self.root, self.path)
        if target is None:
            self.send_error(404, 'Website route or asset not found')
            return None
        try:
            f = target.open('rb')
        except OSError:
            self.send_error(404, 'Website route or asset not found')
            return None
        content_length = target.stat().st_size
        if target.suffix.lower() == '.html':
            raw = decorate_html(f.read().decode('utf8'))
            f.close()
            encoded = raw.encode('utf8')
            f = io.BytesIO(encoded)
            content_length = len(encoded)
        self.send_response(200)
        self.send_header('Content-Type', self.guess_type(str(target)))
        self.send_header('Content-Length', str(content_length))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        return f


def self_test(root: Path | None = None):
    with tempfile.TemporaryDirectory() as d:
        fixture_root = Path(d).resolve()
        names = ['index.html', 'find-pharmacy.html', 'refill.html',
                 'my-pharmacy.html', 'partner/onboarding.html',
                 'partner/login.html', 'partner/index.html',
                 'pharmacy/upload.html', 'pharmacy/medicine-list.html',
                 'pharmacy/order/index.html', 'pharmacy-marketplace.html',
                 'pharmacy-marketplace/pharmacy.html', 'style.css', '.env']
        for name in names:
            p = fixture_root / name
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text('test', encoding='utf8')
        cases = {
            '/': 'index.html',
            '/find-pharmacy?lat=1&lng=2': 'find-pharmacy.html',
            '/refill': 'refill.html',
            '/my-pharmacy': 'my-pharmacy.html',
            '/partner/onboarding': 'partner/onboarding.html',
            '/partner/login': 'partner/login.html',
            '/partner': 'partner/index.html',
            '/pharmacy/upload': 'pharmacy/upload.html',
            '/pharmacy/medicine-list': 'pharmacy/medicine-list.html',
            '/pharmacy/order': 'pharmacy/order/index.html',
            '/pharmacy-marketplace/': 'pharmacy-marketplace.html',
            '/pharmacy-marketplace/#smart-match': 'pharmacy-marketplace.html',
            '/pharmacy-marketplace/pharmacy': 'pharmacy-marketplace/pharmacy.html',
            '/style.css': 'style.css',
        }
        for url, expected in cases.items():
            actual = resolve_asset(fixture_root, url)
            assert actual == fixture_root / expected, (url, actual, expected)
        for url in ['/api/pharmacy', '/no-such-page', '/.env', '/.git/config',
                    '/partner/../../.env', '/partner/%2e%2e/%2eenv',
                    '/pharmacy%2f..%2f.env']:
            assert resolve_asset(fixture_root, url) is None, url
    decorated = decorate_html('<html><head><meta name="theme-color" content="#25D366"><link rel="icon" href="/favicon.svg"><link rel="manifest" href="/site.webmanifest"><script defer src="/i18n.js"></script></head><body>ok</body></html>')
    assert '/favicon.svg' not in decorated
    assert decorated.count('/brand/favicon-32x32.png?v=20261013') == 1
    assert decorated.count('/wm-global-shell.js?v=universal6') == 1
    assert decorated.count('/wm-i18n.js?v=20261016') == 1
    assert 'src="/i18n.js"' not in decorated
    with tempfile.TemporaryDirectory() as d:
        export_fixture = Path(d).resolve()
        (export_fixture / 'index.html').write_text('<html><head></head><body>preview</body></html>', encoding='utf8')
        (export_fixture / 'brand.css').write_text('body{}', encoding='utf8')
        (export_fixture / '.env').write_text('must-not-export', encoding='utf8')
        # Keep the export sibling unique as well: the fixture directory is
        # cleaned by TemporaryDirectory, while a fixed sibling name would not
        # be and could contaminate the next isolated test run.
        exported = Path(str(export_fixture) + '-export')
        global LIVE_RELOAD
        previous_live_reload = LIVE_RELOAD
        LIVE_RELOAD = False
        try:
            assert export_static(export_fixture, exported) == 2
        finally:
            LIVE_RELOAD = previous_live_reload
        rendered = (exported / 'index.html').read_text(encoding='utf8')
        assert 'wm-brand-registry.js?v=20261013' in rendered
        assert 'wm-master-home.css?v=universal7' in rendered
        assert 'wm-unified.css?v=universal7' in rendered
        assert 'wm-global-shell.js?v=universal6' in rendered
        assert '__wm_live_reload_token' not in rendered
        assert not (exported / '.env').exists()
    if root:
        for asset in ('wm-brand-registry.js', 'brand/favicon-16x16.png', 'brand/favicon-32x32.png', 'brand/apple-touch-icon-180x180.png', 'brand/icon-192x192.png', 'brand/icon-512x512.png'):
            assert (root / asset).is_file(), asset
        assert '/favicon.svg' not in (root / 'site.webmanifest').read_text(encoding='utf8')
        shell_source = (root / 'wm-global-shell.js').read_text(encoding='utf8')
        footer_source = (root / 'site-shell.js').read_text(encoding='utf8')
        assert 'id="wm-master-header"' in shell_source
        assert 'whatsmedi-header-light-800x200.png' in shell_source
        assert 'whatsmedi-header-dark-800x200.png' in footer_source
        assert '/favicon.svg' not in footer_source
    print(f'PASS: {len(cases)} clean URL cases, 7 negative/security checks, and brand-head regression checks')


def main():
    global LIVE_RELOAD
    parser = argparse.ArgumentParser(description='Existing WhatsMedi source, clean-URL local preview (NOT a backend)')
    parser.add_argument('--root', type=Path, help='EXISTING Master Website src directory')
    parser.add_argument('--port', type=int, default=3010)
    parser.add_argument('--live-reload', action='store_true', help='LOCAL DEVELOPMENT ONLY: inject localhost polling reload script')
    parser.add_argument('--export-static', type=Path, metavar='DIRECTORY',
                        help='Export the production-static form of the existing source (never includes live reload)')
    parser.add_argument('--self-test', action='store_true')
    args = parser.parse_args()
    if args.self_test:
        self_test(args.root.resolve() if args.root else None)
        return
    if not args.root or not args.root.is_dir():
        parser.error('--root must point to the existing WhatsMedi website src directory')
    if args.export_static:
        LIVE_RELOAD = False
        try:
            copied = export_static(args.root, args.export_static)
        except ValueError as e:
            parser.error(str(e))
        print(f'Exported {copied} public files to: {args.export_static.resolve()}')
        return
    LIVE_RELOAD = args.live_reload
    Handler.root = args.root.resolve()
    try:
        with ThreadingHTTPServer(('127.0.0.1', args.port), Handler) as srv:
            print(f'Local route-aware preview: http://127.0.0.1:{args.port}/')
            print(f'Serving existing files only from: {Handler.root}')
            print('Not a WACRM/Supabase connection; no production use.')
            srv.serve_forever()
    except OSError as e:
        parser.error(f'Cannot bind port {args.port}: {e}. Do not stop an owned process without verifying it first.')

if __name__ == '__main__':
    main()
