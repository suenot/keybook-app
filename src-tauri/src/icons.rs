//! Site icons for vault items. The app shell fetches each icon straight from the item's site
//! (https only, the origin and the icon files it names; never the path or query of the saved
//! url), keeps the best one and caches it on disk. keybook-core never goes online.
//!
//! Best icon: an SVG, else the largest raster among apple-touch-icon, link rel=icon with sizes,
//! the web app manifest icons, /apple-touch-icon.png and the largest frame of /favicon.ico.
//! Rasters under 32 px are dropped: the letter tile looks better than a blurred 16 px favicon.

use base64::Engine;
use image::{imageops::FilterType, DynamicImage, GenericImageView, ImageFormat, ImageReader, Limits, RgbaImage};
use reqwest::{redirect, Client, Url};
use sha2::{Digest, Sha256};
use std::io::Cursor;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::{Duration, SystemTime};

/// Side of a cached raster icon, in pixels: the large tile (48 pt) at 2x with room to spare.
pub const SIZE: u32 = 128;
/// Smallest raster side worth showing.
pub const MIN_SIDE: u32 = 32;
/// Share of the tile a transparent icon fills; a square icon with opaque corners fills all of it.
const INNER: f32 = 0.8;
/// A cached icon is fetched again after this long.
const FRESH: Duration = Duration::from_secs(30 * 24 * 3600);
/// A site that answered with no usable icon is asked again after this long.
const NO_ICON: Duration = Duration::from_secs(7 * 24 * 3600);
/// A site that did not answer at all (offline, gone) is tried again after this long.
const UNREACHABLE: Duration = Duration::from_secs(24 * 3600);
const MAX_HTML: usize = 512 * 1024;
const MAX_MANIFEST: usize = 256 * 1024;
const MAX_IMAGE: usize = 2 * 1024 * 1024;
const MAX_SVG: usize = 256 * 1024;
/// Icon files downloaded per site at most.
const MAX_TRIES: usize = 6;
const UA: &str = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";

/// A host name the app may ask for: lower case letters, digits, dots and hyphens, at least one
/// dot, not an IP address, no more than 253 characters.
pub fn valid_host(h: &str) -> bool {
    !h.is_empty()
        && h.len() <= 253
        && h.contains('.')
        && h.split('.').all(|l| !l.is_empty() && l.len() <= 63 && !l.starts_with('-') && !l.ends_with('-') && l.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-'))
        && !h.split('.').all(|l| l.bytes().all(|b| b.is_ascii_digit()))
}

pub enum Cached {
    /// A data URL of the icon.
    Icon(String),
    /// A fresh note that the site has no usable icon or did not answer.
    Nothing,
    /// Nothing fresh: fetch it. Holds a stale icon to fall back on.
    Stale(Option<String>),
}

fn key(host: &str) -> String {
    format!("{:x}", Sha256::digest(host.as_bytes()))
}

fn age(p: &Path) -> Option<Duration> {
    let m = std::fs::metadata(p).ok()?.modified().ok()?;
    Some(SystemTime::now().duration_since(m).unwrap_or_default())
}

fn data_url(mime: &str, bytes: &[u8]) -> String {
    format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes))
}

/// What the cache in dir holds for host. Files are named by a hash of the host, so the folder
/// does not list the sites in the vault by name.
pub fn cached(dir: &Path, host: &str) -> Cached {
    let k = key(host);
    let mut stale = None;
    for (ext, mime) in [("svg", "image/svg+xml"), ("png", "image/png")] {
        let p = dir.join(format!("{k}.{ext}"));
        if let (Some(a), Ok(b)) = (age(&p), std::fs::read(&p)) {
            let url = data_url(mime, &b);
            if a < FRESH {
                return Cached::Icon(url);
            }
            stale = Some(url);
        }
    }
    if stale.is_none() {
        for (ext, ttl) in [("none", NO_ICON), ("offline", UNREACHABLE)] {
            if age(&dir.join(format!("{k}.{ext}"))).is_some_and(|a| a < ttl) {
                return Cached::Nothing;
            }
        }
    }
    Cached::Stale(stale)
}

