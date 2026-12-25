defmodule Bench.MixProject do
  use Mix.Project

  def project do
    [
      app: :bench,
      version: "0.1.0",
      elixir: "~> 1.18",
      start_permanent: Mix.env() == :prod,
      deps: [{:bandit, "~> 1.6"}, {:phoenix_html, "~> 4.2"}]
    ]
  end

  def application do
    [extra_applications: [:logger], mod: {Bench.Application, []}]
  end
end
