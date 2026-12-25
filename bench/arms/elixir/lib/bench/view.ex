defmodule Bench.View do
  @moduledoc "What the templates see: the shared part of a page and the functions they call."
  alias Bench.Site

  @name "Nette benchmark"
  @languages [{"en", "English"}, {"cs", "Čeština"}]
  @description "A part of korczis.github.io reimplemented in Nette, for a measured and reproducible comparison."

  def hub(lang, catalogue), do: titled(lang, catalogue, "/hub", "Hub", "Replica")
  def projects(lang, catalogue), do: titled(lang, catalogue, "/projects", "Projects", "Projects")

  defp titled(lang, catalogue, path, nav, title) do
    title = Site.translate(lang, title)

    shared(lang, catalogue, path, nav)
    |> name(title)
    |> crumb(title, path)
    |> finish()
  end

  def category(lang, catalogue, key) do
    view = shared(lang, catalogue, "/projects/#{key}", "Projects")

    if category = Enum.find(view.categories, &(&1.key == key)) do
      view
      |> Map.merge(%{
        category: category,
        desc: category.description,
        projects: Enum.filter(view.projects, &(&1.category == key))
      })
      |> name(category.name)
      |> crumb(Site.translate(lang, "Projects"), "/projects")
      |> crumb(category.name, "/projects/#{key}")
      |> finish()
    end
  end

  defp shared(lang, catalogue, path, nav) do
    site = Site.get()
    projects = Enum.map(catalogue["projects"], &project(&1, lang))
    counts = Enum.frequencies_by(projects, & &1.category)
    categories = Enum.map(catalogue["categories"], &category(&1, lang))

    %{
      lang: lang,
      nav: nav,
      title: nil,
      page_title: "#{@name} · korczis",
      desc: Site.translate(lang, @description),
      canonical: site.url <> page(lang, path),
      site_url: site.url,
      alternates:
        for({code, name} <- @languages, do: %{code: code, name: name, path: page(code, path)}),
      breadcrumbs: [%{name: Site.translate(lang, "Home"), path: page(lang, "/")}],
      nette_version: site.nette_version,
      php_version: site.php_version,
      projects: projects,
      project_count: length(projects),
      categories: categories,
      counts: Map.new(categories, &{&1.key, Map.get(counts, &1.key, 0)})
    }
  end

  defp category(c, lang) do
    %{key: c["key"], name: pick(c, "name", lang), description: pick(c, "description", lang)}
  end

  defp project(p, lang) do
    %{
      repo: p["repo"],
      name: p["name"],
      tagline: pick(p, "tagline", lang),
      summary: pick(p, "summary", lang),
      category: p["category"],
      url: if(p["url"] != "", do: p["url"]),
      stack: p["stack"],
      featured: p["featured"]
    }
  end

  defp pick(map, "name", "en"), do: map["name"]
  defp pick(map, "name", "cs"), do: map["name_cs"]
  defp pick(map, "tagline", "en"), do: map["tagline"]
  defp pick(map, "tagline", "cs"), do: map["tagline_cs"]
  defp pick(map, "summary", "en"), do: map["summary"]
  defp pick(map, "summary", "cs"), do: map["summary_cs"]
  defp pick(map, "description", "en"), do: map["description"]
  defp pick(map, "description", "cs"), do: map["description_cs"]

  defp name(view, title),
    do: %{view | title: title, page_title: "#{title} · #{@name} · korczis"}

  defp crumb(view, name, path) do
    crumb = %{name: name, path: page(view.lang, path)}
    %{view | breadcrumbs: view.breadcrumbs ++ [crumb]}
  end

  defp finish(view), do: Map.put(view, :json_ld, json_ld(view))

  defp json_ld(view) do
    items =
      for {crumb, i} <- Enum.with_index(view.breadcrumbs, 1) do
        {:object,
         [
           {"@type", "ListItem"},
           {"position", i},
           {"name", crumb.name},
           {"item", view.site_url <> crumb.path}
         ]}
      end

    script_json(
      {:object,
       [
         {"@context", "https://schema.org"},
         {"@graph",
          [
            {:object,
             [
               {"@type", "WebSite"},
               {"name", @name},
               {"url", view.site_url <> "/"},
               {"description", view.desc},
               {"inLanguage", view.lang}
             ]},
            {:object, [{"@type", "BreadcrumbList"}, {"itemListElement", items}]}
          ]}
       ]}
    )
  end

  @doc "JSON that cannot end its script element, escaped as Latte does it. Objects keep their order."
  def script_json(value) do
    value
    |> :json.encode(&encode/2)
    |> IO.iodata_to_binary()
    |> String.replace("]]>", "]]\\u003E")
    |> String.replace("<!", "\\u003C!")
    |> String.replace("</", "<\\/")
  end

  defp encode({:object, pairs}, encoder), do: :json.encode_key_value_list(pairs, encoder)
  defp encode(value, encoder), do: :json.encode_value(value, encoder)

  # Functions of the templates.

  @doc "The address of a page in a language; English has no prefix."
  def page("en", path), do: path
  def page(lang, "/"), do: "/" <> lang
  def page(lang, path), do: "/" <> lang <> path

  @doc "The address of a file in www/assets with the time of its last change as the version."
  def asset(file) do
    path = Site.get().app_dir <> "/www/assets/" <> file
    # Raw: the default asks one file server process, which every request would wait for.
    {:ok, info} = :file.read_file_info(path, [:raw, time: :posix])
    "/assets/#{file}?v=#{info |> elem(5) |> Integer.to_string(36) |> String.downcase()}"
  end

  def locale("cs"), do: "cs_CZ"
  def locale("en"), do: "en_US"

  def category_name(categories, key), do: Enum.find(categories, &(&1.key == key)).name

  @doc "Each item with whether it is the last one."
  def with_last([]), do: []
  def with_last([item]), do: [{item, true}]
  def with_last([item | rest]), do: [{item, false} | with_last(rest)]

  def t(lang, text), do: Site.translate(lang, text)

  @doc "A translated text with the values in place of `%d` and `%s`, in order."
  def t(lang, text, values) do
    [first | rest] = String.split(Site.translate(lang, text), ["%d", "%s"])
    [first | Enum.zip_with(values, rest, &[to_string(&1), &2])] |> IO.iodata_to_binary()
  end

  def raw(html), do: {:safe, html}

  @doc "A value as text of an element, escaped as Latte does it."
  def text(value), do: {:safe, escape_text(to_string(value))}

  @doc "A value inside a quoted attribute, escaped as Latte does it."
  def attr(value), do: {:safe, escape_attr(to_string(value))}

  # One pass over the bytes that copies nothing, as Plug.HTML and Phoenix.HTML do it.
  entities = [{?&, "&amp;"}, {?<, "&lt;"}, {?>, "&gt;"}, {?", "&quot;"}, {?', "&apos;"}]

  for {name, table} <- [escape_text: Enum.take(entities, 3), escape_attr: entities] do
    defp unquote(name)(value), do: unquote(name)(value, 0, 0, value, [])

    for {char, entity} <- table do
      defp unquote(name)(<<unquote(char), rest::binary>>, from, len, value, out) do
        out = [out, binary_part(value, from, len) | unquote(entity)]
        unquote(name)(rest, from + len + 1, 0, value, out)
      end
    end

    defp unquote(name)(<<_, rest::binary>>, from, len, value, out),
      do: unquote(name)(rest, from, len + 1, value, out)

    defp unquote(name)(<<>>, 0, _, value, []), do: value
    defp unquote(name)(<<>>, from, len, value, out), do: [out | binary_part(value, from, len)]
  end
end