pub enum Fetched {
    Svg(Vec<u8>),
    Png(Vec<u8>),
    /// The site answered, with no icon of at least MIN_SIDE.
    NoIcon,
    /// The site did not answer.
    Unreachable,
}

/// Writes what was fetched for host and returns its data URL, if any.
pub fn store(dir: &Path, host: &str, f: &Fetched) -> Option<String> {
    let k = key(host);
    let _ = std::fs::create_dir_all(dir);
    for ext in ["svg", "png", "none", "offline"] {
        let _ = std::fs::remove_file(dir.join(format!("{k}.{ext}")));
    }
    let (ext, bytes, mime): (&str, &[u8], &str) = match f {
        Fetched::Svg(b) => ("svg", b, "image/svg+xml"),
        Fetched::Png(b) => ("png", b, "image/png"),
        Fetched::NoIcon => ("none", b"", ""),
        Fetched::Unreachable => ("offline", b"", ""),
    };
    let _ = std::fs::write(dir.join(format!("{k}.{ext}")), bytes);
    (!mime.is_empty()).then(|| data_url(mime, bytes))
}

fn client() -> &'static Client {
    static C: OnceLock<Client> = OnceLock::new();
    C.get_or_init(|| {
        Client::builder()
            .user_agent(UA)
            .connect_timeout(Duration::from_secs(5))
            .timeout(Duration::from_secs(10))
            // https only, also after a redirect; at most 5 hops.
            .redirect(redirect::Policy::custom(|a| {
                if a.previous().len() >= 5 {
                    a.error("too many redirects")
                } else if a.url().scheme() != "https" {
                    a.stop()
                } else {
                    a.follow()
                }
            }))
            .build()
            .expect("http client")
    })
}

struct Got {
    url: Url,
    ok: bool,
    ct: Option<String>,
    body: Vec<u8>,
}

/// GET url, reading at most cap bytes of the body. None on a network error; a body over the cap
/// is cut there when cut is true, else the answer counts as not ok.
async fn fetch_raw(url: &Url, cap: usize, cut: bool, accept: &str) -> Option<Got> {
    if url.scheme() != "https" {
        return None;
    }
    let mut r = client().get(url.clone()).header(reqwest::header::ACCEPT, accept).header(reqwest::header::ACCEPT_LANGUAGE, "en").send().await.ok()?;
    let mut ok = r.status().is_success();
    let ct = r.headers().get(reqwest::header::CONTENT_TYPE).and_then(|v| v.to_str().ok()).map(|s| s.to_ascii_lowercase());
    let url = r.url().clone();
    let mut body = Vec::new();
    if ok && !(r.content_length().is_some_and(|n| n as usize > cap) && !cut) {
        loop {
            match r.chunk().await {
                Ok(Some(c)) if body.len() + c.len() > cap => {
                    if cut {
                        body.extend_from_slice(&c[..cap - body.len()]);
                    } else {
                        ok = false;
                        body.clear();
                    }
                    break;
                }
                Ok(Some(c)) => body.extend_from_slice(&c),
                Ok(None) => break,
                Err(_) => {
                    ok = !body.is_empty() && cut;
                    break;
                }
            }
        }
    } else {
        ok = false;
    }
    Some(Got { url, ok, ct, body })
}

/// A whole file of at most cap bytes, or None.
async fn get(url: &Url, cap: usize) -> Option<(Url, Option<String>, Vec<u8>)> {
    let g = fetch_raw(url, cap, false, "image/svg+xml,image/png,image/*;q=0.8,application/manifest+json,*/*;q=0.5").await?;
    g.ok.then_some((g.url, g.ct, g.body))
}

#[derive(Debug, Clone, PartialEq)]
pub struct Candidate {
    pub url: Url,
    pub svg: bool,
    /// Declared or usual side in pixels; 0 when unknown.
    pub side: u32,
}

