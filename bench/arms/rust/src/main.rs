//! The Rust arm: the measured pages of the Nette application in axum and askama.
//!
//! The templates are generated from the Latte ones (bench/arms/port.mjs); this file does what the
//! presenters, the catalogue and the translator do in PHP. The catalogue stays in memory. With the
//! request header `x-reload` it is read again from the file, as PHP does for every request.

mod model;
mod view;

use std::{env, sync::Arc};

use askama::Template;
use axum::{
    extract::State,
    http::{header, HeaderMap, StatusCode, Uri},
    response::{IntoResponse, Response},
    routing::get,
    Router,
};

use model::{Catalogue, Site};
use view::{CategoryPage, HubPage, ProjectsPage, View};

#[global_allocator]
static ALLOCATOR: mimalloc::MiMalloc = mimalloc::MiMalloc;

struct App {
    site: Site,
    catalogue: Catalogue,
}

/// The language of an address, and the address without its language prefix.
fn split_language(path: &str) -> (&'static str, &str) {
    match path.strip_prefix("/cs") {
        Some("") => ("cs", "/"),
        Some(rest) if rest.starts_with('/') => ("cs", rest),
        _ => ("en", path),
    }
}

fn render(site: &Site, catalogue: &Catalogue, path: &str) -> Option<String> {
    let trimmed = format!("/{}", path.trim_matches('/'));
    let (lang, neutral) = split_language(&trimmed);
    let page = match neutral {
        "/hub" => HubPage {
            featured: catalogue.projects(lang).filter(|p| p.featured).collect(),
            view: View::new(site, catalogue, lang, neutral, "Hub").titled("Replica", neutral),
        }
        .render(),
        "/projects" => ProjectsPage {
            view: View::new(site, catalogue, lang, neutral, "Projects").titled("Projects", neutral),
        }
        .render(),
        _ => {
            let key = neutral.strip_prefix("/projects/")?;
            let category = catalogue.category(lang, key)?;
            CategoryPage {
                projects: catalogue
                    .projects(lang)
                    .filter(|p| p.category == key)
                    .collect(),
                view: View::new(site, catalogue, lang, neutral, "Projects").of_category(&category),
                category,
            }
            .render()
        }
    };
    Some(page.expect("a template only writes to memory"))
}

async fn page(State(app): State<Arc<App>>, uri: Uri, headers: HeaderMap) -> Response {
    let body = if headers.contains_key("x-reload") {
        render(&app.site, &Catalogue::read(&app.site.data_dir), uri.path())
    } else {
        render(&app.site, &app.catalogue, uri.path())
    };
    match body {
        Some(html) => ([(header::CONTENT_TYPE, "text/html; charset=utf-8")], html).into_response(),
        None => StatusCode::NOT_FOUND.into_response(),
    }
}

#[tokio::main]
async fn main() {
    let site = Site::from_env();
    let catalogue = Catalogue::read(&site.data_dir);
    let app = Router::new()
        .fallback(get(page))
        .with_state(Arc::new(App { site, catalogue }));
    let port = env::var("PORT").unwrap_or_else(|_| "9101".into());
    let listener = tokio::net::TcpListener::bind(format!("127.0.0.1:{port}"))
        .await
        .expect("the port is free");
    axum::serve(listener, app).await.expect("the server runs");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_language_prefix_is_a_whole_segment() {
        assert_eq!(split_language("/cs"), ("cs", "/"));
        assert_eq!(split_language("/cs/projects"), ("cs", "/projects"));
        assert_eq!(split_language("/css"), ("en", "/css"));
        assert_eq!(split_language("/"), ("en", "/"));
    }
}
