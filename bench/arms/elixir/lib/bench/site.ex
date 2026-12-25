defmodule Bench.Site do
  @moduledoc "The settings of the site, the dictionary and the catalogue, kept in memory."

  @doc "Reads everything once, when the application starts."
  def load do
    env = &System.get_env/2
    app_dir = env.("APP_DIR", "/var/www/app")

    :persistent_term.put(:site, %{
      url: env.("SITE_URL", "https://korczis.github.io/nette-benchmark"),
      app_dir: app_dir,
      data_dir: env.("DATA_DIR", "/var/www/data"),
      nette_version: env.("NETTE_VERSION", ""),
      php_version: env.("PHP_VERSION", ""),
      dictionary: read(Path.join(app_dir, "lang/cs.json"))
    })

    :persistent_term.put(:catalogue, read_catalogue())
  end

  def get, do: :persistent_term.get(:site)
  def catalogue, do: :persistent_term.get(:catalogue)
  def read_catalogue, do: read(Path.join(get().data_dir, "projects.json"))

  defp read(path) do
    {:ok, text} = :file.read_file(path, [:raw])
    JSON.decode!(text)
  end

  def translate("en", text), do: text
  def translate("cs", text), do: Map.fetch!(get().dictionary, text)
end