/// The largest side in a sizes attribute such as "16x16 32x32" or "180x180"; 0 for "any" or none.
pub fn parse_sizes(s: &str) -> u32 {
    s.split_whitespace()
        .filter_map(|t| {
            let (w, h) = t.to_ascii_lowercase().split_once('x').map(|(a, b)| (a.to_string(), b.to_string()))?;
            Some(w.parse::<u32>().ok()?.min(h.parse::<u32>().ok()?))
        })
        .max()
        .unwrap_or(0)
}

/// The attributes of every <link> tag in the html, names in lower case.
pub fn link_tags(html: &str) -> Vec<Vec<(String, String)>> {
    let lower = html.to_ascii_lowercase();
    let end = lower.find("</head").unwrap_or(lower.len());
    let mut out = Vec::new();
    let mut i = 0;
    while let Some(p) = lower[i..end].find("<link") {
        let s = i + p + 5;
        let Some(e) = lower[s..].find('>') else { break };
        out.push(attrs(&html[s..s + e]));
        i = s + e;
        if i >= end {
            break;
        }
    }
    out
}

fn attrs(s: &str) -> Vec<(String, String)> {
    let b: Vec<char> = s.chars().collect();
    let mut out = Vec::new();
    let mut i = 0;
    while i < b.len() {
        while i < b.len() && (b[i].is_whitespace() || b[i] == '/') {
            i += 1;
        }
        let ns = i;
        while i < b.len() && !b[i].is_whitespace() && b[i] != '=' && b[i] != '/' {
            i += 1;
        }
        let name: String = b[ns..i].iter().collect::<String>().to_ascii_lowercase();
        while i < b.len() && b[i].is_whitespace() {
            i += 1;
        }
        let mut value = String::new();
        if i < b.len() && b[i] == '=' {
            i += 1;
            while i < b.len() && b[i].is_whitespace() {
                i += 1;
            }
            if i < b.len() && (b[i] == '"' || b[i] == '\'') {
                let q = b[i];
                i += 1;
                let vs = i;
                while i < b.len() && b[i] != q {
                    i += 1;
                }
                value = b[vs..i].iter().collect();
                i += 1;
            } else {
                let vs = i;
                while i < b.len() && !b[i].is_whitespace() {
                    i += 1;
                }
                value = b[vs..i].iter().collect();
            }
        }
        if !name.is_empty() {
            out.push((name, value.replace("&amp;", "&").trim().to_string()));
        }
    }
    out
}

fn is_svg_url(u: &Url) -> bool {
    u.path().to_ascii_lowercase().ends_with(".svg")
}

/// Icon candidates named by the page at base, plus the manifest url if the page names one.
pub fn page_candidates(html: &str, base: &Url) -> (Vec<Candidate>, Option<Url>) {
    let mut out = Vec::new();
    let mut manifest = None;
    for a in link_tags(html) {
        let get = |n: &str| a.iter().find(|(k, _)| k == n).map(|(_, v)| v.as_str()).unwrap_or("");
        let rel: Vec<String> = get("rel").split_whitespace().map(|t| t.to_ascii_lowercase()).collect();
        let href = get("href");
        if href.is_empty() || href.starts_with("data:") {
            continue;
        }
        let Ok(url) = base.join(href) else { continue };
        if rel.iter().any(|r| r == "manifest") {
            manifest.get_or_insert(url);
            continue;
        }
        let apple = rel.iter().any(|r| r.starts_with("apple-touch-icon"));
        let icon = rel.iter().any(|r| r == "icon" || r == "fluid-icon");
        if !apple && !icon {
            continue; // mask-icon is a one-color mask, not the icon
        }
        let ty = get("type").to_ascii_lowercase();
        let svg = ty.contains("svg") || is_svg_url(&url);
        let mut side = parse_sizes(get("sizes"));
        if side == 0 && apple {
            side = 180;
        }
        if side == 0 && rel.iter().any(|r| r == "fluid-icon") {
            side = 512;
        }
        out.push(Candidate { url, svg, side });
    }
    (out, manifest)
}

