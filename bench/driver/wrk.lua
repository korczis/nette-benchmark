-- Requests the three pages in turn and prints the run as one JSON line.
local requests, n = {}, 0

function init()
  for _, path in ipairs({ "/hub", "/projects", "/projects/ai" }) do
    requests[#requests + 1] = wrk.format("GET", path)
  end
end

function request()
  n = n + 1
  return requests[n % #requests + 1]
end

function done(summary, latency)
  local e = summary.errors
  io.write(string.format(
    '\n{"requests":%d,"seconds":%.6f,"bytes":%d,"connect":%d,"read":%d,"write":%d,"status":%d,"timeout":%d,"p50":%.4f,"p99":%.4f}\n',
    summary.requests, summary.duration / 1e6, summary.bytes,
    e.connect, e.read, e.write, e.status, e.timeout,
    latency:percentile(50) / 1000, latency:percentile(99) / 1000))
end
