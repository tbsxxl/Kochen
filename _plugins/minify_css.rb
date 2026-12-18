# CSS beim Bauen verkleinern (Dez. 2026): Kommentare und überflüssige Leerzeichen raus – styles.css 272 → ~210 KB (gzip 68 → 41 KB),
# die Skin-Dateien entsprechend. Die Quellen in assets/ bleiben unverändert lesbar. Zeichenketten ("…", '…', url(…)) bleiben unangetastet;
# um „:“ wird nichts entfernt (`.a :not(.b)` ≠ `.a:not(.b)`), ebenso nicht um + und - (calc).
module KochbuchMinifyCss
  # Kommentare zeichenweise entfernen (Dez. 2026): vorher hielt der Zeichenketten-Ausdruck ein Apostroph in einem Kommentar
  # für den Anfang einer Zeichenkette – ab dort blieben Kommentare stehen (~25 KB in styles.css).
  def self.strip_comments(css)
    out = +""; i = 0; n = css.length; q = nil
    while i < n
      c = css[i]
      if q
        out << c
        if c == "\\" && i + 1 < n then out << css[i + 1]; i += 2; next end
        q = nil if c == q
      elsif c == "/" && css[i + 1] == "*"
        j = css.index("*/", i + 2); i = j ? j + 2 : n; next
      else
        q = c if c == '"' || c == "'"
        out << c
      end
      i += 1
    end
    out
  end

  def self.minify(css)
    css = strip_comments(css)
    keep = []
    out = css.gsub(%r{"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|url\([^)]*\)}m) { |m| keep << m; "\u0000#{keep.size - 1}\u0000" }
    out = out.gsub(%r{/\*.*?\*/}m, "")
    out = out.gsub(/\s+/, " ")
    out = out.gsub(/\s*([{};,>])\s*/, '\1')
    out = out.gsub(/;\}/, "}")
    out = out.gsub(/\u0000(\d+)\u0000/) { keep[$1.to_i] }
    out.strip + "\n"
  end
end

Jekyll::Hooks.register :site, :post_write do |site|
  Dir.glob(File.join(site.dest, "assets", "**", "*.css")).each do |f|
    next if f.include?("/vendor/")
    src = File.read(f, encoding: "UTF-8")
    File.write(f, KochbuchMinifyCss.minify(src))
  end
end