/// Icons of a web app manifest; monochrome ones are skipped.
pub fn manifest_candidates(json: &[u8], base: &Url) -> Vec<Candidate> {
    let Ok(v) = serde_json::from_slice::<serde_json::Value>(json) else { return Vec::new() };
    let Some(icons) = v.get("icons").and_then(|i| i.as_array()) else { return Vec::new() };
    icons
        .iter()
        .filter_map(|i| {
            let purpose = i.get("purpose").and_then(|p| p.as_str()).unwrap_or("any");
            if !purpose.split_whitespace().any(|p| p == "any" || p == "maskable") {
                return None;
            }
            let url = base.join(i.get("src")?.as_str()?).ok()?;
            let ty = i.get("type").and_then(|t| t.as_str()).unwrap_or("");
            let svg = ty.contains("svg") || is_svg_url(&url);
            Some(Candidate { url, svg, side: parse_sizes(i.get("sizes").and_then(|s| s.as_str()).unwrap_or("")) })
        })
        .collect()
}

/// Best first: SVG, then larger declared sides, unknown sizes last; one try per url.
pub fn rank(mut c: Vec<Candidate>) -> Vec<Candidate> {
    c.sort_by(|a, b| b.svg.cmp(&a.svg).then(b.side.cmp(&a.side)));
    let mut seen = std::collections::HashSet::new();
    c.retain(|x| seen.insert(x.url.clone()));
    c
}

fn looks_svg(b: &[u8]) -> bool {
    let head = String::from_utf8_lossy(&b[..b.len().min(4096)]).to_ascii_lowercase();
    head.contains("<svg")
}

fn decode(b: &[u8]) -> Option<DynamicImage> {
    let mut r = ImageReader::new(Cursor::new(b)).with_guessed_format().ok()?;
    let mut l = Limits::default();
    l.max_image_width = Some(4096);
    l.max_image_height = Some(4096);
    l.max_alloc = Some(64 * 1024 * 1024);
    r.limits(l);
    r.decode().ok()
}

/// The icon as a SIZE x SIZE png: a square icon with opaque corners fills the tile, any other
/// one sits centered at INNER of it on a transparent tile.
pub fn to_tile(img: &DynamicImage) -> Vec<u8> {
    let (w, h) = img.dimensions();
    let rgba = img.to_rgba8();
    let opaque = |x: u32, y: u32| rgba.get_pixel(x, y)[3] >= 250;
    let full = w == h && opaque(0, 0) && opaque(w - 1, 0) && opaque(0, h - 1) && opaque(w - 1, h - 1);
    let box_side = if full { SIZE } else { (SIZE as f32 * INNER).round() as u32 };
    let scaled = img.resize(box_side, box_side, FilterType::Lanczos3).to_rgba8();
    let mut tile = RgbaImage::new(SIZE, SIZE);
    let (sw, sh) = scaled.dimensions();
    image::imageops::overlay(&mut tile, &scaled, ((SIZE - sw) / 2) as i64, ((SIZE - sh) / 2) as i64);
    let mut out = Vec::new();
    DynamicImage::ImageRgba8(tile).write_to(&mut Cursor::new(&mut out), ImageFormat::Png).expect("png encode");
    out
}

