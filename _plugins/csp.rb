# Content-Security-Policy je Seite (Dez. 2026, 20er-Liste 20): Skripte nur von der eigenen Adresse und genau die Inline-Skripte,
# die beim Bauen in der Seite stehen (SHA-256 je Skript). Ein eingeschleustes <script> oder ein onerror="…" läuft dann nicht –
# wichtig, weil Rezepttexte von Mitgliedern und aus dem Import kommen (clean() im Worker entschärft sie zusätzlich).
# Als <meta> direkt nach <meta charset>, weil die Prüfsummen je Seite verschieden sind (_headers gilt für alle Seiten gleich).
# Läuft nach asset_hash.rb (Priorität 1), das in Inline-Skripten noch ?v=… umschreibt – deshalb Priorität 0.
# Neue Inline-Event-Handler (onclick="…") gehen nicht mehr: im Skript per addEventListener binden.
require "digest"
require "base64"

module KochbuchCsp
  STATIC = [
    "default-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "font-src 'self' data:",
    "connect-src 'self' blob:", # blob: = Texturen in .glb-Modellen (GLTFLoader liest sie per fetch)
    "frame-src 'self'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'"
  ].freeze
  CHARSET = '<meta charset="utf-8" />'

  def self.apply(html)
    return html unless html.include?(CHARSET) && !html.include?('http-equiv="Content-Security-Policy"')
    hashes = html.scan(/<script\b([^>]*)>(.*?)<\/script>/m).reject { |attrs, _| attrs =~ /\bsrc\s*=/ }.map do |_, body|
      "'sha256-#{Base64.strict_encode64(Digest::SHA256.digest(body))}'"
    end.uniq
    policy = (["script-src 'self' #{hashes.join(' ')}".strip] + STATIC).join("; ")
    html.sub(CHARSET) { "#{CHARSET}\n  <meta http-equiv=\"Content-Security-Policy\" content=\"#{policy}\">" }
  end
end

Jekyll::Hooks.register :site, :post_write, priority: 0 do |site|
  Dir.glob(File.join(site.dest, "**", "*.html")).each do |f|
    html = File.read(f, encoding: "UTF-8")
    out = KochbuchCsp.apply(html)
    File.write(f, out) unless out.equal?(html) || out == html
  end
end
