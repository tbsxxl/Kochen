# Schärfe und Allergene je Rezept (Dez. 2026, 100er-Liste C29/C30), beim Bauen aus den Zutaten berechnet.
# page.heat (0–3) und page.allergens (Liste der EU-14-Gruppen) stehen danach in Liquid zur Verfügung:
# Rezeptseite (Infozeile, „Gut zu wissen“), Rezeptkarten (data-flags „mild“/„scharf“), recipes-min.json.
# Front Matter `heat: 0..3` bzw. `allergens: [...]` gehen vor. Die Allergene sind eine Hilfe, keine Garantie –
# die Rezeptseite sagt das dazu. Gleiche Wörter wie AVOID_ALIAS in assets/utils.js („Ohne …“).
module KochbuchFacts
  HOT2 = /habanero|scotch bonnet|bird'?s? ?eye|thai-?chili|ghost pepper|carolina/
  HOT1 = /cayenne|chili|sambal|gochujang|gochugaru|sriracha|jalape|harissa|chipotle|piri|scharfe soße|hot sauce|tabasco|peperoncino|pul biber|nduja|kimchi|szechuan|sichuan|wasabi|meerrettich/
  MILD = /\bmild|süße chili|sweet chili|paprika|edelsüß/

  ALLERGENS = [
    ["Gluten", /mehl|nudel|pasta|spaghetti|penne|rigatoni|paccheri|fettuccine|tagliatelle|lasagne|gnocchi|brot|brötchen|bun\b|buns|toast|baguette|ciabatta|naan|pita|tortilla|wrap|panko|paniermehl|semmelbrösel|bulgur|couscous|weizen|dinkel|roggen|gerste|grieß|biskuit|keks|bier|sojasoße|sojasauce|teriyaki|hoisin|worcester|blätterteig|pizzateig|udon|ramen|seitan/],
    ["Krebstiere", /garnele|shrimp|scampi|krabbe|hummer|krebs|languste|garnelenpaste/],
    ["Ei", /(^|[^a-zäöüß])eier?([^a-zäöüß]|$)|eigelb|eiweiß|eiklar|mayo|aioli|eiernudel|brioche/],
    ["Fisch", /fisch|lachs|thunfisch|kabeljau|dorsch|sardelle|forelle|seelachs|worcester|anchovi/],
    ["Erdnüsse", /erdnuss/],
    ["Soja", /soja|tofu|edamame|miso|tempeh|hoisin|teriyaki/],
    ["Milch", /milch|sahne|butter|käse|joghurt|quark|crème|creme|schmand|mascarpone|ricotta|mozzarella|parmesan|feta|cheddar|gouda|burrata|pecorino|ghee|buttermilch|kondensmilch|paneer/],
    ["Schalenfrüchte", /mandel|cashew|walnuss|haselnuss|pistazie|pekan|macadamia|paranuss/],
    ["Sellerie", /sellerie/],
    ["Senf", /senf|dijon/],
    ["Sesam", /sesam|tahin/],
    ["Sulfite", /wein|balsamico|rosine|getrocknete aprikose|trockenfrücht/],
    ["Lupinen", /lupine/],
    ["Weichtiere", /muschel|tintenfisch|calamari|oktopus|auster/]
  ].freeze

  def self.items(doc)
    Array(doc.data["ingredients"]).filter_map do |i|
      next unless i.is_a?(Hash) && i["item"]
      i
    end
  end

  def self.heat(doc)
    s = 0
    seen = {}
    items(doc).each do |i|
      t = i["item"].to_s.downcase
      next if seen[t]
      seen[t] = true
      next if t.match?(MILD) && !t.include?("scharf")
      unit = i["unit"].to_s.downcase
      qty = i["qty"].to_s.tr(",", ".").to_f
      if t.match?(HOT2) then s += 2
      elsif t.match?(HOT1)
        s += 1
        s += 1 if t.include?("cayenne") && ((unit == "el" && qty >= 1) || (unit == "tl" && qty >= 2))
      end
    end
    title = "#{doc.data['title']} #{Array(doc.data['tags']).join(' ')}".downcase
    s += 1 if title.match?(/scharf|spicy|\bhot\b|nashville|diavola|arrabbiata|vindaloo/)
    [s, 3].min
  end

  def self.allergens(doc)
    text = items(doc).map { |i| i["item"].to_s.downcase }.join(" | ")
    # Pflanzliches mit Milch-/Mehl-Namen zählt nicht als Milch bzw. Gluten
    plain = text.gsub(/schweinelachs|lachsschinken|kokos(milch|sahne|creme)|hafer[a-zäöüß]*|soja(milch|sahne|joghurt)|mandel(milch|mus)|erdnussbutter|kakaobutter|(reis|mais|kichererbsen|mandel)mehl|reisnudel|glasnudel|maisstärke|weinstein|weintraube/, " ")
    ALLERGENS.select { |name, re| (%w[Milch Gluten Sulfite Fisch].include?(name) ? plain : text).match?(re) }.map(&:first)
  end
end

Jekyll::Hooks.register :site, :post_read do |site|
  coll = site.collections["recipes"]
  next unless coll
  coll.docs.each do |doc|
    doc.data["heat"] = KochbuchFacts.heat(doc) unless doc.data.key?("heat")
    doc.data["allergens"] = KochbuchFacts.allergens(doc) unless doc.data.key?("allergens")
  end
end
