# Bau-Kennung (Dez. 2026, 20er-Liste 15): schreibt _site/version.json mit dem Commit, aus dem gebaut wurde.
# Die GitHub Action „Live-Check“ (.github/workflows/live.yml) vergleicht nach jedem Push auf main, ob genau dieser Stand
# auf https://kochbuch.tobis.workers.dev/ ausgeliefert wird – unabhängig davon, was der Cloudflare-Check meldet.
# Cloudflare Workers Builds setzt WORKERS_CI_COMMIT_SHA; sonst (lokal, GitHub) der Commit aus git.
require "json"

Jekyll::Hooks.register :site, :post_write do |site|
  sha = ENV["WORKERS_CI_COMMIT_SHA"].to_s.strip
  sha = ENV["GITHUB_SHA"].to_s.strip if sha.empty?
  if sha.empty?
    sha = (`git -C "#{site.source}" rev-parse HEAD 2>/dev/null`.strip rescue "")
  end
  File.write(File.join(site.dest, "version.json"), JSON.generate({ "sha" => sha, "built" => site.time.utc.iso8601 }))
end
