# Kochmodus-CSS abtrennen (Dez. 2026, Performance): Regeln, deren Selektoren ausschließlich Kochmodus-Teile treffen
# (.cook…/#cook…, .ck…, .cd…, .prepRow …), wandern beim Bauen aus _site/assets/styles.css nach _site/assets/cook.css.
# Nur die Rezeptseite lädt cook.css (direkt nach styles.css, vor der Skin-CSS) – alle anderen Seiten sparen ~55 KB CSS.
# Ausgenommen: .cookTime/.cookTimer… (auch auf „Zusammen kochen“). Läuft nach minify_css.rb (Name sortiert später).
# Die Quelle assets/styles.css bleibt eine Datei; neue Kochmodus-Regeln landen automatisch in cook.css.
module KochbuchSplitCook
  COOK = /[.#](?:cook(?!Time)[A-Z][\w-]*|ck[A-Z][\w-]*|cd[A-Z][\w-]*|prep(?:Row|Group|Head|Text|Done|Grid|List)[\w-]*)/

  # oberste Ebene in [prelude, body] zerlegen (Zeichenketten und Klammern beachtet)
  def self.blocks(css)
    out = []; i = 0; n = css.length
    while i < n
      j = i; depth = 0; q = nil
      # Prelude bis zur ersten { auf Tiefe 0
      while j < n
        c = css[j]
        if q then q = nil if c == q && css[j - 1] != "\\"
        elsif c == '"' || c == "'" then q = c
        elsif c == "(" then depth += 1
        elsif c == ")" then depth -= 1
        elsif c == "{" && depth == 0 then break
        elsif c == ";" && depth == 0 then break   # @import/@charset
        end
        j += 1
      end
      break if j >= n
      if css[j] == ";"
        out << [css[i..j], nil]; i = j + 1; next
      end
      prelude = css[i...j]; k = j + 1; d = 1; q = nil
      while k < n && d > 0
        c = css[k]
        if q then q = nil if c == q && css[k - 1] != "\\"
        elsif c == '"' || c == "'" then q = c
        elsif c == "{" then d += 1
        elsif c == "}" then d -= 1
        end
        k += 1
      end
      out << [prelude, css[(j + 1)...(k - 1)]]
      i = k
    end
    out
  end

  def self.selectors(sel)
    parts = []; cur = +""; depth = 0
    sel.each_char do |c|
      depth += 1 if c == "(" || c == "["
      depth -= 1 if c == ")" || c == "]"
      if c == "," && depth == 0 then parts << cur; cur = +"" else cur << c end
    end
    parts << cur
    parts.map(&:strip).reject(&:empty?)
  end

  def self.cook_only?(prelude)
    return false if prelude.strip.start_with?("@")
    sels = selectors(prelude)
    # Was in :not()/:has()/:is()/:where() steht, zählt nicht (z. B. html.sheetOpen:not(:has(.cookOverlay.open)) .appMain gilt überall)
    plain = ->(x) { y = x.dup; 6.times { y = y.gsub(/:(?:not|has|is|where)\([^()]*\)/, "") }; y }
    !sels.empty? && sels.all? { |s| plain.(s) =~ COOK }
  end

  def self.split(css)
    keep = +""; cook = +""
    blocks(css).each do |prelude, body|
      if body.nil? then keep << prelude; next end
      p = prelude.strip
      if p =~ /\A@(media|supports)/
        k2 = +""; c2 = +""
        blocks(body).each do |pr, bd|
          if bd && cook_only?(pr) then c2 << "#{pr}{#{bd}}" else k2 << (bd ? "#{pr}{#{bd}}" : pr) end
        end
        keep << "#{prelude}{#{k2}}" unless k2.strip.empty?
        cook << "#{prelude}{#{c2}}" unless c2.strip.empty?
      elsif cook_only?(prelude)
        cook << "#{prelude}{#{body}}"
      else
        keep << "#{prelude}{#{body}}"
      end
    end
    [keep, cook]
  end
end

Jekyll::Hooks.register :site, :post_write, priority: :low do |site|
  f = File.join(site.dest, "assets", "styles.css")
  next unless File.exist?(f)
  keep, cook = KochbuchSplitCook.split(File.read(f, encoding: "UTF-8"))
  File.write(f, keep + "\n")
  File.write(File.join(site.dest, "assets", "cook.css"), cook + "\n")
end
