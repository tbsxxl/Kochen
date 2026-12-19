# Inhalts-Prüfwerte statt Bauzeit (Dez. 2026, 100er-Liste A9).
# Die Layouts hängen an CSS/JS „?v=<Bauzeit>“ – nach jedem Deploy galt damit jede Datei als neu und alle Geräte luden alles
# neu herunter. Nach dem Schreiben der Seite (ganz zuletzt, nach minify_css und split_cook_css) wird in allen HTML-Dateien
# jedes „/assets/<datei>?v=<Bauzeit>“ durch die ersten 10 Zeichen des SHA-1 des fertigen Dateiinhalts ersetzt.
# Unveränderte Dateien behalten so über Deploys hinweg dieselbe Adresse und kommen sofort aus dem Speicher (sw.js).
# Nachgeladene Skin-Dateien nutzen weiter die Bauzeit (window.KOCHBUCH_VER), weil skins.js ihre Adresse selbst zusammensetzt.
require "digest"

Jekyll::Hooks.register :site, :post_write, priority: 1 do |site|
  stamp = site.time.to_i.to_s
  dest = site.dest
  cache = {}
  hash_of = lambda do |rel|
    cache.fetch(rel) do
      file = File.join(dest, rel)
      cache[rel] = File.file?(file) ? Digest::SHA1.file(file).hexdigest[0, 10] : nil
    end
  end
  changed = 0
  Dir.glob(File.join(dest, "**", "*.html")).each do |path|
    html = File.read(path, encoding: "UTF-8")
    out = html.gsub(%r{(/assets/[A-Za-z0-9_./-]+\.(?:css|js))\?v=#{stamp}(?=["'&\s>)])}) do
      h = hash_of.call(Regexp.last_match(1))
      h ? "#{Regexp.last_match(1)}?v=#{h}" : Regexp.last_match(0)
    end
    next if out == html
    File.write(path, out)
    changed += 1
  end
  Jekyll.logger.info "Prüfwerte:", "#{cache.count { |_, v| v }} Dateien in #{changed} Seiten"
end
