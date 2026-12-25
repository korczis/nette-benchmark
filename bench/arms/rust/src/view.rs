//! What the templates see: the part that BasePresenter and the layout share, and one type per page.

use std::fmt::Display;

use askama::Template;
use serde_json::{json, Value};

use crate::model::{localized, Catalogue, Category, Project, Site};

const LANGUAGES: [(&str, &str); 2] = [("en", "English"), ("cs", "Čeština")];
const NAME: &str = "Nette benchmark";

pub struct Alternate {
    pub code: &'static str,
    pub name: &'static str,
    pub path: String,
}

pub struct Crumb {
    pub name: String,
    pub path: String,
}

pub struct View<'a> {
    site: &'a Site,
    catalogue: &'a Catalogue,
    section: &'static str,
    title: Option<String>,
    counts: Vec<(&'a str, usize)>,
    pub lang: &'static str,
    pub page_title: String,
    pub desc: String,
    pub canonical: String,
    pub site_url: &'a str,
    pub alternates: Vec<Alternate>,
    pub breadcrumbs: Vec<Crumb>,
    pub json_ld: String,
    pub nette_version: &'a str,
    pub php_version: &'a str,
    pub categories: Vec<Category<'a>>,
    pub project_count: usize,
}

impl<'a> View<'a> {
    pub fn new(
        site: &'a Site,
        catalogue: &'a Catalogue,
        lang: &'static str,
        neutral: &str,
        section: &'static str,
    ) -> Self {
        let categories: Vec<_> = catalogue.categories(lang).collect();
        let mut counts: Vec<_> = categories.iter().map(|c| (c.key, 0)).collect();
        let mut project_count = 0;
        for project in catalogue.projects(lang) {
            project_count += 1;
            if let Some((_, n)) = counts.iter_mut().find(|(key, _)| *key == project.category) {
                *n += 1;
            }
        }
        let desc = site.translate(
            lang,
            "A part of korczis.github.io reimplemented in Nette, for a measured and reproducible comparison.",
        );
        let mut view = Self {
            site,
            catalogue,
            section,
            title: None,
            counts,
            lang,
            page_title: format!("{NAME} · korczis"),
            desc: desc.to_owned(),
            canonical: format!("{}{}", site.url, localized(lang, neutral)),
            site_url: &site.url,
            alternates: LANGUAGES
                .iter()
                .map(|&(code, name)| Alternate {
                    code,
                    name,
                    path: localized(code, neutral).into_owned(),
                })
                .collect(),
            breadcrumbs: Vec::new(),
            json_ld: String::new(),
            nette_version: &site.nette_version,
            php_version: &site.php_version,
            categories,
            project_count,
        };
        view.crumb(site.translate(lang, "Home"), "/");
        view.describe();
        view
    }

    /// A page with its own name, one level below Home.
    pub fn titled(mut self, title: &str, path: &str) -> Self {
        let title = self.site.translate(self.lang, title).to_owned();
        self.crumb(&title, path);
        self.name(title);
        self.describe();
        self
    }

    pub fn of_category(mut self, category: &Category) -> Self {
        let parent = self.site.translate(self.lang, "Projects").to_owned();
        self.crumb(&parent, "/projects");
        self.crumb(category.name, &format!("/projects/{}", category.key));
        self.name(category.name.to_owned());
        self.desc = category.description.to_owned();
        self.describe();
        self
    }

    fn name(&mut self, title: String) {
        self.page_title = format!("{title} · {NAME} · korczis");
        self.title = Some(title);
    }

    fn crumb(&mut self, name: &str, path: &str) {
        self.breadcrumbs.push(Crumb {
            name: name.to_owned(),
            path: localized(self.lang, path).into_owned(),
        });
    }

    fn describe(&mut self) {
        let items: Vec<Value> = self
            .breadcrumbs
            .iter()
            .enumerate()
            .map(|(i, c)| {
                json!({ "@type": "ListItem", "position": i + 1, "name": c.name,
                        "item": format!("{}{}", self.site_url, c.path) })
            })
            .collect();
        let graph = json!({
            "@context": "https://schema.org",
            "@graph": [
                { "@type": "WebSite", "name": NAME, "url": format!("{}/", self.site_url),
                  "description": self.desc, "inLanguage": self.lang },
                { "@type": "BreadcrumbList", "itemListElement": items },
            ],
        });
        self.json_ld = script_json(&graph.to_string());
    }