/// Fetches the best icon of one host.
async fn fetch_one(host: &str) -> Fetched {
    let Ok(start) = Url::parse(&format!("https://{host}/")) else { return Fetched::Unreachable };
    // The head is enough: a long page is cut at MAX_HTML. A page that answers with an error
    // (a bot check, a login wall) still has its /favicon.ico and /apple-touch-icon.png.
    let Some(Got { url: page, ok, ct, body }) = fetch_raw(&start, MAX_HTML, true, "text/html,application/xhtml+xml,*/*;q=0.8").await else { return Fetched::Unreachable };
    let origin = page.join("/").unwrap_or(page.clone());
    let mut cands = Vec::new();
    if ok && ct.as_deref().is_none_or(|c| c.contains("html")) {
        let html = String::from_utf8_lossy(&body);
        let (found, manifest) = page_candidates(&html, &page);
        cands.extend(found);
        if let Some(m) = manifest
            && let Some((mu, _, mb)) = get(&m, MAX_MANIFEST).await
        {
            cands.extend(manifest_candidates(&mb, &mu));
        }
    }
    for (path, side) in [("/apple-touch-icon.png", 180), ("/favicon.ico", 0)] {
        if let Ok(u) = origin.join(path) {
            cands.push(Candidate { url: u, svg: false, side });
        }
    }
    let mut best: Option<DynamicImage> = None;
    for c in rank(cands).into_iter().take(MAX_TRIES) {
        let Some((_, ct, b)) = get(&c.url, if c.svg { MAX_SVG } else { MAX_IMAGE }).await else { continue };
        if (c.svg || ct.as_deref().is_some_and(|t| t.contains("svg"))) && looks_svg(&b) {
            if b.len() <= MAX_SVG {
                return Fetched::Svg(b);
            }
            continue;
        }
        let Some(img) = decode(&b) else { continue };
        let side = img.width().min(img.height());
        if best.as_ref().is_none_or(|x| side > x.width().min(x.height())) {
            best = Some(img);
        }
        if side >= SIZE {
            break;
        }
    }
    match best {
        Some(img) if img.width().min(img.height()) >= MIN_SIDE => Fetched::Png(to_tile(&img)),
        _ => Fetched::NoIcon,
    }
}

/// The parent domain to try when a host has no icon of its own: www.example.com for example.com,
/// example.com for login.example.com.
pub fn fallback_host(host: &str) -> Option<String> {
    let labels: Vec<&str> = host.split('.').collect();
    if labels.len() == 2 {
        Some(format!("www.{host}"))
    } else if labels.len() > 2 && labels[0] != "www" || labels.len() > 3 {
        Some(labels[1..].join("."))
    } else {
        None
    }
}

/// The best icon of host, trying its fallback host when the host itself gives none.
pub async fn fetch(host: &str) -> Fetched {
    let first = fetch_one(host).await;
    if matches!(first, Fetched::Svg(_) | Fetched::Png(_)) {
        return first;
    }
    match fallback_host(host) {
        Some(f) if valid_host(&f) => match fetch_one(&f).await {
            ok @ (Fetched::Svg(_) | Fetched::Png(_)) => ok,
            _ => first,
        },
        _ => first,
    }
}

