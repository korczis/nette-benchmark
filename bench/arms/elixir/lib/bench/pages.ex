defmodule Bench.Pages do
  @moduledoc "The generated templates, compiled to functions that return iodata."
  require EEx

  import Bench.View,
    only: [
      asset: 1,
      attr: 1,
      category_name: 2,
      locale: 1,
      page: 2,
      raw: 1,
      t: 2,
      t: 3,
      text: 1,
      with_last: 1
    ]

  for name <- [:hub, :projects, :category] do
    file = Path.join(__DIR__, "pages/#{name}.html.eex")
    @external_resource file
    EEx.function_from_file(:def, name, file, [:assigns], engine: Phoenix.HTML.Engine)
  end
end