    pub fn locale(&self) -> &'static str {
        if self.lang == "cs" {
            "cs_CZ"
        } else {
            "en_US"
        }
    }

    pub fn og_title(&self) -> &str {
        self.title.as_deref().unwrap_or(NAME)
    }

    pub fn nav(&self, sections: &[&str], yes: &'static str, no: &'static str) -> &'static str {
        if sections.contains(&self.section) {
            yes
        } else {
            no
        }
    }

    pub fn page(&self, path: &str) -> String {
        localized(self.lang, path).into_owned()
    }

    pub fn category_page(&self, key: &str) -> String {
        self.page(&format!("/projects/{key}"))
    }

    pub fn asset(&self, file: &str) -> String {
        self.site.asset(file)
    }

    pub fn category_name(&self, key: &str) -> &str {
        self.categories
            .iter()
            .find(|c| c.key == key)
            .map_or("", |c| c.name)
    }

    pub fn count(&self, key: &str) -> usize {
        self.counts
            .iter()
            .find(|(k, _)| *k == key)
            .map_or(0, |c| c.1)
    }

    pub fn by_category<'b>(&'b self, key: &'b str) -> impl Iterator<Item = Project<'b>> {
        self.catalogue
            .projects(self.lang)
            .filter(move |p| p.category == key)
    }

    pub fn t<'b>(&'b self, text: &'b str) -> &'b str {
        self.site.translate(self.lang, text)
    }

    pub fn t1(&self, text: &str, a: &dyn Display) -> String {
        fill(self.t(text), &[a])
    }

    pub fn t2(&self, text: &str, a: &dyn Display, b: &dyn Display) -> String {
        fill(self.t(text), &[a, b])
    }
}

/// Puts the values in place of `%d` and `%s`, in order.
fn fill(text: &str, values: &[&dyn Display]) -> String {
    let mut out = String::with_capacity(text.len() + 16);
    let mut values = values.iter();
    let mut rest = text;
    while let Some(at) = rest.find('%') {
        out.push_str(&rest[..at]);
        match rest.as_bytes().get(at + 1) {
            Some(b'd' | b's') => out.push_str(&values.next().expect("enough values").to_string()),
            _ => panic!("unknown placeholder in: {text}"),
        }
        rest = &rest[at + 2..];
    }
    out + rest
}

/// JSON that cannot end its script element, escaped as Latte does it.
fn script_json(json: &str) -> String {
    json.replace("]]>", "]]\\u003E")
        .replace("<!", "\\u003C!")
        .replace("</", "<\\/")
}

mod filters {
    use std::fmt::Display;

    use askama::{Result, Values};

    fn escape(value: &str, attribute: bool) -> String {
        let mut out = String::with_capacity(value.len() + 8);
        for c in value.chars() {
            match c {
                '&' => out.push_str("&amp;"),
                '<' => out.push_str("&lt;"),
                '>' => out.push_str("&gt;"),
                '"' if attribute => out.push_str("&quot;"),
                '\'' if attribute => out.push_str("&apos;"),
                _ => out.push(c),
            }
        }
        out
    }

    pub fn text(value: impl Display, _: &dyn Values) -> Result<String> {
        Ok(escape(&value.to_string(), false))
    }

    pub fn attr(value: impl Display, _: &dyn Values) -> Result<String> {
        Ok(escape(&value.to_string(), true))
    }
}

#[derive(Template)]
#[template(path = "hub.html", escape = "none")]
pub struct HubPage<'a> {
    pub view: View<'a>,
    pub featured: Vec<Project<'a>>,
}

#[derive(Template)]
#[template(path = "projects.html", escape = "none")]
pub struct ProjectsPage<'a> {
    pub view: View<'a>,
}

#[derive(Template)]
#[template(path = "category.html", escape = "none")]
pub struct CategoryPage<'a> {
    pub view: View<'a>,
    pub category: Category<'a>,
    pub projects: Vec<Project<'a>>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn placeholders_are_filled_in_order() {
        assert_eq!(fill("%d in %s, done", &[&2, &"b"]), "2 in b, done");
        assert_eq!(fill("plain", &[]), "plain");
    }

    #[test]
    fn a_script_cannot_be_closed_from_the_data() {
        assert_eq!(
            script_json("\"</script><!-- ]]>\""),
            "\"<\\/script>\\u003C!-- ]]\\u003E\""
        );
    }
}