pub fn dir_in(cache: PathBuf) -> PathBuf {
    cache.join("site-icons")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hosts() {
        assert!(valid_host("github.com"));
        assert!(valid_host("xn--e1afmkfd.xn--p1ai"));
        assert!(!valid_host("sn"));
        assert!(!valid_host("192.168.1.1"));
        assert!(!valid_host("GitHub.com"));
        assert!(!valid_host("a..b"));
        assert!(!valid_host("-a.com"));
        assert!(!valid_host("evil.com/x"));
        assert_eq!(fallback_host("example.com").as_deref(), Some("www.example.com"));
        assert_eq!(fallback_host("login.example.com").as_deref(), Some("example.com"));
        assert_eq!(fallback_host("www.example.com"), None);
        assert_eq!(fallback_host("a.b.example.com").as_deref(), Some("b.example.com"));
    }

    #[test]
    fn sizes() {
        assert_eq!(parse_sizes("16x16 32x32"), 32);
        assert_eq!(parse_sizes("180X180"), 180);
        assert_eq!(parse_sizes("any"), 0);
        assert_eq!(parse_sizes(""), 0);
    }

    #[test]
    fn page_links() {
        let base = Url::parse("https://example.com/en/").unwrap();
        let html = r##"<html><head>
          <link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
          <LINK REL='apple-touch-icon' HREF='apple.png'>
          <link rel="mask-icon" href="/mask.svg" color="#000">
          <link rel=icon href=/icon.svg type=image/svg+xml>
          <link rel="manifest" href="/site.webmanifest">
          <link rel="stylesheet" href="/a.css">
          <link rel="icon" href="data:image/png;base64,AAAA">
        </head><body><link rel="icon" href="/late.png"></body></html>"##;
        let (c, m) = page_candidates(html, &base);
        assert_eq!(m.unwrap().as_str(), "https://example.com/site.webmanifest");
        let urls: Vec<String> = rank(c.clone()).iter().map(|x| x.url.to_string()).collect();
        assert_eq!(urls, ["https://example.com/icon.svg", "https://example.com/en/apple.png", "https://example.com/favicon-32.png"]);
        assert!(c.iter().all(|x| !x.url.path().contains("mask")));
    }

    #[test]
    fn manifest_icons() {
        let base = Url::parse("https://example.com/m/site.webmanifest").unwrap();
        let j = br#"{"icons":[{"src":"a-192.png","sizes":"192x192"},{"src":"/b-512.png","sizes":"512x512","purpose":"maskable"},{"src":"mono.png","sizes":"512x512","purpose":"monochrome"}]}"#;
        let c = rank(manifest_candidates(j, &base));
        assert_eq!(c.iter().map(|x| (x.url.to_string(), x.side)).collect::<Vec<_>>(), [("https://example.com/b-512.png".to_string(), 512), ("https://example.com/m/a-192.png".to_string(), 192)]);
    }

    #[test]
    fn tiles() {
        // An opaque square fills the tile; a transparent one is centered smaller.
        let full = DynamicImage::ImageRgba8(RgbaImage::from_pixel(256, 256, image::Rgba([10, 20, 30, 255])));
        let t = image::load_from_memory(&to_tile(&full)).unwrap().to_rgba8();
        assert_eq!(t.dimensions(), (SIZE, SIZE));
        assert_eq!(t.get_pixel(0, 0)[3], 255);
        let mut clear = RgbaImage::new(64, 64);
        clear.put_pixel(32, 32, image::Rgba([0, 0, 0, 255]));
        let t = image::load_from_memory(&to_tile(&DynamicImage::ImageRgba8(clear))).unwrap().to_rgba8();
        assert_eq!(t.get_pixel(0, 0)[3], 0);
    }

    /// Real sites; run with `cargo test --lib live_sites -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn live_sites() {
        for h in ["github.com", "wikipedia.org", "binance.com", "google.com", "apple.com", "proton.me", "news.ycombinator.com", "stackoverflow.com", "bybit.com", "no-such-host-keybook.example"] {
            let f = tauri::async_runtime::block_on(fetch(h));
            let what = match &f {
                Fetched::Svg(b) => format!("svg {} bytes", b.len()),
                Fetched::Png(b) => format!("png {} bytes", b.len()),
                Fetched::NoIcon => "no icon".into(),
                Fetched::Unreachable => "unreachable".into(),
            };
            println!("{h}: {what}");
            let d = std::env::temp_dir().join("kb-icons-live");
            store(&d, h, &f);
        }
    }

    #[test]
    fn cache_roundtrip() {
        let d = std::env::temp_dir().join(format!("kb-icons-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        assert!(matches!(cached(&d, "example.com"), Cached::Stale(None)));
        let url = store(&d, "example.com", &Fetched::Svg(b"<svg/>".to_vec())).unwrap();
        assert!(url.starts_with("data:image/svg+xml;base64,"));
        assert!(matches!(cached(&d, "example.com"), Cached::Icon(u) if u == url));
        assert!(store(&d, "example.com", &Fetched::NoIcon).is_none());
        assert!(matches!(cached(&d, "example.com"), Cached::Nothing));
        // No file names the host.
        for e in std::fs::read_dir(&d).unwrap() {
            assert!(!e.unwrap().file_name().to_string_lossy().contains("example"));
        }
        std::fs::remove_dir_all(&d).unwrap();
    }
}
