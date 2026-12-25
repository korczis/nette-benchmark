defmodule Bench.ViewTest do
  use ExUnit.Case, async: true
  alias Bench.{Server, Site, View}

  test "a page in another language has a prefix" do
    assert View.page("en", "/projects") == "/projects"
    assert View.page("cs", "/projects") == "/cs/projects"
    assert View.page("cs", "/") == "/cs"
  end

  test "values are escaped for their place" do
    plain = fn {:safe, html} -> IO.iodata_to_binary(html) end
    assert plain.(View.text("a<b> & \"c'")) == "a&lt;b&gt; &amp; \"c'"
    assert plain.(View.attr("a<b> & \"c'")) == "a&lt;b&gt; &amp; &quot;c&apos;"
    assert plain.(View.attr("Čeština 21")) == "Čeština 21"
    assert plain.(View.text(21)) == "21"
  end

  test "a script cannot be closed from the data" do
    assert View.script_json("</script><!-- ]]>") == ~S("<\/script>\u003C!-- ]]\u003E")
  end

  test "placeholders are filled in order" do
    text =
      "%d projects in %d categories, grouped as the hub groups them. Each category has its own page."

    assert View.t("en", text, [2, 3]) =~ "2 projects in 3 categories"
  end

  test "every page of the catalogue renders in both languages, and nothing else does" do
    catalogue = Site.catalogue()
    keys = Enum.map(catalogue["categories"], & &1["key"])

    for prefix <- [[], ["cs"]],
        path <- [["hub"], ["projects"] | Enum.map(keys, &["projects", &1])] do
      html = IO.iodata_to_binary(Server.render(prefix ++ path, catalogue))
      assert html =~ "</html>"
      refute html =~ "<%"
    end

    assert Server.render(["projects", "nope"], catalogue) == nil
    assert Server.render(["nope"], catalogue) == nil
  end
end
