defmodule Bench.Server do
  @moduledoc """
  The Elixir arm: the measured pages of the Nette application in Plug, Bandit and EEx.

  The templates are generated from the Latte ones (bench/arms/port.mjs). The catalogue stays in
  memory. With the request header `x-reload` it is read again from the file, as PHP does for
  every request.
  """
  @behaviour Plug
  import Plug.Conn
  alias Bench.{Pages, Site, View}

  @impl true
  def init(options), do: options

  @impl true
  def call(conn, _options) do
    catalogue =
      if get_req_header(conn, "x-reload") == [],
        do: Site.catalogue(),
        else: Site.read_catalogue()

    case render(conn.path_info, catalogue) do
      nil -> send_resp(conn, 404, "")
      html -> conn |> put_resp_content_type("text/html") |> send_resp(200, html)
    end
  end

  @doc "The page of an address as iodata, or nil."
  def render(["cs" | rest], catalogue), do: page(rest, "cs", catalogue)
  def render(path, catalogue), do: page(path, "en", catalogue)

  defp page(["hub"], lang, catalogue) do
    view = View.hub(lang, catalogue)
    html(Pages.hub(Map.put(view, :featured, Enum.filter(view.projects, & &1.featured))))
  end

  defp page(["projects"], lang, catalogue) do
    view = View.projects(lang, catalogue)
    html(Pages.projects(Map.put(view, :by_category, Enum.group_by(view.projects, & &1.category))))
  end

  defp page(["projects", key], lang, catalogue) do
    case View.category(lang, catalogue, key) do
      nil -> nil
      view -> html(Pages.category(view))
    end
  end

  defp page(_, _, _), do: nil

  defp html({:safe, iodata}), do: iodata
end
