defmodule Bench.Application do
  @moduledoc false
  use Application

  @impl true
  def start(_type, _args) do
    Bench.Site.load()

    children =
      if port = System.get_env("PORT") do
        [
          {Bandit,
           plug: Bench.Server, ip: :loopback, port: String.to_integer(port), startup_log: false}
        ]
      else
        []
      end

    Supervisor.start_link(children, strategy: :one_for_one, name: Bench.Supervisor)
  end
end
