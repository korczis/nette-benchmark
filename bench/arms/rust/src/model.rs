//! The catalogue, the dictionary and the settings of the site.

use std::{borrow::Cow, collections::HashMap, env, fs, path::Path, time::UNIX_EPOCH};

use serde::Deserialize;

#[derive(Deserialize)]
struct RawCategory {
    key: String,
    name: String,
    name_cs: String,
    description: String,
    description_cs: String,
}

#[derive(Deserialize)]
struct RawProject {
    repo: String,
    name: String,
    tagline: String,
    tagline_cs: String,
    summary: String,
    summary_cs: String,
    category: String,
    url: Option<String>,
    stack: Vec<String>,
    featured: bool,
}

#[derive(Deserialize)]
pub struct Catalogue {
    categories: Vec<RawCategory>,
    projects: Vec<RawProject>,
}

/// A category with its texts in one language.
pub struct Category<'a> {
    pub key: &'a str,
    pub name: &'a str,
    pub description: &'a str,
}

/// A project with its texts in one language.
pub struct Project<'a> {
    pub repo: &'a str,
    pub name: &'a str,
    pub tagline: &'a str,
    pub summary: &'a str,
    pub category: &'a str,
    pub url: Option<&'a str>,
    pub stack: &'a [String],
    pub featured: bool,
}

fn pick<'a>(lang: &str, english: &'a str, czech: &'a str) -> &'a str {
    if lang == "cs" {
        czech
    } else {
        english
    }
}

impl Catalogue {
    pub fn read(data_dir: &str) -> Self {
        let text = fs::read(format!("{data_dir}/projects.json")).expect("projects.json is there");
        serde_json::from_slice(&text).expect("projects.json has the known shape")
    }

    pub fn categories<'a>(&'a self, lang: &'a str) -> impl Iterator<Item = Category<'a>> {
        self.categories.iter().map(move |c| Category {
            key: &c.key,
            name: pick(lang, &c.name, &c.name_cs),
            description: pick(lang, &c.description, &c.description_cs),
        })
    }

    pub fn category<'a>(&'a self, lang: &'a str, key: &str) -> Option<Category<'a>> {
        self.categories(lang).find(|c| c.key == key)
    }

    pub fn projects<'a>(&'a self, lang: &'a str) -> impl Iterator<Item = Project<'a>> {
        self.projects.iter().map(move |p| Project {
            repo: &p.repo,
            name: &p.name,
            tagline: pick(lang, &p.tagline, &p.tagline_cs),
            summary: pick(lang, &p.summary, &p.summary_cs),
            category: &p.category,
            url: p.url.as_deref().filter(|url| !url.is_empty()),
            stack: &p.stack,
            featured: p.featured,
        })
    }
}

pub struct Site {
    pub url: String,
    pub app_dir: String,
    pub data_dir: String,
    pub nette_version: String,
    pub php_version: String,
    dictionary: HashMap<String, String>,
}

impl Site {
    pub fn from_env() -> Self {
        let var = |name: &str, default: &str| env::var(name).unwrap_or_else(|_| default.into());
        let app_dir = var("APP_DIR", "/var/www/app");
        let words = fs::read(format!("{app_dir}/lang/cs.json")).expect("the dictionary is there");
        Self {
            url: var("SITE_URL", "https://korczis.github.io/nette-benchmark"),
            data_dir: var("DATA_DIR", "/var/www/data"),
            nette_version: var("NETTE_VERSION", ""),
            php_version: var("PHP_VERSION", ""),
            dictionary: serde_json::from_slice(&words).expect("the dictionary maps text to text"),
            app_dir,
        }
    }

    pub fn translate<'a>(&'a self, lang: &str, text: &'a str) -> &'a str {
        if lang == "en" {
            return text;
        }
        self.dictionary
            .get(text)
            .unwrap_or_else(|| panic!("no translation of: {text}"))
    }

    /// The address of a file in www/assets with the time of its last change as the version.
    pub fn asset(&self, file: &str) -> String {
        let path = format!("{}/www/assets/{file}", self.app_dir);
        let changed = fs::metadata(Path::new(&path))
            .and_then(|m| m.modified())
            .expect("the asset is built");
        let seconds = changed.duration_since(UNIX_EPOCH).expect("after 1970");
        format!("/assets/{file}?v={}", base36(seconds.as_secs()))
    }
}

pub fn base36(mut n: u64) -> String {
    let mut out = Vec::new();
    loop {
        out.push(b"0123456789abcdefghijklmnopqrstuvwxyz"[(n % 36) as usize]);
        n /= 36;
        if n == 0 {
            break;
        }
    }
    out.reverse();
    String::from_utf8(out).expect("ASCII")
}

/// The address of a page in a language; English has no prefix.
pub fn localized<'a>(lang: &str, path: &'a str) -> Cow<'a, str> {
    match (lang, path) {
        ("en", _) => path.into(),
        (_, "/") => format!("/{lang}").into(),
        _ => format!("/{lang}{path}").into(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn base36_as_php_writes_it() {
        assert_eq!(base36(0), "0");
        assert_eq!(base36(35), "z");
        assert_eq!(base36(36), "10");
        assert_eq!(base36(1_766_620_800), "t7stc0");
    }

    #[test]
    fn a_page_in_another_language_has_a_prefix() {
        assert_eq!(localized("en", "/projects"), "/projects");
        assert_eq!(localized("cs", "/projects"), "/cs/projects");
        assert_eq!(localized("cs", "/"), "/cs");
    }
}
